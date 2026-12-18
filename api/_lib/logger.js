// Structured, PII-free observability helpers shared by every API route.
// - One JSON object per log line (stdout for info, stderr for warn/error).
// - Request logs carry a correlation id, route, method, query-free path, status and duration.
// - Bodies, auth headers, emails, tokens, secrets, query strings and long digit runs are never emitted.
// - Errors go through captureError(), which emits a scrubbed structured event and forwards a sanitized
//   payload to an optional error-tracking hook registered with setErrorTracker().
import crypto from "node:crypto";
import { AsyncLocalStorage } from "node:async_hooks";
import { performance } from "node:perf_hooks";

const SERVICE = "phishguard";
const storage = new AsyncLocalStorage();

const REQUEST_ID_RE = /^[A-Za-z0-9_-]{8,64}$/;
const FIELD_KEY_RE = /^[A-Za-z][A-Za-z0-9_]{0,63}$/;
const RESERVED_KEYS = new Set(["time", "level", "service", "env", "event", "request_id"]);
const CONTEXT_KEYS = new Set(["route", "method", "path"]);

// Keys whose values must never reach a log line or error-tracker payload.
const FORBIDDEN_FIELDS = new Set([
  "authorization", "proxyauthorization", "cookie", "setcookie",
  "token", "accesstoken", "refreshtoken", "idtoken", "bearer",
  "secret", "clientsecret", "password", "passwd", "passphrase",
  "servicerolekey", "apikey", "publishablekey", "anonkey",
  "body", "requestbody", "responsebody", "content", "message", "preview",
  "email", "recipient", "sender", "subject", "phone", "mobile",
  "ip", "ipaddress", "remoteaddr", "forwardedfor", "useragent",
  "url", "query", "querystring", "rawurl",
  "stack", "userid", "uid", "accountid",
]);

/** Scrubs common secret/PII shapes from a free-text value and truncates it. */
export function scrubText(value, maxLength = 400) {
  if (typeof value !== "string") return "";
  let text = value.slice(0, 4000);
  text = text
    .replace(/\r?\n|\r|\t/g, " ")
    .replace(/\bBearer\s+[A-Za-z0-9._~+/-]+=*/gi, "Bearer [redacted]")
    .replace(/\bBasic\s+[A-Za-z0-9+/=]+/gi, "Basic [redacted]")
    .replace(/\b(access_token|refresh_token|id_token|token|secret|password|passwd|api[_-]?key|authorization)=([^\s&"']+)/gi, "$1=[redacted]")
    .replace(/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{4,}\b/g, "[redacted-jwt]")
    .replace(/\bsb_(?:secret|publishable)_[A-Za-z0-9_-]+/g, "[redacted-key]")
    .replace(/\b(?:sk|pk)_(?:test|live)_[A-Za-z0-9]+/g, "[redacted-key]")
    .replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, "[redacted-email]")
    .replace(/https?:\/\/[^\s"'<>]+/gi, "[redacted-url]")
    .replace(/\b\d{6,}\b/g, "[redacted-number]")
    .replace(/\s+/g, " ")
    .trim();
  return text.length > maxLength ? `${text.slice(0, maxLength - 1)}…` : text;
}

function sanitizeFields(fields) {
  const clean = {};
  if (!fields || typeof fields !== "object" || Array.isArray(fields)) return clean;
  for (const [key, value] of Object.entries(fields)) {
    if (!FIELD_KEY_RE.test(key)) continue;
    const normalized = key.toLowerCase().replace(/[-_]/g, "");
    if (FORBIDDEN_FIELDS.has(normalized)) continue;
    if (value === undefined || value === null) continue;
    if (typeof value === "string") clean[key] = scrubText(value);
    else if (typeof value === "number" && Number.isFinite(value)) clean[key] = value;
    else if (typeof value === "boolean") clean[key] = value;
  }
  return clean;
}

function serializeError(error) {
  if (error instanceof Error) {
    const out = {
      error_name: scrubText(error.name || "Error", 80),
      error_message: scrubText(error.message || "", 300),
    };
    if (typeof error.code === "string" || typeof error.code === "number") out.error_code = scrubText(String(error.code), 60);
    return out;
  }
  if (typeof error === "string") return { error_name: "Error", error_message: scrubText(error, 300) };
  if (error && typeof error === "object") {
    const code = error.code ?? error.status;
    const message = error.message ?? error.error_description ?? "";
    const out = {
      error_name: scrubText(typeof error.name === "string" ? error.name : "Error", 80),
      error_message: scrubText(typeof message === "string" ? message : String(message), 300),
    };
    if ((typeof code === "string" || typeof code === "number") && String(code)) out.error_code = scrubText(String(code), 60);
    return out;
  }
  return { error_name: "Error", error_message: "Unknown error" };
}

/** Preserves a safe caller-supplied correlation id or generates a fresh UUID. */
export function resolveRequestId(req) {
  const raw = req?.headers?.["x-request-id"] ?? req?.headers?.["X-Request-Id"];
  const incoming = Array.isArray(raw) ? raw[0] : raw;
  if (typeof incoming === "string") {
    const candidate = incoming.trim();
    if (REQUEST_ID_RE.test(candidate)) return candidate;
  }
  return crypto.randomUUID();
}

/** Returns the request path only: no query string, fragment, or control characters. */
export function requestPath(req) {
  const raw = typeof req?.url === "string" ? req.url : "/";
  const pathOnly = raw.split(/[?#]/, 1)[0] || "/";
  return scrubText(pathOnly, 200);
}

function requestMethod(req) {
  const raw = typeof req?.method === "string" ? req.method.toUpperCase() : "";
  return /^[A-Z]{3,10}$/.test(raw) ? raw : "UNKNOWN";
}

/** Default sink: one JSON line per record to stdout (info) or stderr (warn/error). */
export function defaultLogSink(record) {
  const line = JSON.stringify(record);
  if (record.level === "error" || record.level === "warn") console.error(line);
  else console.log(line);
}

export function createLogger(options = {}) {
  let sink = typeof options.sink === "function" ? options.sink : defaultLogSink;
  let errorTracker = typeof options.errorTracker === "function" ? options.errorTracker : null;
  const now = typeof options.now === "function" ? options.now : () => new Date();
  const environment = typeof options.environment === "function"
    ? options.environment
    : () => options.environment || process.env.VERCEL_ENV || process.env.NODE_ENV || "development";

  function emit(level, event, fields = {}, explicitContext) {
    const context = explicitContext ?? storage.getStore();
    const safeFields = sanitizeFields(fields);
    for (const key of RESERVED_KEYS) delete safeFields[key];
    if (context) {
      for (const key of CONTEXT_KEYS) delete safeFields[key];
    }
    const record = {
      time: now().toISOString(),
      level,
      service: SERVICE,
      env: String(environment()),
      event,
      ...(context
        ? { request_id: context.requestId, route: context.route, method: context.method, path: context.path }
        : {}),
      ...safeFields,
    };
    try {
      sink(record);
    } catch {
      // Logging must never break request handling.
    }
    return record;
  }

  function captureError(error, fields = {}) {
    const { event = "error.captured", ...rest } = fields || {};
    const errorFields = serializeError(error);
    const record = emit("error", String(event), { ...rest, ...errorFields });
    if (errorTracker) {
      const { time, level: _level, ...details } = record;
      const payload = { timestamp: time, ...details };
      try {
        const maybePromise = errorTracker(payload);
        if (maybePromise && typeof maybePromise.then === "function") {
          maybePromise.then(undefined, () => {});
        }
      } catch {
        // Error-tracker failures must never affect requests.
      }
    }
    return record;
  }

  function withRequestLogging(handler, route = "") {
    return async function loggedHandler(req, res) {
      const startedAt = performance.now();
      const requestId = resolveRequestId(req);
      const method = requestMethod(req);
      const path = requestPath(req);
      const routeName = typeof route === "string" && route ? route : path;
      const context = { requestId, route: routeName, method, path };
      let finished = false;
      let responded = false;

      const finish = () => {
        if (finished) return;
        finished = true;
        responded = true;
        const durationMs = Math.round((performance.now() - startedAt) * 100) / 100;
        emit("info", "request.completed", {
          status: Number.isFinite(res.statusCode) ? res.statusCode : 0,
          duration_ms: durationMs,
        }, context);
      };

      try {
        if (typeof res.setHeader === "function") res.setHeader("X-Request-Id", requestId);
      } catch {
        // Header setting is best-effort only.
      }

      if (typeof res.json === "function") {
        const originalJson = res.json;
        res.json = function patchedJson(...args) {
          try {
            return originalJson.apply(this, args);
          } finally {
            finish();
          }
        };
      }
      if (typeof res.end === "function") {
        const originalEnd = res.end;
        res.end = function patchedEnd(...args) {
          try {
            return originalEnd.apply(this, args);
          } finally {
            finish();
          }
        };
      }

      return storage.run(context, async () => {
        try {
          return await handler(req, res);
        } catch (error) {
          captureError(error, { event: "request.unhandled_error" });
          if (!responded && !res.headersSent) {
            try {
              if (typeof res.setHeader === "function") res.setHeader("Cache-Control", "no-store");
              res.status(500).json({
                ok: false,
                error: "Something went wrong on our side. Please try again.",
                request_id: requestId,
              });
            } catch {
              // Response is already unusable; the error has still been captured.
            }
          }
          return undefined;
        }
      });
    };
  }

  return {
    info: (event, fields) => emit("info", event, fields),
    warn: (event, fields) => emit("warn", event, fields),
    error: (event, fields) => emit("error", event, fields),
    captureError,
    withRequestLogging,
    setSink(nextSink) {
      if (nextSink !== null && typeof nextSink !== "function") throw new TypeError("Log sink must be a function or null");
      sink = nextSink || defaultLogSink;
    },
    setErrorTracker(tracker) {
      if (tracker !== null && typeof tracker !== "function") throw new TypeError("Error tracker must be a function or null");
      errorTracker = tracker;
    },
  };
}

export const logger = createLogger();
export const withRequestLogging = (handler, route) => logger.withRequestLogging(handler, route);
export const captureError = (error, fields) => logger.captureError(error, fields);
