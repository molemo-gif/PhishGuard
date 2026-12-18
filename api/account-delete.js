// POST /api/account-delete { confirm: "DELETE" }: permanently erases the signed-in user's account and data.
// Cascades remove their profile, subscription, usage and personal scans (see the database triggers).
import { getDeps as defaultGetDeps } from "./_lib/deps.js";
import { authenticate, json, methodNotAllowed } from "./_lib/http.js";
import { captureError, withRequestLogging } from "./_lib/logger.js";

export function makeAccountDeleteHandler(getDeps = defaultGetDeps) {
  return async function handler(req, res) {
    if (req.method !== "POST") return methodNotAllowed(res);
    let deps;
    try {
      deps = getDeps();
    } catch (err) {
      captureError(err, { event: "account_delete.config_error" });
      return json(res, 500, { ok: false, error: "The server isn't configured yet." });
    }
    const session = await authenticate(req, deps);
    if (!session) return json(res, 401, { ok: false, code: "unauthenticated", error: "Please sign in again." });
    if (req.body?.confirm !== "DELETE") return json(res, 400, { ok: false, error: 'Type DELETE to confirm.' });

    const uid = session.user.id;
    // An organisation must never be left without an owner.
    const { data: owned, error: ownedError } = await deps.admin
      .from("organisation_memberships")
      .select("organisation_id")
      .eq("user_id", uid)
      .eq("role", "owner")
      .eq("status", "active");
    if (ownedError) {
      captureError(ownedError, { event: "account_delete.owner_lookup_failed" });
      return json(res, 500, { ok: false, error: "We couldn't delete your account. Please try again." });
    }
    for (const { organisation_id } of owned || []) {
      const { count } = await deps.admin
        .from("organisation_memberships")
        .select("id", { count: "exact", head: true })
        .eq("organisation_id", organisation_id)
        .eq("role", "owner")
        .eq("status", "active")
        .neq("user_id", uid);
      if (!count) {
        return json(res, 409, {
          ok: false,
          code: "last_owner",
          error: "You are the only owner of an organisation. Transfer ownership first, then delete your account.",
        });
      }
    }

    const { error } = await deps.admin.auth.admin.deleteUser(uid);
    if (error) {
      captureError(error, { event: "account_delete.delete_user_failed" });
      return json(res, 500, { ok: false, error: "We couldn't delete your account. Please try again." });
    }
    return json(res, 200, { ok: true });
  };
}

export default withRequestLogging(makeAccountDeleteHandler(), "/api/account-delete");
