/**
 * Live PostgreSQL / Supabase Integration Tests (PG-003).
 *
 * Tests real RLS policies, atomic scan quota locking, fail_scan refunds,
 * SECURITY DEFINER privilege boundaries, and user deletion cascades.
 *
 * Safety:
 *   - Skips automatically when STAGING_SUPABASE_URL is not configured so `npm test` remains offline-safe.
 *   - REFUSES to execute against production project `vkagegmbvixoxawprfwq`.
 */
import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const stagingEnv = path.join(root, ".env.staging");
if (fs.existsSync(stagingEnv)) process.loadEnvFile(stagingEnv);

const PROD_REF = "vkagegmbvixoxawprfwq";
const url = process.env.STAGING_SUPABASE_URL || "";
const anon = process.env.STAGING_SUPABASE_ANON_KEY || "";
const service = process.env.STAGING_SUPABASE_SERVICE_ROLE_KEY || "";

const configured = Boolean(url && anon && service);
if (url.includes(PROD_REF)) {
  throw new Error(`SAFETY ABORT: STAGING_SUPABASE_URL points to production (${PROD_REF}).`);
}

const skipReason = configured
  ? false
  : "STAGING_SUPABASE_URL / STAGING_SUPABASE_ANON_KEY / STAGING_SUPABASE_SERVICE_ROLE_KEY not set";

const AUTH_OPTS = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false };

async function createTempUser(admin, anonKey, prefix) {
  const email = `${prefix}-${crypto.randomUUID()}@integration.test`;
  const password = `PgTest!${crypto.randomBytes(12).toString("hex")}`;
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: `Test ${prefix}` },
  });
  assert.ifError(error);
  const anonClient = createClient(url, anonKey, { auth: AUTH_OPTS });
  const { data: signedIn, error: signErr } = await anonClient.auth.signInWithPassword({ email, password });
  assert.ifError(signErr);
  const userClient = createClient(url, anonKey, {
    auth: AUTH_OPTS,
    global: { headers: { Authorization: `Bearer ${signedIn.session.access_token}` } },
  });
  return { id: data.user.id, email, client: userClient };
}

test("staging DB: plans reconciliation (009), RLS isolation, quota concurrency, and cascade delete", { skip: skipReason }, async () => {
  const admin = createClient(url, service, { auth: AUTH_OPTS });
  const anonClient = createClient(url, anon, { auth: AUTH_OPTS });

  // 1. Verify plans table has free + personal (and no legacy 'pro')
  const { data: plans, error: plansErr } = await anonClient.from("plans").select("code,price_cents,monthly_scan_limit");
  assert.ifError(plansErr);
  const codes = new Set(plans.map((p) => p.code));
  assert.ok(codes.has("free"), "free plan must be publicly readable");
  assert.ok(codes.has("personal"), "personal plan must exist (migration 009)");
  assert.ok(!codes.has("pro"), "legacy pro code must not exist");

  const userA = await createTempUser(admin, anon, "usera");
  const userB = await createTempUser(admin, anon, "userb");

  try {
    // 2. Verify handle_new_user bootstrap created profile + free subscription
    const { data: usageA, error: usageErr } = await userA.client.rpc("get_usage_summary", { p_organisation_id: null });
    assert.ifError(usageErr);
    assert.equal(usageA.plan_code, "free");
    assert.equal(usageA.scan_limit, 5);
    assert.equal(usageA.scans_used, 0);

    // 3. Verify non-admin get_my_platform_role returns null
    const { data: roleA } = await userA.client.rpc("get_my_platform_role");
    assert.equal(roleA, null);

    // 4. Verify complete_scan and fail_scan are blocked for authenticated users
    const { error: unauthComplete } = await userA.client.rpc("complete_scan", {
      p_scan_id: crypto.randomUUID(),
      p_risk_score: 50,
      p_threat_classification: "suspicious",
      p_analysis_summary: "forged",
    });
    assert.ok(unauthComplete, "authenticated role must not execute complete_scan");

    // 5. Atomic concurrency test: 8 parallel start_scan calls on 5-scan limit -> 5 succeed, 3 hit quota_exceeded
    const parallel = await Promise.all(
      Array.from({ length: 8 }, (_, i) =>
        userA.client.rpc("start_scan", {
          p_scan_type: "url",
          p_organisation_id: null,
          p_content_preview: `example-${i}.test`,
          p_target_domain: `example-${i}.test`,
        }),
      ),
    );
    const succeeded = parallel.filter((r) => !r.error && r.data?.id);
    const quotaFailed = parallel.filter((r) => r.error && String(r.error.message).includes("quota_exceeded"));
    assert.equal(succeeded.length, 5, "exactly 5 scans should succeed under concurrent load");
    assert.equal(quotaFailed.length, 3, "remaining 3 scans must hit quota_exceeded");

    // 6. Complete one scan via service_role and fail+refund another
    const scanId1 = succeeded[0].data.id;
    const scanId2 = succeeded[1].data.id;
    const { error: compErr } = await admin.rpc("complete_scan", {
      p_scan_id: scanId1,
      p_risk_score: 80,
      p_threat_classification: "phishing",
      p_analysis_summary: "Synthetic test phishing",
    });
    assert.ifError(compErr);

    const { error: failErr } = await admin.rpc("fail_scan", {
      p_scan_id: scanId2,
      p_reason: "synthetic refund check",
      p_refund: true,
    });
    assert.ifError(failErr);

    const { data: afterRefund } = await userA.client.rpc("get_usage_summary", { p_organisation_id: null });
    assert.equal(afterRefund.scans_used, 4, "fail_scan with p_refund=true must restore 1 scan");

    // 7. Cross-user RLS isolation: User B cannot read User A's scans or scan_reports
    const { data: leakedScans } = await userB.client.from("scans").select("id").eq("id", scanId1);
    assert.equal(leakedScans.length, 0, "User B must not see User A scans");
    const { data: leakedReports } = await userB.client.from("scan_reports").select("id").eq("scan_id", scanId1);
    assert.equal(leakedReports.length, 0, "User B must not see User A scan_reports");

    // 8. Delete User A and verify profile_delete_cleanup cascade removes personal scans cleanly
    const { error: delErr } = await admin.auth.admin.deleteUser(userA.id);
    assert.ifError(delErr);
    const { data: remainingScans } = await admin.from("scans").select("id").eq("id", scanId1);
    assert.equal(remainingScans.length, 0, "Personal scans must be removed when user is deleted");
  } finally {
    await admin.auth.admin.deleteUser(userA.id).catch(() => {});
    await admin.auth.admin.deleteUser(userB.id).catch(() => {});
  }
});
