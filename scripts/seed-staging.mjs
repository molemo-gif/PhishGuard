/**
 * Populates a STAGING or LOCAL Supabase instance with 100% synthetic test data.
 * Uses the real Supabase Auth Admin API + RPC pipeline so triggers, RLS, and usage counters
 * behave identically to production—without touching real customer data or production.
 *
 * Usage:
 *   STAGING_SUPABASE_URL=... STAGING_SUPABASE_ANON_KEY=... STAGING_SUPABASE_SERVICE_ROLE_KEY=... npm run seed:staging
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";
import { analyse, buildPreview, targetDomain, toCompleteScanArgs } from "../api/_lib/scanService.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
for (const f of [".env.staging", ".env.local"]) {
  const p = path.join(root, f);
  if (fs.existsSync(p)) process.loadEnvFile(p);
}

const PROD_REF = "vkagegmbvixoxawprfwq";
const url = process.env.STAGING_SUPABASE_URL || process.env.SUPABASE_URL || "";
const anon = process.env.STAGING_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || "";
const service = process.env.STAGING_SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || "";

if (!url || !anon || !service) {
  console.error("Missing STAGING_SUPABASE_URL / STAGING_SUPABASE_ANON_KEY / STAGING_SUPABASE_SERVICE_ROLE_KEY.");
  process.exit(1);
}
if (url.includes(PROD_REF)) {
  console.error(`REFUSING TO RUN: target URL (${url}) matches production project ${PROD_REF}.`);
  process.exit(1);
}

const AUTH_OPTS = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false };
const admin = createClient(url, service, { auth: AUTH_OPTS });

async function ensureSyntheticUser(email, fullName) {
  const password = `PgStg!${crypto.randomBytes(12).toString("hex")}`;
  const { data: listed } = await admin.auth.admin.listUsers({ perPage: 200 });
  const existing = listed?.users?.find((u) => u.email?.toLowerCase() === email.toLowerCase());
  if (existing) {
    await admin.auth.admin.updateUserById(existing.id, { password, email_confirm: true });
    return { id: existing.id, email, password };
  }
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  });
  if (error) throw error;
  return { id: data.user.id, email, password };
}

async function signInAs(email, password) {
  const client = createClient(url, anon, { auth: AUTH_OPTS });
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return createClient(url, anon, {
    auth: AUTH_OPTS,
    global: { headers: { Authorization: `Bearer ${data.session.access_token}` } },
  });
}

async function runSyntheticScan(userClient, req) {
  const result = analyse(req);
  if (!result?.ok) throw new Error(`Synthetic sample failed analysis: ${result?.error}`);
  const { data: scan, error: startErr } = await userClient.rpc("start_scan", {
    p_scan_type: req.dbType,
    p_organisation_id: req.organisationId,
    p_content_sha256: null,
    p_content_length: JSON.stringify(req.payload).length,
    p_content_preview: buildPreview(req),
    p_target_domain: targetDomain(result),
  });
  if (startErr) throw startErr;
  const { error: doneErr } = await admin.rpc("complete_scan", toCompleteScanArgs(scan.id, result));
  if (doneErr) throw doneErr;
  return scan.id;
}

const alice = await ensureSyntheticUser("alice.staging@example.test", "Alice Synthetic");
const bob = await ensureSyntheticUser("bob.staging@example.test", "Bob Synthetic");
const aliceClient = await signInAs(alice.email, alice.password);
const bobClient = await signInAs(bob.email, bob.password);

// Create one synthetic organisation for Alice if none exists
const { data: orgs } = await aliceClient.from("organisations").select("id,name");
let orgId = orgs?.[0]?.id;
if (!orgId) {
  const { data: org, error: orgErr } = await aliceClient.rpc("create_organisation", {
    p_name: "Karoo Primary School (Staging)",
    p_org_type: "school",
    p_contact_email: "office@karoo-staging.example",
  });
  if (orgErr) throw orgErr;
  orgId = org.id;
}

// Seed 2 synthetic personal scans for Alice if she has none yet
const { count: existingScans } = await aliceClient
  .from("scans")
  .select("id", { count: "exact", head: true })
  .eq("user_id", alice.id);

if (!existingScans) {
  await runSyntheticScan(aliceClient, {
    type: "link",
    dbType: "url",
    organisationId: null,
    payload: { url: "https://paypa1-security.com.verify-billing.xyz/login" },
  });
  await runSyntheticScan(aliceClient, {
    type: "message",
    dbType: "sms",
    organisationId: null,
    payload: { message: "Reminder: parent-teacher meeting is Thursday at 17:00." },
  });
  await runSyntheticScan(aliceClient, {
    type: "link",
    dbType: "url",
    organisationId: orgId,
    payload: { url: "https://www.sars.gov.za/" },
  });
}

// Verify Bob is distinct and active
await bobClient.rpc("get_usage_summary", { p_organisation_id: null });
console.log("Synthetic staging seed completed:", { alice: alice.email, bob: bob.email, orgId });
