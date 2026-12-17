# PhishGuard — Staging Database Handover (2026-12-18)

**Prepared by:** OpenCode (taking over database development from Antigravity)  
**Branch:** `develop`  
**Scope completed:** Free-tier Staging Supabase project creation, migrations `001`–`010`, schema/security verification, synthetic seed, and live PostgreSQL integration testing.  
**Production safety:** Production `vkagegmbvixoxawprfwq` (`eu-west-2`, `ACTIVE_HEALTHY`) was **never modified** — no DDL, no data writes, no auth-setting changes. No paid services or upgrades were introduced (R0 respected). No secrets are recorded in this file or any tracked file.

---

## 1. Staging Environment

| Item | Value |
|---|---|
| Project name | `phishguard-staging` |
| Project ref | `ghmjcrqqwhltplqgmjsa` |
| Dashboard URL | `https://supabase.com/dashboard/project/ghmjcrqqwhltplqgmjsa` |
| API URL | `https://ghmjcrqqwhltplqgmjsa.supabase.co` |
| Organisation | `MenuTap` (`oqcnxfqfijdhmiropbnj`), `tier_free` |
| Region | `eu-west-2` (London — same as Production; `af-south-1` is not offered in this org's available regions) |
| Plan | Free (R0) |
| Postgres | `17.12` |
| Status | `ACTIVE_HEALTHY` |
| Free slot | MenuQR (`azkrnnkffiotncpygvna`) deletion confirmed via Management API; staging now occupies slot 2 of 2 alongside Production |

**Local credentials:** all Staging values (URL, anon key, `service_role` key, DB password, Management API token) live only in the gitignored `.env.staging` file. Do not commit it or paste values into chat. The file is ignored by `.gitignore` rule `.env.*`. Tests and seed scripts refuse to run if the target URL contains the Production ref `vkagegmbvixoxawprfwq`.

**Staging Auth settings applied:**
- `password_min_length = 8`
- `mailer_autoconfirm = false` (email confirmation on)
- TOTP MFA available and verified end-to-end during integration tests
- `password_hibp_enabled` could not be enabled: Management API returned HTTP `402 entitlement_required` (Pro-plan feature). Deferred under R0; Production auth was not touched.

---

## 2. Migration Results (Staging only)

Applied in filename order to the fresh Staging database via the Supabase Management API SQL endpoint. All returned HTTP 201 with no SQL errors.

| Order | Migration | Result |
|---|---|---|
| 1 | `20261202213450_001_core_tables.sql` | Applied — 20 tables, indexes, constraints, updated_at triggers |
| 2 | `20261202213518_002_helpers_triggers_seed.sql` | Applied — helpers, auth triggers, audit/membership guards, plans/settings/flags seed |
| 3 | `20261202213611_003_rpc_functions.sql` | Applied — RPCs (org lifecycle, scan quota, admin, retention) |
| 4 | `20261202213629_004_rls_and_grants.sql` | Applied — RLS enablement, table/column grants, function privileges, policies |
| 5 | `20261202213633_005_retention_cron.sql` | Applied — `pg_cron` extension + `phishguard-retention` job (`15 0 * * *`) |
| 6 | `20261202213925_006_user_deletion_cleanup.sql` | Applied — personal-scan cleanup trigger on profile delete |
| 7 | `20261202214023_007_policy_split_and_indexes.sql` | Applied — write policies split by command + extra indexes |
| 8 | `20261205071612_008_contact_messages.sql` | Applied — `contact_messages` table/RLS/policies + updated purge function |
| 9 | `20261218001000_009_reconcile_personal_plan.sql` | Applied — `pro` → `personal` (`Personal`, R50, 300 scans) |
| 10 | `20261218002000_010_security_and_rls_hardening.sql` | Applied — privilege revoke, Paystack customer index, 10-table policy consolidation |

**Pre-010 verification:** Confirmed `private.profile_delete_cleanup()` was executable by `anon` and `authenticated`; 10 tables had duplicate permissive `SELECT` policies for `authenticated`; `plans` contained `pro` before `009`.

**010 review outcome:** Every dropped policy was compared against `004_rls_and_grants.sql`. Consolidated policies preserve the exact original predicates with `OR`; `plans`/`system_incidents` retain separate `anon` and `authenticated` policies. No access was widened or weakened.

**Production note:** `009` and `010` remain unapplied to Production by design. Production already has the manual `personal` plan update; schedule Production migration through the approved release process.

---

## 3. Verification Results (Staging)

### 3.1 `supabase/verify_schema.sql`
**PASSED** — no assertion exception (verified after `010`, and again after seeds/tests).

### 3.2 Catalog & Security Checks
- **Tables/RLS:** 20/20 tables exist with `relrowsecurity = true` (`19` `public` + `private.invitation_tokens`).
- **Structure:** `65` indexes, `25` non-internal triggers (including `auth.users` bootstrap/update triggers), `41` functions, `109` constraints, `38` policies.
- **Plans:** `free` (0 cents, 5 scans), `personal` (5000 cents, 300 scans, `Personal`), `team` (inactive, non-public); `pro` absent.
- **Settings/flags:** `9` platform settings, `8` feature flags (`billing_enabled=false`, `team_plans=false`, `organisations=true`); `cron.job` contains `phishguard-retention`.
- **Index added by 010:** `subscriptions_provider_customer_idx` on `public.subscriptions (billing_provider, external_customer_id) WHERE external_customer_id IS NOT NULL`.
- **Policy consolidation:** zero `public` tables have more than one permissive `SELECT` policy for `authenticated`.
- **Function privileges:** `complete_scan`, `fail_scan`, `store_scan_content`, `private.purge_expired_data()`, `private.profile_delete_cleanup()` are non-executable by `anon`/`authenticated`. Only `is_platform_admin`, `org_role`, `is_org_member`, `is_org_admin`, `shares_org_with` in `private` are executable by `authenticated`.
- **Schema access:** `anon` has no `USAGE` on `private`; `authenticated` has `USAGE` but no `CREATE`.
- **SECURITY DEFINER hygiene:** all `SECURITY DEFINER` functions in `public`/`private` set `search_path = ''`.
- **Table grants:** `anon` can only `SELECT` `plans`, `maintenance_status`, `feature_flags`, `system_incidents`; `platform_admins`, `scan_contents`, `billing_events`, `private.invitation_tokens` have no client access.

---

## 4. Synthetic Staging Data

Populated using the existing scripts without copying any Production data:

- `npm run seed:staging` → Auth users `alice.staging@example.test` / `bob.staging@example.test`, profile bootstrap, `Karoo Primary School (Staging)` organisation (Alice = owner), Free subscriptions, and 3 completed scans + reports (personal phishing URL, personal safe SMS, organisation safe URL) through real RPC calls.
- `supabase/seed.staging.sql` → 1 active system notification, 2 synthetic contact messages (`new`, `read`).
- Post-test state confirmed clean: `2` Auth users/profiles, `1` organisation, `3` scans/reports, `3` subscriptions, `2` usage periods, `1` notification, `2` contact messages, `0` platform admins. Test-created users/orgs were removed by test cleanup; audit logs retain the append-only test trail by design.

---

## 5. Test Results

| Command | Result | Notes |
|---|---|---|
| `npm test` | **29/29 passing, 0 skipped** | Offline engine + mocked API tests |
| `npm run test:db` | **5/5 passing, 0 skipped** | Live Staging DB integration suite (`tests/db.integration.test.js`), ~28s |

**`npm run test:db` coverage (all executed against Staging ref `ghmjcrqqwhltplqgmjsa`):**
1. Plans reconciliation (`free` + `personal`, no `pro`), profile bootstrap, non-admin role `null`, `complete_scan` blocked for `authenticated`, 8 parallel `start_scan` calls vs 5-scan quota (exactly 5 succeed, 3 `quota_exceeded`), `complete_scan`, `fail_scan` refund, cross-user scan/report isolation, `deleteUser` personal-scan cleanup.
2. User isolation: own profile update; cross-user read/update blocked on profiles; subscriptions, usage periods, scans (read/delete), scan reports, audit logs hidden; `fail_scan` and `store_scan_content` blocked for `authenticated`.
3. Organisation isolation & lifecycle: cross-tenant reads blocked across organisations/memberships/subscriptions/usage/scans/reports; non-member `start_scan`/`get_usage_summary` rejected; org scan create/complete increments org quota; org `fail_scan` refunds; non-member org update blocked; sole active owner deletion blocked by `membership_guard`.
4. Subscription lookup: `personal` plan readable; bootstrap Free subscription; service-role upgrade to Personal reflected as `R50`/`300` by `get_usage_summary`; lookup via `(billing_provider, external_customer_id)` works; cross-user read blocked; cancelled and lapsed-beyond-grace subscriptions fall back to Free.
5. Platform role permissions: active `super_admin` at `aal1` receives `null` and `admin_overview` is forbidden; TOTP enroll/challenge/verify produces an `aal2` JWT; `get_my_platform_role` returns `super_admin` at `aal2`; `admin_overview` and `admin_scan_stats` work; suspend blocks user `start_scan` with `account_suspended` and reactivation restores access; deactivating `platform_admins.is_active` revokes role even at `aal2`.

---

## 6. Remaining Blockers & Notes

1. **HaveIBeenPwned leaked-password protection** — Pro-only (HTTP 402). Not enabled on Free Staging; Production untouched. Revisit only if the organisation upgrades (requires approval) or accept as documented R0 risk.
2. **Production migration apply (`009`–`010`)** — intentionally not done; requires approved Staging-verified PR/merge per `AGENTS.md`.
3. **GitHub remote + CI (`PG-001`)** — still needs remote URL and ESLint/Prettier + `.github/workflows/ci.yml`.
4. **Turnstile keys + rate-limit store (`PG-102`)** — still needed from user.
5. **Paystack Test Mode keys (`PG-301`)** — still needed from user (never in chat/Git).
6. **Follow-up DB items for later phases:** `effective_plan()` `past_due` grace gap (`PG-301`), `scans_delete_own` org-scan rule (`PG-501`), hardcoded contact-message retention in `private.purge_expired_data()`.

---

## 7. Useful Commands

```bash
# Offline suite (29 tests)
npm test

# Live staging DB integration suite (5 tests; reads .env.staging; refuses production ref)
npm run test:db

# Re-seed synthetic staging data (idempotent; reads .env.staging)
npm run seed:staging
```

`verify_schema.sql` can be run in the Staging SQL Editor or via the Management API `POST /v1/projects/ghmjcrqqwhltplqgmjsa/database/query` endpoint with the token from `.env.staging`.
