# PhishGuard — Development Status & Handover Log

**Last Updated:** 2026-12-18  
**Current Branch:** `develop`  
**Current Phase:** **Phase 0 — Repo, DB Engineering & Security Baseline** *(Database audit & Staging prep scripts complete; awaiting R0 Staging Postgres target to run migrations `009`–`010` and `npm run test:db`)*  
**Production Safety Status:** **Production (`vkagegmbvixoxawprfwq`) untouched**; zero application runtime code modified; zero secrets exposed.

---

## 1. Locked Stakeholder Decisions (B1–B5)

1. **B1 — Payment Provider:** **Paystack (ZAR)** selected over PayFast. **Sandbox / Test Mode integration only** until explicit Go-Live approval. (`subscriptions.billing_provider` and `billing_events.provider` in `001_core_tables.sql` already permit `'paystack'`).
2. **B2 — Database & Environments (R0 Budget):** Keep production Supabase (`vkagegmbvixoxawprfwq`, `eu-west-2`) strictly protected. Budget is **R0**; all migrations and integration tests must run on a free-tier Staging Supabase project or local Postgres/Supabase CLI.
3. **B3 — Threat Intelligence Licensing:** Prioritize free commercial-permissive resources for `v2.1`:
   - **Approved to integrate/evaluate:** **RDAP**, **DNS (`MX`/`NS`/`TXT` SPF & DMARC)**, **Email Header Auth (`SPF`/`DKIM`/`DMARC`)**, and **PhishTank** (commercial use permitted free of charge; new `app_key` registration disabled so evaluate public feed dump caching).
   - **Strictly Excluded:** **Google Safe Browsing** (non-commercial restriction), **OpenPhish Community Feed** (explicitly prohibits commercial product/customer-protection use), and **URLhaus Community API** (requires paid commercial/Spamhaus API license for commercial security products).
4. **B4 — Legal Details:** Deferred. Keep existing draft notices and placeholders in `src/marketing/LegalPages.jsx`; do not invent company registration or Information Officer details.
5. **B5 — Release Phasing:** Approved two-release roadmap:
   - **v2.1 (Weeks 1–7):** Hardened detection engine, auth/security fixes, Paystack ZAR sandbox→live billing, automated tests, commercial individual launch.
   - **v2.2 (Weeks 8–10):** Multi-tenant Organisations, Team Dashboard, and 2FA-gated Platform Admin console.

---

## 2. Comprehensive Database Audit Findings (Verified Read-Only Against Production)

### 2.1 Migrations `001`–`008` vs. Live Production Schema (`vkagegmbvixoxawprfwq`, Postgres `17.12`)
Read-only queries against `pg_class`, `pg_indexes`, `pg_policies`, `pg_trigger`, `pg_proc`, `pg_constraint`, `pg_extension`, `cron.job`, and `information_schema` confirmed:
- **Tables & RLS:** All **20 tables** (`19` in `public`, `1` in `private.invitation_tokens`) match `001`–`008` 1:1 and have `RLS` enabled (`relrowsecurity = true`).
- **Constraints, Foreign Keys, Triggers, Indexes, Cron:** All `CHECK`/`UNIQUE`/`FK` constraints, all **25 triggers** (including `auth.users` triggers `on_auth_user_created` and `on_auth_user_updated`), all **63 indexes**, `pg_cron` job `phishguard-retention` (`15 0 * * *`), and extensions (`pg_cron`, `pgcrypto` in `extensions`, `uuid-ossp`, `supabase_vault`, `pg_stat_statements`) match `001`–`008` 1:1.
- **Live Data Snapshot (Non-PII):** `plans` (`3` rows: `free`, `personal`, `team`), `subscriptions` (`2` rows on `free`, `0` on `personal`/`team`), `feature_flags` (`8` rows; `billing_enabled=false`, `team_plans=false`, `organisations=true`), `platform_settings` (`9` rows; `admin_require_mfa=true`, `billing_grace_days=3`), `platform_admins` (`0` rows).

### 2.2 Origin & Implications of the `pro` vs `personal` Plan Discrepancy
- **Origin:** `20261202213518_002_helpers_triggers_seed.sql` inserted row `39b9c10a-7526-4317-adde-3c64fc3e9423` with `code = 'pro', name = 'Pro'` at `2026-12-02 21:35:18.040686+00`. On **`2026-12-05 19:51:42.442985+00`** (~12.5 hours after `008_contact_messages`), that row's `code` and `name` were updated manually in the live database to `'personal'` / `'Personal'` without a migration file.
- **Implications:**
  - `src/pages/auth/SignupPage.jsx` (`params.get("plan") === "personal"`) and `src/marketing/sections.jsx` (`/signup?plan=personal`) depend on `code = 'personal'`.
  - Any fresh Staging/local DB created from `001`–`008` would have `code = 'pro'` and break Personal plan lookups / Paystack checkout (`PG-301`) unless reconciled.
- **Resolution Prepared (Unapplied):** [`supabase/migrations/20261218001000_009_reconcile_personal_plan.sql`](./supabase/migrations/20261218001000_009_reconcile_personal_plan.sql) idempotently updates `'pro'` → `'personal'` on fresh DBs and safely no-ops on Production. **Status: Prepared, NOT applied to production, NOT yet tested on Staging.**

### 2.3 Additional Security, Privilege & Logic Issues Identified
1. **`006` Function Privilege Leak (`pg_proc` verified):** `private.profile_delete_cleanup()` (created in `006`, after `004` ran `alter default privileges`) currently has `anon_exec = true` and `auth_exec = true` on live DB. Trigger functions are not RPC-callable via PostgREST, but `EXECUTE` should be revoked from `public, anon, authenticated` (included in migration `010`).
2. **Duplicate Permissive RLS Policies (`get_advisors` verified):** **10 tables** (`audit_logs`, `organisation_invitations`, `organisation_memberships`, `organisations`, `plans`, `profiles`, `subscriptions`, `system_incidents`, `system_notifications`, `usage_periods`) have 2–3 permissive `SELECT` policies for `authenticated`. Consolidated into single policies in migration `010` *(Untested until Staging)*.
3. **Paystack Index Gap (`PG-301`):** `subscriptions` indexes `(billing_provider, external_subscription_id)` but lacks an index on `(billing_provider, external_customer_id)` for customer/webhook lookups (included in migration `010`).
4. **Auth Leaked Password Protection OFF (`get_advisors` verified):** HaveIBeenPwned leaked password protection is disabled in Supabase Auth Dashboard (`vkagegmbvixoxawprfwq`). Must be enabled in Staging and Production Auth settings.
5. **`private.effective_plan()` Grace-Period Bug for `PG-301`:** `002_helpers_triggers_seed.sql` only grants the 3-day `billing_grace_days` window when `v_sub.status in ('active','trialing')`. If Paystack webhook handling sets a subscription to `'past_due'` on a failed renewal, `effective_plan()` will immediately downgrade the user to `free`. **Action:** Account for this in `PG-301` webhook state mapping or add a future migration.
6. **`scans_delete_own` Org Scan Policy for `PG-501`:** `004_rls_and_grants.sql` allows `user_id = auth.uid()` to delete any scan they submitted, even if `organisation_id IS NOT NULL`. Confirm/restrict to `organisation_id is null` during `PG-501` before v2.2 org launch.
7. **`contact_messages` Retention Setting:** `008_contact_messages.sql` hardcodes `'365 days'` inside `private.purge_expired_data()` instead of reading `platform_settings`. Low priority, track for cleanup.
8. **4 Tables with RLS Enabled & Zero Policies (Intentional):** `private.invitation_tokens`, `public.billing_events`, `public.platform_admins`, `public.scan_contents` intentionally have RLS enabled with zero policies (deny-all to `anon`/`authenticated`; `service_role` / `SECURITY DEFINER` only).

---

## 3. Completed Work (Do Not Repeat)

- **Phase 0 Repo & Handover (`PG-001` partial):** Git initialized (`main` + `develop`), `.gitignore` verified excluding `.env.local`, `AGENTS.md`, `DEVELOPMENT_STATUS.md`, `TASKS.md`, and `docs/DATABASE.md` authored.
- **Migrations Exported & Drafted (`PG-002` partial):**
  - `001`–`008` exported verbatim from live Postgres into `supabase/migrations/`.
  - `20261218001000_009_reconcile_personal_plan.sql` authored *(unapplied, untested)*.
  - `20261218002000_010_security_and_rls_hardening.sql` authored *(unapplied, untested)*.
- **Staging Initialization & Verification Tooling Prepared (Zero Runtime App Changes):**
  - [`supabase/verify_schema.sql`](./supabase/verify_schema.sql): Read-only SQL assertion script verifying all 20 RLS tables, `personal` plan reconciliation, privileges, policy consolidation, and `pg_cron`.
  - [`supabase/seed.staging.sql`](./supabase/seed.staging.sql) & [`scripts/seed-staging.mjs`](./scripts/seed-staging.mjs): 100% synthetic staging seed scripts (hard-blocks `vkagegmbvixoxawprfwq`).
  - [`tests/db.integration.test.js`](./tests/db.integration.test.js) (`npm run test:db`): Real Postgres integration tests (plans, RLS isolation, 8-way concurrent `start_scan` quota atomicity, `complete_scan`/`fail_scan` auth boundaries & refund, `get_my_platform_role`, `deleteUser` cascade). **Currently skips cleanly until Staging env vars are provided; NOT yet executed against live Staging Postgres.**
- **Baseline Checks Verified:** `npm test` passes **29/29** (engine + mocked API tests); `npm run build` succeeds (with `AdminTestingPage` 1,053.49 kB chunk warning).

---

## 4. Current Blockers & What the User Must Provide (R0 Budget)

### Why We Did Not Create a Cloud Staging Project Automatically
Read-only inspection via Supabase MCP confirmed:
- Organization `oqcnxfqfijdhmiropbnj` (`MenuTap`) is on **`tier_free`** (R0).
- `tier_free` allows **maximum 2 active projects** and does not support Supabase Branching.
- Both free slots are currently occupied:
  1. `vkagegmbvixoxawprfwq` (`phishguard`, `eu-west-2`) — **Production (DO NOT TOUCH)**
  2. `azkrnnkffiotncpygvna` (`eu-west-1`) — **Separate MenuQR project (`restaurants`, `menu_categories`, `menu_items`) — DO NOT TOUCH**
- Creating a 3rd project under `MenuTap` would violate the **R0 budget** or fail the free-tier limit.

### Exact R0 Options & Credentials Needed From You
Choose **one** of these R0 staging paths:
1. **Option A — Free Cloud Staging (Recommended, R0):**
   - Create a second free Supabase organization (or, if `azkrnnkffiotncpygvna` MenuQR is disposable, pause/delete it in Supabase Dashboard to free slot 2).
   - Create project `phishguard-staging` in `eu-west-2` (Free tier).
   - Put the Staging values in a gitignored `.env.staging` file (and Vercel Preview env vars, never in chat):
     - `STAGING_SUPABASE_URL`
     - `STAGING_SUPABASE_ANON_KEY`
     - `STAGING_SUPABASE_SERVICE_ROLE_KEY`
   - Optionally connect the Staging project to Supabase MCP if you want AI agents to run migrations `001`–`010` directly on Staging.
2. **Option B — Free Local Docker + Supabase CLI (R0):**
   - Install Docker Desktop locally so OpenCode/Antigravity can run `npx supabase init` + `npx supabase start` for zero-cost local Postgres testing.

**Also needed for upcoming phases (placed directly in `.env.staging`/`.env.local`/Vercel Preview, never in chat):**
- **GitHub remote URL** (`PG-001` CI/CD).
- **Cloudflare Turnstile** free test widget keys (`PG-102`).
- **Paystack Test Mode** keys (`sk_test_...`, `pk_test_...`, test R50/month plan code) (`PG-301`).

---

## 5. Next Recommended Actions (For OpenCode / Antigravity)

1. **Once user provides Staging target / `.env.staging`:**
   - Apply migrations `001`–`010` to **Staging** (never Production).
   - Run `supabase/verify_schema.sql` on Staging.
   - Run `npm run seed:staging` and `npm run test:db` (`tests/db.integration.test.js`) and confirm **100% pass** before marking `PG-002` / `PG-003` done.
   - Enable HaveIBeenPwned leaked password protection in Staging & Production Supabase Auth settings.
2. **Complete `PG-001` & `PG-004`:** Add ESLint/Prettier + `.github/workflows/ci.yml` + structured logger + DB readiness probe in `/api/health`.
3. **Proceed to Phase 1 (`PG-101`–`PG-104`)** once Phase 0 exit checks are verified green on Staging.
