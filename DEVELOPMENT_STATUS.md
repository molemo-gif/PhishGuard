# PhishGuard — Development Status & Handover Log

**Last Updated:** 2026-12-19  
**Current Branch:** `develop`  
**Current Phase:** **Phase 0 — Staging Database Operational & Observability Ready** *(Staging `phishguard-staging` provisioned on Free plan; migrations `001`–`010` applied, verified, seeded and integration-tested; `PG-003` and `PG-004` complete. Remaining Phase 0: `PG-001` ESLint/Prettier + CI workflow / `main` protection, and `PG-002` items blocked by the Free plan or by Production change approval.)*  
**Production Safety Status:** **Production (`vkagegmbvixoxawprfwq`, `eu-west-2`) untouched** — no DDL, data, auth-setting, config, or secret changes were made to Production. PG-004 modified API runtime code (`api/`) only for logging/health readiness; zero secrets committed or printed.

> **Documentation map:** New sessions start with [`AI_START_HERE.md`](./AI_START_HERE.md) → [`AI_PROJECT_STATE.md`](./AI_PROJECT_STATE.md) → [`AGENTS.md`](./AGENTS.md). This file remains the detailed Phase 0 / Staging database narrative and B1–B5 decision record; see [`docs/DATABASE.md`](./docs/DATABASE.md) for DB reference/evidence and [`AI_CHANGELOG.md`](./AI_CHANGELOG.md) for chronological milestones.

---

## 1. Locked Stakeholder Decisions (B1–B5)

1. **B1 — Payment Provider:** **Paystack (ZAR)** selected over PayFast. **Sandbox / Test Mode integration only** until explicit Go-Live approval. (`subscriptions.billing_provider` and `billing_events.provider` in `001_core_tables.sql` already permit `'paystack'`).
2. **B2 — Database & Environments (R0 Budget):** Keep production Supabase (`vkagegmbvixoxawprfwq`, `eu-west-2`) strictly protected. Budget is **R0**; all migrations and integration tests run on the free-tier Staging Supabase project (`ghmjcrqqwhltplqgmjsa`, `eu-west-2`) or local Postgres/Supabase CLI.
3. **B3 — Threat Intelligence Licensing:** Prioritize free commercial-permissive resources for `v2.1`:
   - **Approved to integrate/evaluate:** **RDAP**, **DNS (`MX`/`NS`/`TXT` SPF & DMARC)**, **Email Header Auth (`SPF`/`DKIM`/`DMARC`)**, and **PhishTank** (commercial use permitted free of charge; new `app_key` registration disabled so evaluate public feed dump caching).
   - **Strictly Excluded:** **Google Safe Browsing** (non-commercial restriction), **OpenPhish Community Feed** (explicitly prohibits commercial product/customer-protection use), and **URLhaus Community API** (requires paid commercial/Spamhaus API license for commercial security products).
4. **B4 — Legal Details:** Deferred. Keep existing draft notices and placeholders in `src/marketing/LegalPages.jsx`; do not invent company registration or Information Officer details.
5. **B5 — Release Phasing:** Approved two-release roadmap:
   - **v2.1 (Weeks 1–7):** Hardened detection engine, auth/security fixes, Paystack ZAR sandbox→live billing, automated tests, commercial individual launch.
   - **v2.2 (Weeks 8–10):** Multi-tenant Organisations, Team Dashboard, and 2FA-gated Platform Admin console.

---

## 2. Staging Environment Established (2026-12-17/18)

- **Project slot check:** Supabase Management API confirmed the unused MenuQR project (`azkrnnkffiotncpygvna`) was deleted; only Production `phishguard` remained, freeing the second free-tier slot in org `oqcnxfqfijdhmiropbnj` (`MenuTap`, `tier_free`, R0).
- **Staging project:** `phishguard-staging` — ref **`ghmjcrqqwhltplqgmjsa`**, region **`eu-west-2`** (same as Production; nearest available region, `af-south-1` not offered), plan **Free (R0)**, PostgreSQL `17.12`, status `ACTIVE_HEALTHY`.
- **Production preserved:** Production `vkagegmbvixoxawprfwq` was only read via project listing (`ACTIVE_HEALTHY`); no Production SQL, schema, data, or auth settings were modified.
- **Credentials (never committed/printed):** Staging URL, anon key, service-role key, DB password, and Management API token are stored only in the gitignored `.env.staging` file (verified ignored by `.gitignore` rule `.env.*`). `tests/db.integration.test.js` and `scripts/seed-staging.mjs` consume `STAGING_SUPABASE_*` and hard-block the Production ref.
- **Staging Auth configuration:** TOTP MFA enrollment/verification confirmed working; `mailer_autoconfirm = false` (email confirmation on); `password_min_length = 8`. HaveIBeenPwned leaked-password protection returned HTTP `402 entitlement_required` (Pro-only feature) and was left off to respect R0.

---

## 3. Database Audit Findings & Current Status

### 3.1 Migrations `001`–`008` Baseline (Verified on Staging)
- Applied sequentially to fresh Staging with zero errors. All **20 tables** (`19` `public`, `1` `private.invitation_tokens`) created with RLS enabled; constraints, FKs, indexes, triggers, functions, `pg_cron` job `phishguard-retention` (`15 0 * * *`), plans/settings/flags seed rows, and `auth.users` bootstrap/update triggers all present.

### 3.2 `pro` vs `personal` Plan Discrepancy — Resolved on Staging
- **Origin:** `002_helpers_triggers_seed.sql` seeded the R50 plan as `code = 'pro'`; Production's row was manually updated to `code = 'personal', name = 'Personal'` on `2026-12-05T19:51:42Z`; frontend signup/marketing depend on `personal`.
- **Resolution:** [`supabase/migrations/20261218001000_009_reconcile_personal_plan.sql`](./supabase/migrations/20261218001000_009_reconcile_personal_plan.sql) applied to Staging. Verified Staging `plans` now has `free` (R0/5), `personal` (R5000c/300), inactive non-public `team`; legacy `pro` absent. **Not applied to Production** (Production already has `personal`; production migration requires approved release per `AGENTS.md`).

### 3.3 Security & RLS Hardening (`010`) — Applied & Verified on Staging
[`supabase/migrations/20261218002000_010_security_and_rls_hardening.sql`](./supabase/migrations/20261218002000_010_security_and_rls_hardening.sql) was inspected statement-by-statement and applied to Staging:
1. **`private.profile_delete_cleanup()` privilege leak fixed:** Before `010`, `anon_exec = true` and `auth_exec = true`; after `010`, both `false`, `service_role` granted, trigger still fires correctly (verified by `deleteUser` cascade test and sole-owner guard test).
2. **Paystack customer lookup index added:** `subscriptions_provider_customer_idx` on `(billing_provider, external_customer_id) where external_customer_id is not null` exists and was exercised by the subscription lookup test.
3. **Duplicate permissive RLS policies consolidated:** Before `010`, the 10 flagged tables had 2–3 permissive `SELECT` policies for `authenticated`. After `010`, every `public` table has at most one permissive `SELECT` policy for `authenticated`; `plans` and `system_incidents` have separate `anon` + `authenticated` policies preserving prior visibility; all `OR`-combined predicates match the original policy semantics exactly.
4. **Privilege boundary verified after `010`:** `anon` can only read `plans`, `maintenance_status`, `feature_flags`, `system_incidents`; `complete_scan`, `fail_scan`, `store_scan_content`, `private.purge_expired_data()`, `private.profile_delete_cleanup()` are non-executable by `anon`/`authenticated`; only the intended RLS helper functions in `private` are executable by `authenticated`; `anon` has no `USAGE` on schema `private`; all `SECURITY DEFINER` functions set `search_path = ''`.

### 3.4 Open Follow-ups (Not Blocking Staging)
1. **HaveIBeenPwned leaked-password protection:** requires Supabase Pro (HTTP 402 on Free). Deferred under R0; Production was not modified.
2. **`private.effective_plan()` grace-period gap for `PG-301`:** `past_due` currently falls back to `free` immediately instead of using `billing_grace_days`; handle in Paystack webhook state mapping or a later migration.
3. **`scans_delete_own` org-scan policy for `PG-501`:** submitting user can delete their own scan even when `organisation_id IS NOT NULL`; review/restrict before v2.2 org launch.
4. **`contact_messages` retention:** `008` hardcodes `'365 days'` inside `private.purge_expired_data()` instead of reading `platform_settings`.
5. **4 deny-all RLS tables (intentional):** `private.invitation_tokens`, `public.billing_events`, `public.platform_admins`, `public.scan_contents` have RLS enabled with zero policies (`service_role` / `SECURITY DEFINER` only).

---

## 4. Completed Work (Do Not Repeat)

- **Phase 0 Repo & Handover (`PG-001` partial):** Git initialized (`main` + `develop`), `.gitignore` verified excluding `.env.local` and `.env.staging`, handover docs maintained.
- **Staging Provisioning & Migrations (`PG-002` partial/completed on Staging):**
  - Created free-tier `phishguard-staging` (`ghmjcrqqwhltplqgmjsa`, `eu-west-2`) with Management API; fetched keys into gitignored `.env.staging`.
  - Applied migrations `001`–`008`, then `009`, then `010` to Staging with zero errors.
  - Ran [`supabase/verify_schema.sql`](./supabase/verify_schema.sql): **PASSED** (20 RLS tables, `personal` plan reconciled, privileges/policies clean, cron job present).
  - Deeper catalog checks: `65` indexes, `25` non-internal triggers, `41` functions, `109` constraints, `38` policies; all `SECURITY DEFINER` functions have `search_path = ''`; Staging Auth `password_min_length = 8`, `mailer_autoconfirm = false`, TOTP MFA working.
- **Synthetic Staging Seed (`PG-003`):**
  - Ran `npm run seed:staging` (Auth users `alice.staging@example.test`, `bob.staging@example.test`; Karoo Primary School (Staging) org; 3 completed scans/reports via real RPC pipeline) and `supabase/seed.staging.sql` (1 system notification, 2 contact messages).
  - Dataset is 100% synthetic (`.test` / `.example` domains only); zero Production data copied.
- **Live DB Integration Tests (`PG-003` COMPLETE):**
  - Expanded [`tests/db.integration.test.js`](./tests/db.integration.test.js) and ran `npm run test:db` against live Staging: **5/5 tests passing, 0 skipped** (`tests 5`, `pass 5`, `fail 0`, `skipped 0`).
  - Coverage: plans reconciliation; profile bootstrap; user isolation (profiles, subscriptions, usage, scans, reports, audit logs); organisation isolation & cross-tenant RPC/RLS blocks; scan creation/completion; concurrent scan quota (8 parallel vs 5 limit); failed-scan refunds; subscription lookup/upgrade/index/fallback; user deletion cleanup; last-owner guard; platform role permissions with `aal1` vs `aal2` TOTP and inactive-admin revocation.
  - Offline suite `npm test`: **29/29 passing** (0 skipped) at the PG-003 milestone.
- **Observability & Health Readiness (`PG-004` COMPLETE, 2026-12-19, commit `550f0d5`):**
  - Added `api/_lib/logger.js` (PII-free one-line JSON request logging, `X-Request-Id`, duration/status, scrubber, `captureError()` error-tracking hook + optional `logger.setErrorTracker()`), wrapped all default API handlers, and replaced raw API `console.error` calls.
  - Rebuilt `GET /api/health` (`api/health.js`) as a real readiness probe (`plans` table read, 2,500 ms abortable timeout; `200` reachable, safe `503` unreachable/unconfigured, `405` non-GET); verified against Staging with HTTP 200 `database.ok: true`.
  - Added `docs/OBSERVABILITY.md` (logging/error hook/health contract + Staging-vs-Production environment parity checklist) and 18 tests in `api/_lib/observability.test.js`.
  - `npm test` **47/47 passing**, `npm run test:db` **5/5 passing** on Staging, `npm run build` passes (existing `AdminTestingPage` chunk warning). No DB migrations, no Production changes.
- **Runtime code scope:** PG-003 milestone did not touch `src/`, `api/`, or `engine/`; PG-004 changed `api/` and `api/_lib/` only (no frontend `src/`, engine, migration, or Production changes).

---

## 5. Remaining Blockers & What the User Must Provide (R0 Budget)

1. **GitHub CI & protection (`PG-001`):** GitHub remote `origin` is now configured (`https://github.com/molemo-gif/PhishGuard.git`, branches tracking remote); ESLint + Prettier, `.github/workflows/ci.yml`, CI secrets confirmation, and `main` branch protection still to add/verify locally/remotely.
2. **Turnstile Keys & Rate-Limit Store (`PG-102`):** Create free Cloudflare Turnstile test widget keys and confirm rate-limit backing store (Upstash Redis free tier via Vercel Marketplace vs Supabase table).
3. **Paystack Sandbox Keys (`PG-301`):** Provide Paystack Test Mode keys (`sk_test_...`, `pk_test_...`, test R50/month plan code) in `.env.staging`/`.env.local` and Vercel Preview — never in chat or Git.
4. **HaveIBeenPwned Protection (R0 conflict):** Paid Supabase feature; keep off on Free Staging/Production unless the organisation upgrades (requires explicit approval).
5. **Production Migration Apply (`009`–`010`):** Must wait for approved Staging-verified PR/merge process; do not apply ad hoc to Production.

---

## 6. Next Recommended Actions

1. **Optionally revoke the staging Management API PAT** used for setup (it lives only in `.env.staging`; keep it scoped or regenerate as needed).
2. **Complete `PG-001`:** Add ESLint + Prettier, `.github/workflows/ci.yml` running lint, `npm test` and `npm run build`; confirm CI secrets and protect `main` (`origin` already configured).
3. **Start `PG-101` (Auth & MFA Defect Fixes):** Fix `MfaChallengePage.jsx` render-body navigation, `RedirectIfAuthed` `mfaPending` handling, suspended-account UI block in `AuthProvider.jsx`, MFA state sync, and MFA recovery path.
4. **Proceed to remaining Phase 1 (`PG-102`–`PG-104`)** using Staging project `ghmjcrqqwhltplqgmjsa` and `.env.staging` credentials; `PG-004` observability/health readiness is complete (see `docs/OBSERVABILITY.md`).
5. **Reference:** See [`HANDOVER.md`](./HANDOVER.md) for the live session handover, [`AI_PROJECT_STATE.md`](./AI_PROJECT_STATE.md) for current state/next task, [`docs/DATABASE.md`](./docs/DATABASE.md) for detailed staging verification/test evidence, and [`docs/OBSERVABILITY.md`](./docs/OBSERVABILITY.md) for logging/health/env parity.
