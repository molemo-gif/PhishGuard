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

async function createTempSessionUser(admin, anonKey, prefix) {
  const email = `${prefix}-${crypto.randomUUID()}@integration.test`;
  const password = `PgTest!${crypto.randomBytes(12).toString("hex")}`;
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: `Test ${prefix}` },
  });
  assert.ifError(error);
  const client = createClient(url, anonKey, { auth: AUTH_OPTS });
  const { error: signErr } = await client.auth.signInWithPassword({ email, password });
  assert.ifError(signErr);
  return { id: data.user.id, email, password, client };
}

function base32Decode(input) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const cleaned = String(input).toUpperCase().replace(/=+$/, "").replace(/\s+/g, "");
  let bits = 0;
  let value = 0;
  const out = [];
  for (const ch of cleaned) {
    const idx = alphabet.indexOf(ch);
    if (idx === -1) throw new Error(`Invalid base32 character: ${ch}`);
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

function generateTotp(secret, atMs = Date.now()) {
  const key = base32Decode(secret);
  const counter = Math.floor(atMs / 1000 / 30);
  const buf = Buffer.alloc(8);
  buf.writeUInt32BE(Math.floor(counter / 2 ** 32), 0);
  buf.writeUInt32BE(counter >>> 0, 4);
  const hmac = crypto.createHmac("sha1", key).update(buf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    (hmac[offset + 1] << 16) |
    (hmac[offset + 2] << 8) |
    hmac[offset + 3];
  return String(binary % 1_000_000).padStart(6, "0");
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

test("staging DB: user isolation across profiles, subscriptions, usage, scans, reports and audit logs", { skip: skipReason }, async () => {
  const admin = createClient(url, service, { auth: AUTH_OPTS });
  const userA = await createTempUser(admin, anon, "isol-a");
  const userB = await createTempUser(admin, anon, "isol-b");

  try {
    // Own profile update works (column-level UPDATE grant + RLS)
    const { data: ownUpdate, error: ownUpdateErr } = await userA.client
      .from("profiles")
      .update({ full_name: "Synthetic Isolated A" })
      .eq("id", userA.id)
      .select("id,full_name");
    assert.ifError(ownUpdateErr);
    assert.equal(ownUpdate.length, 1);
    assert.equal(ownUpdate[0].full_name, "Synthetic Isolated A");

    // User B cannot read or update User A's profile
    const { data: leakedProfile, error: profErr } = await userB.client.from("profiles").select("id").eq("id", userA.id);
    assert.ifError(profErr);
    assert.equal(leakedProfile.length, 0, "User B must not see User A profile");
    const { data: hackedProfile, error: hackErr } = await userB.client
      .from("profiles")
      .update({ full_name: "Hijacked by B" })
      .eq("id", userA.id)
      .select("id");
    assert.ifError(hackErr);
    assert.equal(hackedProfile.length, 0, "User B must not update User A profile");

    // User B cannot read User A's subscription or usage period
    const { data: leakedSub } = await userB.client.from("subscriptions").select("id").eq("user_id", userA.id);
    assert.equal(leakedSub.length, 0, "User B must not see User A subscription");
    const { data: leakedUsage } = await userB.client.from("usage_periods").select("id").eq("user_id", userA.id);
    assert.equal(leakedUsage.length, 0, "User B must not see User A usage period");

    // User A creates a personal scan; service role completes it
    const { data: scan, error: scanErr } = await userA.client.rpc("start_scan", {
      p_scan_type: "url",
      p_organisation_id: null,
      p_content_preview: "https://example.test/isolated",
      p_target_domain: "example.test",
    });
    assert.ifError(scanErr);
    const { error: compErr } = await admin.rpc("complete_scan", {
      p_scan_id: scan.id,
      p_risk_score: 10,
      p_threat_classification: "safe",
      p_analysis_summary: "Synthetic isolated safe scan",
    });
    assert.ifError(compErr);

    // User B cannot see, delete, or forge state on User A's scan or report
    const { data: leakedScan } = await userB.client.from("scans").select("id").eq("id", scan.id);
    assert.equal(leakedScan.length, 0, "User B must not see User A scan");
    const { data: deletedByB } = await userB.client.from("scans").delete().eq("id", scan.id).select("id");
    assert.equal(deletedByB.length, 0, "User B must not delete User A scan");
    const { data: stillThere } = await userA.client.from("scans").select("id,status").eq("id", scan.id);
    assert.equal(stillThere.length, 1);
    assert.equal(stillThere[0].status, "completed");
    const { data: ownReport } = await userA.client.from("scan_reports").select("id").eq("scan_id", scan.id);
    assert.equal(ownReport.length, 1, "Owner must see own scan report");
    const { data: leakedReport } = await userB.client.from("scan_reports").select("id").eq("scan_id", scan.id);
    assert.equal(leakedReport.length, 0, "User B must not see User A scan report");

    // User B cannot read User A's audit trail (own security/user_activity only)
    const { data: leakedAudit } = await userB.client.from("audit_logs").select("id").eq("actor_user_id", userA.id);
    assert.equal(leakedAudit.length, 0, "User B must not see User A audit rows");

    // Service-role-only RPCs are blocked for authenticated users
    const { error: failBlocked } = await userA.client.rpc("fail_scan", {
      p_scan_id: scan.id,
      p_reason: "forged refund",
      p_refund: true,
    });
    assert.ok(failBlocked, "authenticated role must not execute fail_scan");
    const { error: storeBlocked } = await userA.client.rpc("store_scan_content", {
      p_scan_id: scan.id,
      p_content: "forged",
    });
    assert.ok(storeBlocked, "authenticated role must not execute store_scan_content");
  } finally {
    await admin.auth.admin.deleteUser(userA.id).catch(() => {});
    await admin.auth.admin.deleteUser(userB.id).catch(() => {});
  }
});

test("staging DB: organisation isolation, org scan quota + refund, and last-owner guard", { skip: skipReason }, async () => {
  const admin = createClient(url, service, { auth: AUTH_OPTS });
  const owner = await createTempUser(admin, anon, "org-owner");
  const outsider = await createTempUser(admin, anon, "org-outsider");
  let orgId;

  try {
    const { data: org, error: orgErr } = await owner.client.rpc("create_organisation", {
      p_name: "Synthetic Staging School",
      p_org_type: "school",
      p_contact_email: "office@synthetic-staging.test",
    });
    assert.ifError(orgErr);
    orgId = org.id;

    // Owner can see their organisation; outsider sees no rows in any org-owned table
    const { data: ownerOrgs } = await owner.client.from("organisations").select("id").eq("id", orgId);
    assert.equal(ownerOrgs.length, 1);
    for (const table of ["organisations", "organisation_memberships", "subscriptions", "usage_periods", "scans"]) {
      const col = table === "organisations" ? "id" : "organisation_id";
      const { data: leak, error: leakErr } = await outsider.client.from(table).select("*").eq(col, orgId);
      assert.ifError(leakErr);
      assert.equal(leak.length, 0, `outsider must not read ${table} rows for another organisation`);
    }

    // Outsider cannot start a scan or read usage for an organisation they do not belong to
    const { error: foreignScanErr } = await outsider.client.rpc("start_scan", {
      p_scan_type: "url",
      p_organisation_id: orgId,
      p_content_preview: "https://example.test/foreign",
      p_target_domain: "example.test",
    });
    assert.ok(foreignScanErr && /not_a_member/.test(foreignScanErr.message), "non-member start_scan must fail");
    const { error: foreignUsageErr } = await outsider.client.rpc("get_usage_summary", { p_organisation_id: orgId });
    assert.ok(foreignUsageErr && /not_a_member/.test(foreignUsageErr.message), "non-member get_usage_summary must fail");

    // Outsider cannot update the organisation
    const { data: hijackedOrg } = await outsider.client
      .from("organisations")
      .update({ name: "Hijacked Org" })
      .eq("id", orgId)
      .select("id");
    assert.equal(hijackedOrg.length, 0, "non-member must not update organisation");

    // Owner starts with the free org plan (5 scans)
    const { data: initialUsage, error: initialUsageErr } = await owner.client.rpc("get_usage_summary", { p_organisation_id: orgId });
    assert.ifError(initialUsageErr);
    assert.equal(initialUsage.plan_code, "free");
    assert.equal(initialUsage.scan_limit, 5);
    assert.equal(initialUsage.scans_used, 0);

    // Owner creates an org scan; service role completes it and report is readable by owner only
    const { data: orgScan, error: orgScanErr } = await owner.client.rpc("start_scan", {
      p_scan_type: "email",
      p_organisation_id: orgId,
      p_content_preview: "Synthetic organisation email body",
      p_target_domain: "synthetic-staging.test",
    });
    assert.ifError(orgScanErr);
    assert.equal(orgScan.organisation_id, orgId);
    assert.equal(orgScan.user_id, owner.id);
    const { error: orgCompErr } = await admin.rpc("complete_scan", {
      p_scan_id: orgScan.id,
      p_risk_score: 15,
      p_threat_classification: "safe",
      p_analysis_summary: "Synthetic organisation scan",
    });
    assert.ifError(orgCompErr);
    const { data: afterOrgComplete } = await owner.client.rpc("get_usage_summary", { p_organisation_id: orgId });
    assert.equal(afterOrgComplete.scans_used, 1);
    const { data: ownerOrgScan } = await owner.client.from("scans").select("id").eq("id", orgScan.id);
    assert.equal(ownerOrgScan.length, 1, "org member must see org scan");
    const { data: outsiderOrgScan } = await outsider.client.from("scans").select("id").eq("id", orgScan.id);
    assert.equal(outsiderOrgScan.length, 0, "outsider must not see org scan");
    const { data: outsiderOrgReport } = await outsider.client.from("scan_reports").select("id").eq("scan_id", orgScan.id);
    assert.equal(outsiderOrgReport.length, 0, "outsider must not see org scan report");

    // Failed org scan refunds the organisation's quota
    const { data: refundScan, error: refundScanErr } = await owner.client.rpc("start_scan", {
      p_scan_type: "sms",
      p_organisation_id: orgId,
      p_content_preview: "Synthetic org sms",
    });
    assert.ifError(refundScanErr);
    const { data: beforeRefund } = await owner.client.rpc("get_usage_summary", { p_organisation_id: orgId });
    assert.equal(beforeRefund.scans_used, 2);
    const { error: orgRefundErr } = await admin.rpc("fail_scan", {
      p_scan_id: refundScan.id,
      p_reason: "synthetic org refund check",
      p_refund: true,
    });
    assert.ifError(orgRefundErr);
    const { data: afterOrgRefund } = await owner.client.rpc("get_usage_summary", { p_organisation_id: orgId });
    assert.equal(afterOrgRefund.scans_used, 1, "org fail_scan with p_refund=true must restore 1 scan");

    // Membership guard: a sole active owner cannot be removed (user deletion blocked until org is transferred/removed)
    const { error: deleteOwnerErr } = await admin.auth.admin.deleteUser(owner.id);
    assert.ok(deleteOwnerErr, "deleting the sole organisation owner must be blocked by membership_guard");
  } finally {
    // Organisation deletion cascades memberships/scans/subscriptions/usage_periods, then users can be removed
    if (orgId) {
      const { error: delOrgErr } = await admin.from("organisations").delete().eq("id", orgId);
      if (delOrgErr) console.error("cleanup: org delete failed:", delOrgErr.message);
    }
    await admin.auth.admin.deleteUser(owner.id).catch(() => {});
    await admin.auth.admin.deleteUser(outsider.id).catch(() => {});
  }
});

test("staging DB: subscription lookup, effective-plan fallback and migration 010 customer index", { skip: skipReason }, async () => {
  const admin = createClient(url, service, { auth: AUTH_OPTS });
  const user = await createTempUser(admin, anon, "sub-plan");
  const other = await createTempUser(admin, anon, "sub-other");

  try {
    const { data: plans, error: plansErr } = await user.client.from("plans").select("id,code,price_cents,monthly_scan_limit");
    assert.ifError(plansErr);
    const free = plans.find((p) => p.code === "free");
    const personal = plans.find((p) => p.code === "personal");
    assert.ok(free, "free plan must be readable by authenticated users");
    assert.ok(personal, "personal plan must be readable by authenticated users");
    assert.equal(personal.price_cents, 5000);
    assert.equal(personal.monthly_scan_limit, 300);

    // Bootstrap subscription is Free
    const { data: initialSubs, error: subErr } = await user.client
      .from("subscriptions")
      .select("id,plan_id,status,user_id")
      .eq("user_id", user.id);
    assert.ifError(subErr);
    assert.equal(initialSubs.length, 1);
    assert.equal(initialSubs[0].plan_id, free.id);
    const { data: initialUsage, error: initialUsageErr } = await user.client.rpc("get_usage_summary", { p_organisation_id: null });
    assert.ifError(initialUsageErr);
    assert.equal(initialUsage.plan_code, "free");
    assert.equal(initialUsage.scan_limit, 5);

    // Simulate a Paystack webhook upgrade to Personal (service role)
    const nowIso = new Date().toISOString();
    const endIso = new Date(Date.now() + 30 * 86_400_000).toISOString();
    const { error: upErr } = await admin
      .from("subscriptions")
      .update({
        plan_id: personal.id,
        status: "active",
        billing_provider: "paystack",
        external_customer_id: "cus_synthetic_lookup",
        current_period_start: nowIso,
        current_period_end: endIso,
      })
      .eq("user_id", user.id);
    assert.ifError(upErr);

    const { data: upgraded, error: upgradedErr } = await user.client.rpc("get_usage_summary", { p_organisation_id: null });
    assert.ifError(upgradedErr);
    assert.equal(upgraded.plan_code, "personal");
    assert.equal(upgraded.plan_name, "Personal");
    assert.equal(upgraded.price_cents, 5000);
    assert.equal(upgraded.scan_limit, 300);

    // Subscription lookup by provider + external customer id (index added in migration 010)
    const { data: byCustomer, error: custErr } = await admin
      .from("subscriptions")
      .select("id,user_id,billing_provider,external_customer_id")
      .eq("billing_provider", "paystack")
      .eq("external_customer_id", "cus_synthetic_lookup");
    assert.ifError(custErr);
    assert.equal(byCustomer.length, 1);
    assert.equal(byCustomer[0].user_id, user.id);

    // Another user still cannot read this subscription under RLS
    const { data: leakedSub } = await other.client.from("subscriptions").select("id").eq("user_id", user.id);
    assert.equal(leakedSub.length, 0, "other user must not see this subscription");

    // Cancelled subscription falls back to Free plan
    const { error: cancelErr } = await admin.from("subscriptions").update({ status: "cancelled" }).eq("user_id", user.id);
    assert.ifError(cancelErr);
    const { data: cancelled } = await user.client.rpc("get_usage_summary", { p_organisation_id: null });
    assert.equal(cancelled.plan_code, "free", "cancelled paid subscription must fall back to free");

    // Active subscription whose period ended beyond the 3-day grace window falls back to Free
    const lapsedEnd = new Date(Date.now() - 10 * 86_400_000).toISOString();
    const { error: lapseErr } = await admin
      .from("subscriptions")
      .update({ status: "active", current_period_end: lapsedEnd })
      .eq("user_id", user.id);
    assert.ifError(lapseErr);
    const { data: lapsed } = await user.client.rpc("get_usage_summary", { p_organisation_id: null });
    assert.equal(lapsed.plan_code, "free", "lapsed paid subscription must fall back to free");
  } finally {
    await admin.auth.admin.deleteUser(user.id).catch(() => {});
    await admin.auth.admin.deleteUser(other.id).catch(() => {});
  }
});

test("staging DB: platform role permissions require active admin + aal2 MFA", { skip: skipReason }, async () => {
  const admin = createClient(url, service, { auth: AUTH_OPTS });
  const adminUser = await createTempSessionUser(admin, anon, "plat-admin");
  const target = await createTempUser(admin, anon, "plat-target");

  try {
    const { error: grantErr } = await admin
      .from("platform_admins")
      .insert({ user_id: adminUser.id, role: "super_admin", is_active: true });
    assert.ifError(grantErr);

    // aal1 session must not receive platform role or execute admin RPCs
    const { data: roleAal1, error: roleAal1Err } = await adminUser.client.rpc("get_my_platform_role");
    assert.ifError(roleAal1Err);
    assert.equal(roleAal1, null, "aal1 session must not receive platform role");
    const { error: overviewAal1Err } = await adminUser.client.rpc("admin_overview");
    assert.ok(overviewAal1Err && /forbidden/.test(overviewAal1Err.message), "aal1 session must be forbidden from admin_overview");

    // Enroll TOTP and verify challenge to obtain an aal2 session
    const { data: enroll, error: enrollErr } = await adminUser.client.auth.mfa.enroll({ factorType: "totp" });
    assert.ifError(enrollErr);
    const secret = enroll?.totp?.secret;
    assert.ok(secret, "TOTP enrollment must return a secret");
    const { data: challenge, error: challengeErr } = await adminUser.client.auth.mfa.challenge({ factorId: enroll.id });
    assert.ifError(challengeErr);
    const { data: verified, error: verifyErr } = await adminUser.client.auth.mfa.verify({
      factorId: enroll.id,
      challengeId: challenge.id,
      code: generateTotp(secret),
    });
    assert.ifError(verifyErr);
    assert.ok(verified?.access_token, "MFA verify must return an access token");
    const claims = JSON.parse(Buffer.from(verified.access_token.split(".")[1], "base64url").toString("utf8"));
    assert.equal(claims.aal, "aal2", "verified session must be aal2");

    const aal2Client = createClient(url, anon, {
      auth: AUTH_OPTS,
      global: { headers: { Authorization: `Bearer ${verified.access_token}` } },
    });

    const { data: roleAal2, error: roleAal2Err } = await aal2Client.rpc("get_my_platform_role");
    assert.ifError(roleAal2Err);
    assert.equal(roleAal2, "super_admin", "active super_admin with aal2 must receive role");
    const { data: overview, error: overviewErr } = await aal2Client.rpc("admin_overview");
    assert.ifError(overviewErr);
    assert.equal(typeof overview?.users, "number");
    assert.ok(overview.users >= 2, "admin_overview should count seeded and test users");
    const { data: stats, error: statsErr } = await aal2Client.rpc("admin_scan_stats", { p_days: 7 });
    assert.ifError(statsErr);
    assert.ok(Array.isArray(stats), "admin_scan_stats must return an array");

    // Super admin can suspend and reactivate a user; suspended user cannot use platform RPCs
    const { error: suspendErr } = await aal2Client.rpc("admin_set_account_status", {
      p_user_id: target.id,
      p_status: "suspended",
      p_reason: "synthetic staging test",
    });
    assert.ifError(suspendErr);
    const { error: blockedErr } = await target.client.rpc("start_scan", {
      p_scan_type: "url",
      p_organisation_id: null,
      p_content_preview: "https://example.test/suspended",
      p_target_domain: "example.test",
    });
    assert.ok(blockedErr && /account_suspended/.test(blockedErr.message), "suspended user must be blocked by assert_can_use_platform");
    const { error: reactivateErr } = await aal2Client.rpc("admin_set_account_status", {
      p_user_id: target.id,
      p_status: "active",
    });
    assert.ifError(reactivateErr);

    // Deactivating the platform_admins row revokes the role even for an aal2 session
    const { error: deactErr } = await admin
      .from("platform_admins")
      .update({ is_active: false })
      .eq("user_id", adminUser.id);
    assert.ifError(deactErr);
    const { data: roleInactive } = await aal2Client.rpc("get_my_platform_role");
    assert.equal(roleInactive, null, "inactive platform admin must not receive platform role");
    const { error: overviewInactiveErr } = await aal2Client.rpc("admin_overview");
    assert.ok(overviewInactiveErr && /forbidden/.test(overviewInactiveErr.message));
  } finally {
    await admin.auth.admin.deleteUser(target.id).catch(() => {});
    await admin.auth.admin.deleteUser(adminUser.id).catch(() => {});
  }
});
