// Builds the Supabase clients used by the API. Keys come from server-only environment variables.
import { createClient } from "@supabase/supabase-js";

export class ConfigError extends Error {}

const AUTH_OPTS = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false };

export function buildDeps(env = process.env) {
  const url = env.SUPABASE_URL;
  const anon = env.SUPABASE_ANON_KEY;
  const service = env.SUPABASE_SERVICE_ROLE_KEY;
  const missing = [["SUPABASE_URL", url], ["SUPABASE_ANON_KEY", anon], ["SUPABASE_SERVICE_ROLE_KEY", service]]
    .filter(([, v]) => !v)
    .map(([k]) => k);
  if (missing.length) throw new ConfigError(`Missing environment variables: ${missing.join(", ")}`);

  // Service-role client: bypasses RLS. Used ONLY for server-side operations the user must not do themselves
  // (completing a scan, deleting an account, saving contact messages). It never leaves the server.
  const admin = createClient(url, service, { auth: AUTH_OPTS });

  return {
    admin,
    // Client that acts AS the signed-in user (their JWT), so RLS and auth.uid() inside the database apply.
    userClient: (token) =>
      createClient(url, anon, { auth: AUTH_OPTS, global: { headers: { Authorization: `Bearer ${token}` } } }),
  };
}

let cached = null;
export function getDeps() {
  if (!cached) cached = buildDeps(process.env);
  return cached;
}
