// Small helpers shared by every API route.
import { captureError } from "./logger.js";

export function json(res, status, body, headers = {}) {
  res.setHeader("Cache-Control", "no-store");
  for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
  return res.status(status).json(body);
}

export function methodNotAllowed(res, allow = "POST") {
  return json(res, 405, { ok: false, error: "Method not allowed." }, { Allow: allow });
}

export function bearerToken(req) {
  const header = req.headers?.authorization || req.headers?.Authorization || "";
  return typeof header === "string" && header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
}

/** Verifies the caller's Supabase JWT with the Auth server. Returns { user, token } or null. */
export async function authenticate(req, deps) {
  const token = bearerToken(req);
  if (!token) return null;
  const { data, error } = await deps.admin.auth.getUser(token);
  if (error || !data?.user) return null;
  return { user: data.user, token };
}

/** Only real strings are accepted from the client; anything else becomes "". */
export const str = (v) => (typeof v === "string" ? v.trim() : "");

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Maps database exception names (raised by our SQL functions) to safe, friendly HTTP responses. */
const DB_ERRORS = {
  quota_exceeded: [429, "You've used all your scans for this month. Upgrade your plan or wait for your allowance to reset."],
  maintenance_mode: [503, "PhishGuard is briefly down for maintenance. Please try again soon."],
  feature_disabled: [503, "This type of scan is temporarily unavailable."],
  account_suspended: [403, "This account has been suspended. Please contact support."],
  organisation_suspended: [403, "This organisation's account is suspended. Please contact your administrator."],
  not_a_member: [403, "You don't have access to that organisation."],
  not_authenticated: [401, "Please sign in to continue."],
  invalid_scan_type: [400, "That scan type isn't supported."],
  last_owner: [409, "You are the only owner of an organisation. Transfer ownership or delete the organisation first."],
};

export function dbErrorResponse(res, error) {
  const text = `${error?.message || ""} ${error?.details || ""}`;
  const code = Object.keys(DB_ERRORS).find((k) => text.includes(k));
  if (code) {
    const [status, message] = DB_ERRORS[code];
    return json(res, status, { ok: false, code, error: message });
  }
  captureError(error, { event: "api.database_error" });
  return json(res, 500, { ok: false, error: "Something went wrong on our side. Please try again." });
}
