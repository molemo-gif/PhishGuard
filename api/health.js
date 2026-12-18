// GET /api/health: readiness check. Performs a lightweight real database probe and reports
// whether the server dependencies are configured and reachable. Returns 503 when not ready.
import { performance } from "node:perf_hooks";
import { getDeps as defaultGetDeps } from "./_lib/deps.js";
import { json, methodNotAllowed } from "./_lib/http.js";
import { captureError, withRequestLogging } from "./_lib/logger.js";

// Cold PostgREST connections can take ~1.5s from outside Vercel; keep a bounded timeout
// that still fails fast during a real outage. Warm probes are typically ~200ms.
export const DB_PROBE_TIMEOUT_MS = 2500;

export function makeHealthHandler(getDeps = defaultGetDeps, options = {}) {
  const timeoutMs = Number.isFinite(options.timeoutMs) && options.timeoutMs > 0
    ? options.timeoutMs
    : DB_PROBE_TIMEOUT_MS;

  async function probeDatabase(deps) {
    const startedAt = performance.now();
    const controller = new AbortController();
    let timer;
    try {
      let query = deps.admin.from("plans").select("code").limit(1);
      if (query && typeof query.abortSignal === "function") query = query.abortSignal(controller.signal);
      const timeout = new Promise((_, reject) => {
        timer = setTimeout(() => {
          controller.abort();
          const error = new Error(`database probe timed out after ${timeoutMs}ms`);
          error.code = "ETIMEDOUT";
          reject(error);
        }, timeoutMs);
      });
      const result = await Promise.race([Promise.resolve(query), timeout]);
      if (!result || result.error) throw result?.error || new Error("database probe returned no result");
      return { ok: true, latency_ms: Math.round((performance.now() - startedAt) * 100) / 100 };
    } catch (error) {
      return { ok: false, latency_ms: Math.round((performance.now() - startedAt) * 100) / 100, error };
    } finally {
      clearTimeout(timer);
    }
  }

  return async function handler(req, res) {
    if (req.method !== "GET") return methodNotAllowed(res, "GET");

    let deps;
    try {
      deps = getDeps();
    } catch (err) {
      captureError(err, { event: "health.config_error" });
      return json(res, 503, {
        ok: false,
        service: "PhishGuard",
        configured: false,
        database: { ok: false, latency_ms: null },
      });
    }

    const probe = await probeDatabase(deps);
    if (!probe.ok) {
      captureError(probe.error, {
        event: "health.database_probe_failed",
        timeout_ms: timeoutMs,
        latency_ms: probe.latency_ms,
      });
      return json(res, 503, {
        ok: false,
        service: "PhishGuard",
        configured: true,
        database: { ok: false, latency_ms: probe.latency_ms },
      });
    }

    return json(res, 200, {
      ok: true,
      service: "PhishGuard",
      configured: true,
      database: { ok: true, latency_ms: probe.latency_ms },
    });
  };
}

export default withRequestLogging(makeHealthHandler(), "/api/health");
