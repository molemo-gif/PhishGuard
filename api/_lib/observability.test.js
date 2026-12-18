import test from "node:test";
import assert from "node:assert/strict";
import {
  createLogger,
  defaultLogSink,
  logger,
  requestPath,
  resolveRequestId,
  scrubText,
} from "./logger.js";
import { makeHealthHandler } from "../health.js";
import { makeScanHandler } from "../scan.js";

const FIXED_NOW = () => new Date("2026-12-19T10:00:00.000Z");

function mockRes() {
  return {
    headers: {},
    statusCode: 200,
    body: undefined,
    setHeader(k, v) {
      this.headers[k] = v;
    },
    status(c) {
      this.statusCode = c;
      return this;
    },
    json(b) {
      this.body = b;
      return this;
    },
  };
}

function captureSingletonLogs(t) {
  const records = [];
  logger.setSink((record) => records.push(record));
  t.after(() => {
    logger.setSink(defaultLogSink);
    logger.setErrorTracker(null);
  });
  return records;
}

function makeLog(sink, tracker) {
  return createLogger({
    sink,
    errorTracker: tracker,
    environment: () => "test",
    now: FIXED_NOW,
  });
}

/* ---------- structured logging & PII scrubbing ---------- */
test("logger emits structured records and drops sensitive fields", () => {
  const records = [];
  const log = makeLog((record) => records.push(record));
  log.info("request.completed", {
    route: "/api/scan",
    method: "POST",
    path: "/api/scan",
    status: 200,
    duration_ms: 12.34,
    authorization: "Bearer super-secret-token",
    email: "alice@example.test",
    body: { message: "private body" },
    cookie: "session=abc",
  });

  assert.equal(records.length, 1);
  const record = records[0];
  assert.equal(record.time, "2026-12-19T10:00:00.000Z");
  assert.equal(record.level, "info");
  assert.equal(record.service, "phishguard");
  assert.equal(record.env, "test");
  assert.equal(record.event, "request.completed");
  assert.equal(record.route, "/api/scan");
  assert.equal(record.method, "POST");
  assert.equal(record.path, "/api/scan");
  assert.equal(record.status, 200);
  assert.equal(record.duration_ms, 12.34);
  assert.equal("authorization" in record, false);
  assert.equal("email" in record, false);
  assert.equal("body" in record, false);
  assert.equal("cookie" in record, false);
  const serialized = JSON.stringify(record);
  for (const secret of ["super-secret-token", "alice@example.test", "private body", "session=abc"]) {
    assert.ok(!serialized.includes(secret), `record must not contain ${secret}`);
  }
});

test("default sink writes one valid JSON object per line", () => {
  const lines = [];
  const errors = [];
  const originalLog = console.log;
  const originalError = console.error;
  console.log = (line) => lines.push(line);
  console.error = (line) => errors.push(line);
  try {
    const log = createLogger({ environment: () => "test", now: FIXED_NOW });
    log.info("heartbeat", { status: 200 });
    log.warn("slow.request", { duration_ms: 900 });
  } finally {
    console.log = originalLog;
    console.error = originalError;
  }
  assert.equal(lines.length, 1);
  assert.equal(errors.length, 1);
  assert.ok(!lines[0].includes("\n"));
  assert.equal(JSON.parse(lines[0]).event, "heartbeat");
  assert.equal(JSON.parse(lines[0]).status, 200);
  assert.equal(JSON.parse(errors[0]).event, "slow.request");
  assert.equal(JSON.parse(errors[0]).level, "warn");
});

test("scrubText removes emails, tokens, keys, URL queries and long digit runs", () => {
  const raw =
    "insert failed for alice@example.test Authorization: Bearer supersecrettoken token=SECRET123 " +
    "url https://x.test/reset?token=SECRET456 jwt eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.signature123 " +
    "key sb_secret_abcdef123456 card 482913";
  const clean = scrubText(raw);
  for (const leaked of [
    "alice@example.test",
    "supersecrettoken",
    "SECRET123",
    "SECRET456",
    "eyJhbGciOiJIUzI1NiJ9",
    "sb_secret_abcdef123456",
    "482913",
  ]) {
    assert.ok(!clean.includes(leaked), `scrubbed text must not contain ${leaked}`);
  }
  assert.ok(clean.includes("insert failed"), "non-sensitive context is preserved");
});

test("requestPath strips query strings and fragments", () => {
  assert.equal(requestPath({ url: "/api/scan?email=alice@example.test&token=SECRET#x" }), "/api/scan");
  assert.equal(requestPath({ url: "/api/health" }), "/api/health");
  assert.equal(requestPath({}), "/");
});

test("resolveRequestId preserves safe correlation ids and replaces unsafe ones", () => {
  assert.equal(resolveRequestId({ headers: { "x-request-id": "req-12345678" } }), "req-12345678");
  const unsafe = resolveRequestId({ headers: { "x-request-id": "bad\r\nid" } });
  assert.match(unsafe, /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
});

/* ---------- error tracking hook ---------- */
test("captureError emits a scrubbed error event and forwards it to the error tracker", () => {
  const records = [];
  const tracked = [];
  const log = makeLog(
    (record) => records.push(record),
    (payload) => tracked.push(payload),
  );
  const error = new Error("insert failed for alice@example.test token=SECRET123 card 482913");
  error.code = "23505";

  log.captureError(error, {
    event: "contact.insert_failed",
    topic: "general",
    email: "alice@example.test",
    authorization: "Bearer secret",
  });

  assert.equal(records.length, 1);
  assert.equal(records[0].level, "error");
  assert.equal(records[0].event, "contact.insert_failed");
  assert.equal(records[0].error_code, "23505");
  assert.equal(records[0].topic, "general");
  assert.equal("email" in records[0], false);
  assert.equal("authorization" in records[0], false);
  const serialized = JSON.stringify(records[0]);
  for (const leaked of ["alice@example.test", "SECRET123", "482913", "Bearer secret"]) {
    assert.ok(!serialized.includes(leaked), `error log must not contain ${leaked}`);
  }

  assert.equal(tracked.length, 1);
  assert.equal(tracked[0].event, "contact.insert_failed");
  assert.equal(tracked[0].error_code, "23505");
  assert.equal(tracked[0].topic, "general");
  const trackedSerialized = JSON.stringify(tracked[0]);
  for (const leaked of ["alice@example.test", "SECRET123", "482913", "Bearer secret"]) {
    assert.ok(!trackedSerialized.includes(leaked), `tracker payload must not contain ${leaked}`);
  }
});

test("error-tracker failures never break captureError", async () => {
  const records = [];
  const log = makeLog((record) => records.push(record));

  log.setErrorTracker(() => {
    throw new Error("tracker down");
  });
  assert.doesNotThrow(() => log.captureError(new Error("first"), { event: "test.throw" }));

  log.setErrorTracker(() => Promise.reject(new Error("async tracker down")));
  assert.doesNotThrow(() => log.captureError(new Error("second"), { event: "test.reject" }));
  await new Promise((resolve) => setImmediate(resolve));

  log.setErrorTracker(null);
  log.captureError(new Error("third"), { event: "test.none" });

  assert.equal(records.length, 3);
  assert.throws(() => log.setErrorTracker("not-a-function"), TypeError);
  assert.throws(() => log.setSink("not-a-function"), TypeError);
});

/* ---------- request logging wrapper ---------- */
test("withRequestLogging logs PII-free completion, status, duration and correlation id", async () => {
  const records = [];
  const log = makeLog((record) => records.push(record));
  const handler = log.withRequestLogging(async (_req, res) => {
    res.status(201).json({ ok: true });
  }, "/api/demo");
  const res = mockRes();

  await handler({
    method: "post",
    url: "/api/demo?email=alice@example.test&token=SECRET",
    headers: { "x-request-id": "req-12345678", authorization: "Bearer secret-token" },
  }, res);

  assert.equal(res.statusCode, 201);
  assert.equal(res.headers["X-Request-Id"], "req-12345678");
  assert.equal(records.length, 1);
  const record = records[0];
  assert.equal(record.event, "request.completed");
  assert.equal(record.level, "info");
  assert.equal(record.service, "phishguard");
  assert.equal(record.env, "test");
  assert.equal(record.request_id, "req-12345678");
  assert.equal(record.route, "/api/demo");
  assert.equal(record.method, "POST");
  assert.equal(record.path, "/api/demo");
  assert.equal(record.status, 201);
  assert.equal(typeof record.duration_ms, "number");
  assert.ok(record.duration_ms >= 0);
  const serialized = JSON.stringify(record);
  for (const leaked of ["alice@example.test", "SECRET", "secret-token"]) {
    assert.ok(!serialized.includes(leaked), `request log must not contain ${leaked}`);
  }
});

test("withRequestLogging ignores unsafe inbound request ids", async () => {
  const records = [];
  const log = makeLog((record) => records.push(record));
  const handler = log.withRequestLogging(async (_req, res) => {
    res.status(200).json({ ok: true });
  }, "/api/demo");
  const res = mockRes();

  await handler({
    method: "GET",
    url: "/api/demo",
    headers: { "x-request-id": "bad\r\nid" },
  }, res);

  const headerId = res.headers["X-Request-Id"];
  assert.match(headerId, /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
  assert.equal(records[0].request_id, headerId);
});

test("withRequestLogging captures unhandled errors, returns a safe 500 and logs completion", async () => {
  const records = [];
  const tracked = [];
  const log = makeLog(
    (record) => records.push(record),
    (payload) => tracked.push(payload),
  );
  const handler = log.withRequestLogging(async () => {
    throw new Error("boom alice@example.test token=SECRET123 card 482913");
  }, "/api/demo");
  const res = mockRes();

  await handler({ method: "GET", url: "/api/demo?secret=1", headers: {} }, res);

  assert.equal(res.statusCode, 500);
  assert.equal(res.body.ok, false);
  assert.equal(res.body.error, "Something went wrong on our side. Please try again.");
  const requestId = res.headers["X-Request-Id"];
  assert.equal(res.body.request_id, requestId);

  const errorRecord = records.find((record) => record.level === "error");
  assert.ok(errorRecord, "an error record must be emitted");
  assert.equal(errorRecord.event, "request.unhandled_error");
  assert.equal(errorRecord.request_id, requestId);
  assert.equal(errorRecord.route, "/api/demo");
  assert.equal(errorRecord.method, "GET");
  assert.equal(errorRecord.path, "/api/demo");

  const requestRecord = records.find((record) => record.event === "request.completed");
  assert.ok(requestRecord, "a request completion record must be emitted");
  assert.equal(requestRecord.status, 500);
  assert.equal(requestRecord.request_id, requestId);

  assert.equal(tracked.length, 1);
  assert.equal(tracked[0].event, "request.unhandled_error");
  assert.equal(tracked[0].request_id, requestId);

  const serialized = JSON.stringify({ records, tracked });
  for (const leaked of ["alice@example.test", "SECRET123", "482913"]) {
    assert.ok(!serialized.includes(leaked), `unhandled error output must not contain ${leaked}`);
  }
  assert.ok(!JSON.stringify(res.body).includes("boom"), "client response must not leak internal error text");
});

/* ---------- handler integration ---------- */
function fakeScanDeps({ completeError = null } = {}) {
  const calls = [];
  const admin = {
    auth: {
      getUser: async (token) => (token === "good"
        ? { data: { user: { id: "u1" } }, error: null }
        : { data: { user: null }, error: { message: "bad jwt" } }),
    },
    rpc: async (name, args) => {
      calls.push(["admin.rpc", name, args]);
      if (name === "complete_scan") return { error: completeError };
      return { error: null };
    },
  };
  const userClient = () => ({
    rpc: async (name, args) => {
      calls.push(["user.rpc", name, args]);
      if (name === "start_scan") return { data: { id: "scan-1" }, error: null };
      if (name === "get_usage_summary") return { data: { scans_remaining: 4, scan_limit: 5 }, error: null };
      return { data: null, error: null };
    },
  });
  return { deps: { admin, userClient }, calls };
}

test("wrapped scan handler logs route/status without scan content or credentials", async (t) => {
  const records = captureSingletonLogs(t);
  const { deps } = fakeScanDeps();
  const handler = logger.withRequestLogging(makeScanHandler(() => deps), "/api/scan");
  const res = mockRes();
  const scam = "USPS: unpaid postage at https://usps-redeliver-parcel.top/tracking code 482913";

  await handler({
    method: "POST",
    url: "/api/scan",
    headers: { authorization: "Bearer good" },
    body: { scan_type: "message", message: scam },
  }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.scan_id, "scan-1");
  const record = records.find((entry) => entry.event === "request.completed");
  assert.ok(record);
  assert.equal(record.route, "/api/scan");
  assert.equal(record.status, 200);
  const serialized = JSON.stringify(records);
  for (const leaked of ["482913", "USPS", "usps-redeliver-parcel", "Bearer good"]) {
    assert.ok(!serialized.includes(leaked), `scan logs must not contain ${leaked}`);
  }
});

test("wrapped scan handler captures scrubbed errors when saving fails", async (t) => {
  const records = captureSingletonLogs(t);
  const { deps } = fakeScanDeps({
    completeError: { message: "save failed for alice@example.test", code: "XX000" },
  });
  const handler = logger.withRequestLogging(makeScanHandler(() => deps), "/api/scan");
  const res = mockRes();

  await handler({
    method: "POST",
    url: "/api/scan",
    headers: { authorization: "Bearer good" },
    body: { scan_type: "message", message: "Your parcel is held. Pay here: https://tracking-help.top" },
  }, res);

  assert.equal(res.statusCode, 500);
  assert.equal(res.body.ok, false);
  const errorRecord = records.find((entry) => entry.event === "scan.complete_scan_failed");
  assert.ok(errorRecord);
  assert.equal(errorRecord.level, "error");
  assert.equal(errorRecord.error_code, "XX000");
  assert.ok(!JSON.stringify(records).includes("alice@example.test"));
  const requestRecord = records.find((entry) => entry.event === "request.completed");
  assert.equal(requestRecord.status, 500);
});

/* ---------- /api/health readiness probe ---------- */
function fakeAdmin(result) {
  const calls = [];
  const builder = {
    signal: null,
    abortSignal(signal) {
      this.signal = signal;
      return this;
    },
    limit(n) {
      calls.push(["limit", n]);
      return this;
    },
    then(onFulfilled, onRejected) {
      return Promise.resolve(typeof result === "function" ? result(this) : result).then(onFulfilled, onRejected);
    },
  };
  const admin = {
    from(table) {
      calls.push(["from", table]);
      return {
        select(columns) {
          calls.push(["select", columns]);
          return builder;
        },
      };
    },
  };
  return { admin, calls, builder };
}

test("health: reachable database returns 200 readiness with latency", async () => {
  const { admin, calls } = fakeAdmin({ data: [{ code: "free" }], error: null });
  const handler = makeHealthHandler(() => ({ admin }), { timeoutMs: 100 });
  const res = mockRes();

  await handler({ method: "GET", url: "/api/health", headers: {} }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.ok, true);
  assert.equal(res.body.service, "PhishGuard");
  assert.equal(res.body.configured, true);
  assert.equal(res.body.database.ok, true);
  assert.equal(typeof res.body.database.latency_ms, "number");
  assert.deepEqual(calls, [["from", "plans"], ["select", "code"], ["limit", 1]]);
});

test("health: database error returns 503 with a safe body and captures the error", async (t) => {
  const records = captureSingletonLogs(t);
  const { admin } = fakeAdmin({
    data: null,
    error: { message: "connection refused for alice@example.test", code: "08006" },
  });
  const handler = makeHealthHandler(() => ({ admin }), { timeoutMs: 100 });
  const res = mockRes();

  await handler({ method: "GET", url: "/api/health", headers: {} }, res);

  assert.equal(res.statusCode, 503);
  assert.equal(res.body.ok, false);
  assert.equal(res.body.service, "PhishGuard");
  assert.equal(res.body.configured, true);
  assert.equal(res.body.database.ok, false);
  assert.equal(typeof res.body.database.latency_ms, "number");
  assert.ok(!JSON.stringify(res.body).includes("connection refused"));
  assert.ok(!JSON.stringify(res.body).includes("alice@example.test"));

  const errorRecord = records.find((entry) => entry.event === "health.database_probe_failed");
  assert.ok(errorRecord);
  assert.equal(errorRecord.level, "error");
  assert.equal(errorRecord.error_code, "08006");
  assert.ok(!JSON.stringify(records).includes("alice@example.test"));
});

test("health: rejected database connection returns 503 cleanly", async (t) => {
  const records = captureSingletonLogs(t);
  const { admin } = fakeAdmin(() => Promise.reject(new Error("ECONNREFUSED database.invalid")));
  const handler = makeHealthHandler(() => ({ admin }), { timeoutMs: 100 });
  const res = mockRes();

  await handler({ method: "GET", url: "/api/health", headers: {} }, res);

  assert.equal(res.statusCode, 503);
  assert.equal(res.body.ok, false);
  assert.equal(res.body.database.ok, false);
  assert.ok(!JSON.stringify(res.body).includes("ECONNREFUSED"));
  assert.ok(records.some((entry) => entry.event === "health.database_probe_failed"));
});

test("health: hanging database probe times out, aborts and returns 503", async (t) => {
  const records = captureSingletonLogs(t);
  const { admin, builder } = fakeAdmin(() => new Promise(() => {}));
  const handler = makeHealthHandler(() => ({ admin }), { timeoutMs: 25 });
  const res = mockRes();
  const startedAt = Date.now();

  await handler({ method: "GET", url: "/api/health", headers: {} }, res);

  const elapsed = Date.now() - startedAt;
  assert.equal(res.statusCode, 503);
  assert.equal(res.body.ok, false);
  assert.equal(res.body.database.ok, false);
  assert.ok(elapsed < 1000, `probe should fail fast (took ${elapsed}ms)`);
  assert.equal(builder.signal?.aborted, true, "probe query should be aborted on timeout");

  const errorRecord = records.find((entry) => entry.event === "health.database_probe_failed");
  assert.ok(errorRecord);
  assert.equal(errorRecord.error_code, "ETIMEDOUT");
  assert.equal(errorRecord.timeout_ms, 25);
});

test("health: missing configuration returns 503 configured=false without leaking env names", async (t) => {
  const records = captureSingletonLogs(t);
  const handler = makeHealthHandler(() => {
    throw new Error("Missing environment variables: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY");
  });
  const res = mockRes();

  await handler({ method: "GET", url: "/api/health", headers: {} }, res);

  assert.equal(res.statusCode, 503);
  assert.equal(res.body.ok, false);
  assert.equal(res.body.service, "PhishGuard");
  assert.equal(res.body.configured, false);
  assert.equal(res.body.database.ok, false);
  assert.equal(res.body.database.latency_ms, null);
  const body = JSON.stringify(res.body);
  assert.ok(!body.includes("SUPABASE_URL"));
  assert.ok(!body.includes("SUPABASE_SERVICE_ROLE_KEY"));
  assert.ok(!body.includes("environment variables"));

  const errorRecord = records.find((entry) => entry.event === "health.config_error");
  assert.ok(errorRecord);
  assert.equal(errorRecord.level, "error");
});

test("health: only GET is allowed", async () => {
  let called = false;
  const handler = makeHealthHandler(() => {
    called = true;
    return { admin: fakeAdmin({ data: [], error: null }).admin };
  });
  const res = mockRes();

  await handler({ method: "POST", url: "/api/health", headers: {} }, res);

  assert.equal(res.statusCode, 405);
  assert.equal(res.headers.Allow, "GET");
  assert.equal(called, false);
});
