import test from "node:test";
import assert from "node:assert/strict";
import { makeScanHandler } from "../scan.js";
import { makeContactHandler } from "../contact.js";
import { makeAccountDeleteHandler } from "../account-delete.js";
import { makeBenchmarkHandler } from "../benchmark.js";
import { buildPreview, sanitiseForStorage } from "./scanService.js";
import { runAnalyzeEmail } from "../../engine/analyzer.js";

/* ---------- test doubles ---------- */
function fakeDeps(opts = {}) {
  const calls = [];
  const user = opts.user ?? { id: "user-1" };
  const admin = {
    auth: {
      getUser: async (token) => (token === "good" ? { data: { user }, error: null } : { data: { user: null }, error: { message: "bad jwt" } }),
      admin: { deleteUser: async (id) => (calls.push(["deleteUser", id]), { error: opts.deleteError || null }) },
    },
    rpc: async (name, args) => {
      calls.push(["admin.rpc", name, args]);
      if (name === "complete_scan") return { error: opts.completeError || null };
      return { error: null };
    },
    from: (table) => ({
      insert: async (row) => (calls.push(["insert", table, row]), { error: opts.insertError || null }),
      select: () => {
        const q = { eq: () => q, neq: () => q, then: (r) => r(opts.ownedResult ?? { data: [], error: null }) };
        // owner-count query uses { count, head }
        q.eq = (col) => (col === "role" ? q : q);
        return Object.assign(q, { count: opts.otherOwners ?? 0 });
      },
    }),
  };
  const userClient = (token) => ({
    rpc: async (name, args) => {
      calls.push(["user.rpc", name, args, token]);
      if (name === "start_scan") return opts.startError ? { data: null, error: opts.startError } : { data: { id: "scan-1" }, error: null };
      if (name === "get_usage_summary") return { data: { scans_remaining: 4, scan_limit: 5 }, error: null };
      if (name === "get_my_platform_role") return { data: opts.role ?? null, error: null };
      return { data: null, error: null };
    },
  });
  return { deps: { admin, userClient }, calls };
}

function mockRes() {
  return {
    headers: {},
    statusCode: 200,
    body: undefined,
    setHeader(k, v) { this.headers[k] = v; },
    status(c) { this.statusCode = c; return this; },
    json(b) { this.body = b; return this; },
  };
}
const req = (body, { token = "good", method = "POST" } = {}) => ({
  method,
  body,
  headers: token ? { authorization: `Bearer ${token}` } : {},
});
async function run(makeHandler, deps, request) {
  const res = mockRes();
  await makeHandler(() => deps)(request, res);
  return res;
}
const rpcNames = (calls) => calls.map((c) => `${c[0]}:${c[1]}`);

const SCAM = "USPS: Your package could not be delivered due to an unpaid postage fee. Update your address at https://usps-redeliver-parcel.top/tracking now. Your code is 482913.";

/* ---------- /api/scan ---------- */
test("scan: only POST is allowed", async () => {
  const { deps } = fakeDeps();
  const res = await run(makeScanHandler, deps, req({}, { method: "GET" }));
  assert.equal(res.statusCode, 405);
});

test("scan: no or invalid session → 401 and nothing is called", async () => {
  for (const token of [null, "forged"]) {
    const { deps, calls } = fakeDeps();
    const res = await run(makeScanHandler, deps, req({ scan_type: "message", message: SCAM }, { token }));
    assert.equal(res.statusCode, 401);
    assert.deepEqual(calls, []);
  }
});

test("scan: missing server configuration is a clean 500, not a crash", async () => {
  const res = mockRes();
  await makeScanHandler(() => { throw new Error("Missing environment variables: X"); })(req({}), res);
  assert.equal(res.statusCode, 500);
  assert.ok(!JSON.stringify(res.body).includes("environment variables"), "must not leak config details");
});

test("scan: invalid input is rejected BEFORE a scan is counted", async () => {
  const cases = [
    { scan_type: "message", message: "   " },
    { scan_type: "link", url: "hello there" },
    { scan_type: "email", body: "" },
    { scan_type: "carrier-pigeon" },
    { scan_type: "message", message: "x".repeat(5001) },
    { scan_type: "message", message: "hi", organisation_id: "not-a-uuid" },
  ];
  for (const body of cases) {
    const { deps, calls } = fakeDeps();
    const res = await run(makeScanHandler, deps, req(body));
    assert.equal(res.statusCode, 400, JSON.stringify(body).slice(0, 60));
    assert.ok(!rpcNames(calls).includes("user.rpc:start_scan"), "quota must not be consumed for invalid input");
  }
});

test("scan: happy path starts as the USER, completes as the SERVER, and returns usage", async () => {
  const { deps, calls } = fakeDeps();
  const res = await run(makeScanHandler, deps, req({ scan_type: "message", message: SCAM }));
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.scan_id, "scan-1");
  assert.equal(res.body.riskLevel, "HIGH");
  assert.deepEqual(res.body.usage, { scans_remaining: 4, scan_limit: 5 });
  assert.deepEqual(rpcNames(calls), ["user.rpc:start_scan", "admin.rpc:complete_scan", "user.rpc:get_usage_summary"]);

  const start = calls[0];
  assert.equal(start[3], "good", "start_scan must run with the caller's JWT");
  assert.equal(start[2].p_scan_type, "message");
  assert.equal(start[2].p_content_sha256, null);
  assert.ok(!start[2].p_content_preview.includes("482913"), "long digit runs are masked in the preview");

  const done = calls[1][2];
  assert.equal(done.p_scan_id, "scan-1");
  assert.equal(done.p_threat_classification, "phishing");
  assert.ok(done.p_risk_score >= 65 && done.p_risk_score <= 100);
  assert.ok(Array.isArray(done.p_recommendations) && done.p_recommendations.length > 0);
});

test("scan: SMS / WhatsApp channel is recorded; link maps to 'url'", async () => {
  let r = fakeDeps();
  await run(makeScanHandler, r.deps, req({ scan_type: "message", channel: "whatsapp", message: "hi, is this still available?" }));
  assert.equal(r.calls[0][2].p_scan_type, "whatsapp");
  r = fakeDeps();
  await run(makeScanHandler, r.deps, req({ scan_type: "link", url: "https://www.paypal.com/signin" }));
  assert.equal(r.calls[0][2].p_scan_type, "url");
  assert.equal(r.calls[0][2].p_target_domain, "www.paypal.com");
});

test("scan: Private mode sends no preview at all", async () => {
  const { deps, calls } = fakeDeps();
  await run(makeScanHandler, deps, req({ scan_type: "message", message: SCAM, save_preview: false }));
  assert.equal(calls[0][2].p_content_preview, null);
});

test("scan: database refusals map to friendly statuses and never complete a scan", async () => {
  const cases = [
    ["quota_exceeded", 429], ["maintenance_mode", 503], ["feature_disabled", 503],
    ["account_suspended", 403], ["not_a_member", 403],
  ];
  for (const [message, status] of cases) {
    const { deps, calls } = fakeDeps({ startError: { message } });
    const res = await run(makeScanHandler, deps, req({ scan_type: "message", message: SCAM }));
    assert.equal(res.statusCode, status, message);
    assert.equal(res.body.code, message);
    assert.ok(!rpcNames(calls).includes("admin.rpc:complete_scan"));
  }
});

test("scan: if saving the result fails, the allowance is refunded", async () => {
  const { deps, calls } = fakeDeps({ completeError: { message: "boom" } });
  const res = await run(makeScanHandler, deps, req({ scan_type: "message", message: SCAM }));
  assert.equal(res.statusCode, 500);
  const fail = calls.find((c) => c[1] === "fail_scan");
  assert.ok(fail, "fail_scan must be called");
  assert.equal(fail[2].p_refund, true);
  assert.equal(fail[2].p_scan_id, "scan-1");
});

test("scan: what is saved has no addresses, subjects, recipients or URL query strings", async () => {
  const { deps, calls } = fakeDeps();
  await run(makeScanHandler, deps, req({
    scan_type: "email",
    sender: "John Smith <john.smith@paypa1-secure.xyz>",
    reply_to: "private.person@gmail.com",
    recipient: "me@mycompany.co.za",
    subject: "Urgent: verify account 12345678",
    body: "Please log in at https://paypa1-secure.xyz/login?token=ABC123SECRET now.",
  }));
  const startArgs = JSON.stringify(calls[0][2]);
  const saved = JSON.stringify(calls[1][2]);
  for (const leaked of ["john.smith", "private.person", "me@mycompany", "ABC123SECRET", "12345678"]) {
    assert.ok(!saved.includes(leaked), `saved result must not contain ${leaked}`);
    assert.ok(!startArgs.includes(leaked), `start args must not contain ${leaked}`);
  }
  assert.ok(saved.includes("paypa1-secure.xyz"), "domains are kept");
});

test("storage sanitiser keeps the verdict untouched", () => {
  const r = runAnalyzeEmail({ sender: "a@b-secure.xyz", subject: "s", body: "go to https://b-secure.xyz/x?y=1" });
  const s = sanitiseForStorage(r);
  assert.equal(s.score, r.score);
  assert.equal(s.verdict, r.verdict);
  assert.equal(s.technical.extracted_urls[0], "https://b-secure.xyz/x");
});

test("preview never includes a link's query string", () => {
  const p = buildPreview({ type: "link", payload: { url: "https://example.com/reset?token=SECRET99" } });
  assert.equal(p, "example.com/reset");
});

/* ---------- /api/benchmark ---------- */
test("benchmark: unauthenticated 401, non-admin 403, admin 200", async () => {
  const rows = [{ type: "url", content: "https://www.paypal.com/signin", expected: "safe" }];
  let r = fakeDeps();
  assert.equal((await run(makeBenchmarkHandler, r.deps, req({ rows }, { token: null }))).statusCode, 401);
  r = fakeDeps({ role: null });
  assert.equal((await run(makeBenchmarkHandler, r.deps, req({ rows }))).statusCode, 403);
  r = fakeDeps({ role: "super_admin" });
  const ok = await run(makeBenchmarkHandler, r.deps, req({ rows }));
  assert.equal(ok.statusCode, 200);
  assert.equal(ok.body.ok, true);
});

/* ---------- /api/contact ---------- */
test("contact: validates, honeypot, and stores server-side", async () => {
  let r = fakeDeps();
  let res = await run(makeContactHandler, r.deps, req({ name: "Sam", email: "nope", message: "hello there" }, { token: null }));
  assert.equal(res.statusCode, 400);

  r = fakeDeps();
  res = await run(makeContactHandler, r.deps, req({ name: "Bot", email: "b@x.com", message: "spam spam", website: "http://spam" }, { token: null }));
  assert.equal(res.statusCode, 200);
  assert.deepEqual(r.calls, [], "honeypot submissions are dropped silently");

  r = fakeDeps();
  res = await run(makeContactHandler, r.deps, req({ name: "Sam", email: "SAM@School.org", topic: "education", message: "We are a school with 40 staff." }, { token: null }));
  assert.equal(res.statusCode, 200);
  const insert = r.calls.find((c) => c[0] === "insert");
  assert.equal(insert[1], "contact_messages");
  assert.equal(insert[2].email, "sam@school.org");
  assert.equal(insert[2].topic, "education");
  assert.equal(insert[2].user_id, null);

  r = fakeDeps();
  await run(makeContactHandler, r.deps, req({ name: "Sam", email: "s@x.com", topic: "<script>", message: "hello there" }));
  assert.equal(r.calls.find((c) => c[0] === "insert")[2].topic, "general", "unknown topics fall back");
  assert.equal(r.calls.find((c) => c[0] === "insert")[2].user_id, "user-1", "signed-in senders are linked");
});

/* ---------- /api/account-delete ---------- */
test("account-delete: needs a session and typed confirmation", async () => {
  let r = fakeDeps();
  assert.equal((await run(makeAccountDeleteHandler, r.deps, req({ confirm: "DELETE" }, { token: null }))).statusCode, 401);
  r = fakeDeps();
  assert.equal((await run(makeAccountDeleteHandler, r.deps, req({ confirm: "yes" }))).statusCode, 400);
  assert.ok(!r.calls.some((c) => c[0] === "deleteUser"));
  r = fakeDeps();
  const res = await run(makeAccountDeleteHandler, r.deps, req({ confirm: "DELETE" }));
  assert.equal(res.statusCode, 200);
  assert.deepEqual(r.calls.find((c) => c[0] === "deleteUser"), ["deleteUser", "user-1"]);
});

test("account-delete: sole owner of an organisation is blocked with 409", async () => {
  const r = fakeDeps({ ownedResult: { data: [{ organisation_id: "org-1" }], error: null }, otherOwners: 0 });
  const res = await run(makeAccountDeleteHandler, r.deps, req({ confirm: "DELETE" }));
  assert.equal(res.statusCode, 409);
  assert.ok(!r.calls.some((c) => c[0] === "deleteUser"));
});
