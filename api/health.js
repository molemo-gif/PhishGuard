// GET /api/health: uptime check; also reports whether the server environment is configured.
import { json } from "./_lib/http.js";

export default function handler(_req, res) {
  const configured = Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_ANON_KEY && process.env.SUPABASE_SERVICE_ROLE_KEY);
  return json(res, 200, { ok: true, service: "PhishGuard", configured });
}
