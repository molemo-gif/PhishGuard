// POST /api/scan: the only way to run a scan.
//   1. verify the caller's Supabase session
//   2. validate input and run the detection engine (cheap, in-memory)
//   3. start_scan  (as the user) → the database enforces plan limits atomically
//   4. complete_scan (service role) → saves the result; fail_scan refunds the allowance if saving fails
import { getDeps as defaultGetDeps } from "./_lib/deps.js";
import { authenticate, dbErrorResponse, json, methodNotAllowed } from "./_lib/http.js";
import { captureError, withRequestLogging } from "./_lib/logger.js";
import { analyse, buildPreview, parseScanRequest, targetDomain, toCompleteScanArgs } from "./_lib/scanService.js";

const contentLength = (payload) =>
  Object.values(payload).reduce((n, v) => n + (typeof v === "string" ? v.length : 0), 0);

export function makeScanHandler(getDeps = defaultGetDeps) {
  return async function handler(req, res) {
    if (req.method !== "POST") return methodNotAllowed(res);

    let deps;
    try {
      deps = getDeps();
    } catch (err) {
      captureError(err, { event: "scan.config_error" });
      return json(res, 500, { ok: false, error: "The server isn't configured yet." });
    }

    const session = await authenticate(req, deps);
    if (!session) {
      return json(res, 401, { ok: false, code: "unauthenticated", error: "Please sign in to run a scan." });
    }

    const parsed = parseScanRequest(req.body);
    if (parsed.error) return json(res, 400, { ok: false, error: parsed.error });

    // Run the engine first so invalid input (e.g. "not a URL") never costs the user a scan.
    let result;
    try {
      result = analyse(parsed);
    } catch (err) {
      captureError(err, { event: "scan.engine_error" });
      return json(res, 500, { ok: false, error: "PhishGuard could not complete the analysis. Please try again." });
    }
    if (!result?.ok) return json(res, 400, { ok: false, error: result?.error || "That input could not be analysed." });

    const user = deps.userClient(session.token);
    const { data: scan, error: startError } = await user.rpc("start_scan", {
      p_scan_type: parsed.dbType,
      p_organisation_id: parsed.organisationId,
      p_content_sha256: null, // no content fingerprint is kept
      p_content_length: contentLength(parsed.payload),
      p_content_preview: parsed.savePreview ? buildPreview(parsed) : null,
      p_target_domain: targetDomain(result),
    });
    if (startError || !scan?.id) return dbErrorResponse(res, startError || new Error("start_scan returned no row"));

    const { error: completeError } = await deps.admin.rpc("complete_scan", toCompleteScanArgs(scan.id, result));
    if (completeError) {
      captureError(completeError, { event: "scan.complete_scan_failed" });
      const { error: failError } = await deps.admin.rpc("fail_scan", {
        p_scan_id: scan.id,
        p_reason: "could not save result",
        p_refund: true,
      });
      if (failError) captureError(failError, { event: "scan.fail_scan_failed" });
      return json(res, 500, { ok: false, error: "We couldn't save your scan, so it wasn't counted. Please try again." });
    }

    const { data: usage } = await user.rpc("get_usage_summary", { p_organisation_id: parsed.organisationId });
    return json(res, 200, { ...result, scan_id: scan.id, usage: usage ?? null });
  };
}

export default withRequestLogging(makeScanHandler(), "/api/scan");
