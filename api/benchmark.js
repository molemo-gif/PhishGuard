// POST /api/benchmark { rows }: accuracy benchmark. Platform administrators only
// (role + two-factor session are checked inside the database, not trusted from the browser).
import { runBenchmark } from "../engine/benchmarkRunner.js";
import { getDeps as defaultGetDeps } from "./_lib/deps.js";
import { authenticate, json, methodNotAllowed } from "./_lib/http.js";
import { captureError, withRequestLogging } from "./_lib/logger.js";

export function makeBenchmarkHandler(getDeps = defaultGetDeps) {
  return async function handler(req, res) {
    if (req.method !== "POST") return methodNotAllowed(res);
    let deps;
    try {
      deps = getDeps();
    } catch (err) {
      captureError(err, { event: "benchmark.config_error" });
      return json(res, 500, { ok: false, error: "The server isn't configured yet." });
    }
    const session = await authenticate(req, deps);
    if (!session) return json(res, 401, { ok: false, code: "unauthenticated", error: "Please sign in." });

    const { data: role } = await deps.userClient(session.token).rpc("get_my_platform_role");
    if (!role) {
      return json(res, 403, {
        ok: false,
        code: "forbidden",
        error: "Administrator access with two-factor sign-in is required.",
      });
    }

    const rows = req.body?.rows;
    if (!Array.isArray(rows) || rows.length === 0) {
      return json(res, 400, { ok: false, error: "Request body must include a non-empty `rows` array." });
    }
    if (rows.length > 5000) return json(res, 400, { ok: false, error: "Maximum 5000 rows per run. Split your CSV." });
    try {
      return json(res, 200, { ok: true, ...runBenchmark(rows) });
    } catch (err) {
      captureError(err, { event: "benchmark.run_failed" });
      return json(res, 500, { ok: false, error: "Benchmark failed." });
    }
  };
}

export default withRequestLogging(makeBenchmarkHandler(), "/api/benchmark");
