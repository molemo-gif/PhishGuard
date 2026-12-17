import { supabase } from "../lib/supabase.js";

const GENERIC_ERROR = "PhishGuard couldn't complete the scan. Please try again.";
const OFFLINE_ERROR = "Can't reach PhishGuard right now. Check your connection and try again.";

export class ScanError extends Error {
  constructor(message, { code, status } = {}) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

export function parseScanError(err) {
  if (!(err instanceof ScanError)) console.error("[PhishGuard]", err);
  return err?.message || GENERIC_ERROR;
}

/** Sends the signed-in user's session token. The server verifies it; nothing here is trusted by itself. */
export async function authedPost(path, body) {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new ScanError("Your session has expired. Please sign in again.", { code: "unauthenticated", status: 401 });

  let res;
  try {
    res = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    });
  } catch {
    throw new ScanError(OFFLINE_ERROR);
  }

  let json;
  try {
    json = await res.json();
  } catch {
    throw new ScanError(res.status >= 500 ? OFFLINE_ERROR : GENERIC_ERROR, { status: res.status });
  }
  if (!res.ok || json.ok === false) {
    throw new ScanError(json.error || json.message || GENERIC_ERROR, { code: json.code, status: res.status });
  }
  return json;
}

const post = (body) => authedPost("/api/scan", body);

export const scanMessage = ({ message, channel }, opts = {}) => post({ scan_type: "message", message, channel, ...opts });
export const scanLink = ({ url }, opts = {}) => post({ scan_type: "link", url, ...opts });
export const scanEmail = (email, opts = {}) => post({ scan_type: "email", ...email, ...opts });
