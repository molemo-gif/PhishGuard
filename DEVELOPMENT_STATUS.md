# PhishGuard — Development Status & Handover Log

**Last Updated:** 2026-12-18  
**Current Branch:** `develop` (branched from `main` at baseline commit `88e891f`)  
**Current Phase:** **Phase 0 — Repo, DB Extraction & Security Baseline** *(In Progress — awaiting Staging DB & external service setup before completing `PG-001` CI, `PG-003`, `PG-004` and entering Phase 1)*  
**Application Runtime Code Modified:** **None** (v2.0.0 baseline preserved intact; production Supabase `vkagegmbvixoxawprfwq` untouched).

---

## 1. Locked Stakeholder Decisions (B1–B5)

1. **B1 — Payment Provider:** **Paystack (ZAR)** selected over PayFast. **Sandbox / Test Mode integration only** until explicit Go-Live approval. (`subscriptions.billing_provider` and `billing_events.provider` in `001_core_tables.sql` already allow `'paystack'`).
2. **B2 — Database & Environments:** Keep production Supabase (`vkagegmbvixoxawprfwq`, `eu-west-2`) strictly protected. All development, migrations testing, and automated DB tests must target **Staging** (or local Supabase).
3. **B3 — Threat Intelligence Licensing:** Prioritize free commercial-permissive resources for `v2.1`:
   - **Approved to integrate/evaluate:** **RDAP**, **DNS (`MX`/`NS`/`TXT` SPF & DMARC)**, **Email Header Auth (`SPF`/`DKIM`/`DMARC`)**, and **PhishTank** (commercial use permitted free of charge; note new `app_key` registration is disabled so evaluate public dump caching).
   - **Strictly Excluded:** **Google Safe Browsing** (user policy), **OpenPhish Community Feed** (explicitly prohibits commercial product/customer-protection use), and **URLhaus Community API** (abuse.ch requires a paid commercial/Spamhaus API license for commercial security products).
4. **B4 — Legal Details:** Deferred. Keep existing draft notices and placeholders in `src/marketing/LegalPages.jsx`; do not invent company registration or Information Officer details.
5. **B5 — Release Phasing:** Approved two-release roadmap:
   - **v2.1 (Weeks 1–7):** Hardened detection engine, auth/security fixes, Paystack ZAR sandbox→live billing, automated tests, commercial individual launch.
   - **v2.2 (Weeks 8–10):** Multi-tenant Organisations, Team Dashboard, and 2FA-gated Platform Admin console.

---

## 2. Completed Work (Do Not Repeat)

- **Codebase & Architecture Audit:** Full file-level audit completed across `engine/`, `api/`, `src/`, `docs/`, `vercel.json`, and `package.json`.
  - Verified `npm test` runs **29/29 passing tests** (13 engine tests + 16 mocked API tests using `fakeDeps`).
  - Verified `npm run build` succeeds, with a **1,053.49 kB** chunk warning on `AdminTestingPage`.
- **Live Supabase Read-Only Audit (`vkagegmbvixoxawprfwq`, Postgres `17.12`):**
  - Inspected all 20 tables, `plans` (`free`, `personal`, `team`), `feature_flags` (`billing_enabled=false`, `team_plans=false`, `organisations=true`), `platform_settings`, and `cron.job` (`phishguard-retention`).
  - Captured live Supabase Security & Performance Advisor findings:
    - `auth_leaked_password_protection` is **disabled**.
    - **14 `SECURITY DEFINER` RPCs** in `public` are executable by `authenticated` (must audit SQL guards).
    - **10 tables** have `multiple_permissive_policies` for `SELECT`.
    - `public.platform_admins` currently has **0 rows**.
    - **Schema drift detected:** `002_helpers_triggers_seed.sql` seeds the R50 plan as `code = 'pro'`, whereas live `public.plans` has `code = 'personal'` (matching `src/pages/auth/SignupPage.jsx`).
- **Phase 0 Baseline Completed:**
  - `PG-001` *(partial)*: Git repository initialized (`main` + `develop` branches), `.gitignore` verified excluding `.env.local`, baseline committed.
  - `PG-002` *(partial)*: All 8 live migrations (`20261202213450_001_core_tables.sql` through `20261205071612_008_contact_messages.sql`) exported read-only into `supabase/migrations/`.
  - Handover documentation created: `AGENTS.md`, `DEVELOPMENT_STATUS.md`, `TASKS.md`.

---

## 3. Outstanding Tasks Summary

See [`TASKS.md`](./TASKS.md) for the complete ticket list (`PG-001`–`PG-602`), specialist owners, dependencies, and acceptance criteria.

- **Phase 0 (Finish Baseline):** `PG-001` (ESLint/Prettier + GitHub Actions CI + remote push), `PG-002` (`009` `personal` plan drift migration + Advisor remediations on Staging), `PG-003` (live Staging Postgres integration test suite), `PG-004` (structured logger + real DB readiness check in `/api/health`).
- **Phase 1 (Auth & App Security):** `PG-101` (Auth/MFA bug fixes), `PG-102` (API rate limiting + Turnstile), `PG-103` (Zod validation + env-aware CSP), `PG-104` (SSRF-hardened outbound fetcher + TTL cache).
- **Phase 2 (Detection Engine Accuracy & Reliability):** `PG-201` (rule fixes for `< 6`-char brands, homoglyphs, defanged URLs), `PG-202` (`.eml`/MIME & display-name spoofing parser), `PG-203` (RDAP/DNS/PhishTank live enrichers behind `ENGINE_LIVE_INTEL`), `PG-204` (>= 600-sample corpus + DB-persisted batched benchmark), `PG-205` (threshold calibration & confusion-matrix gate).
- **Phase 3 (Paystack Billing & UX/Compliance):** `PG-301` (Paystack checkout + HMAC webhook API), `PG-302` (`BillingPage` & `SignupPage` live flow), `PG-303` (History search/export + `AdminTestingPage` chunk split `< 500 kB`), `PG-304` (POPIA verification & marketing copy alignment).
- **Phase 4 (QA & v2.1 Release):** `PG-401` (Vitest + Playwright E2E), `PG-402` (WCAG 2.1 AA audit), `PG-403` (load/latency & Lighthouse benchmarking), `PG-404` (v2.1 Reality Checker sign-off).
- **Phases 5–6 (v2.2 Organisations & Admin Ops):** `PG-501`–`PG-602`.

---

## 4. Current Blockers (External Setup / Decisions Required)

1. **Blocker — Staging Supabase Provisioning (`PG-002` / `PG-003`):**
   - Supabase org `oqcnxfqfijdhmiropbnj` (`MenuTap`) is on `tier_free`, where Branching is unavailable and both free project slots are occupied (`vkagegmbvixoxawprfwq` `phishguard` and `azkrnnkffiotncpygvna`).
   - **Action required from user:** Upgrade org to Pro (unlocks Branching), OR free/repurpose `azkrnnkffiotncpygvna` / create a dedicated Staging project in another org, OR install Docker Desktop + Supabase CLI for local Postgres testing. Then add Staging env vars to `.env.local` and Vercel Preview, and identify the Staging test user for `platform_admins` + TOTP 2FA.
2. **Blocker — GitHub Remote & Vercel Preview Setup (`PG-001`):**
   - Create/link GitHub repository remote and configure GitHub Actions secrets + Vercel Preview environment variables pointing exclusively to Staging.
3. **Blocker — Bot Protection & Rate-Limiting Store (`PG-102`, Phase 1):**
   - Create Cloudflare Turnstile test widget keys and confirm rate-limit backing store (Upstash Redis via Vercel Marketplace vs. Supabase rate-limit table).
4. **Blocker — Paystack Sandbox Keys (`PG-301`, Phase 3):**
   - Provide Paystack **Test Mode** credentials (`PAYSTACK_SECRET_KEY` `sk_test_...`, `PAYSTACK_PUBLIC_KEY` `pk_test_...`, test R50/month plan code) in `.env.local` and Vercel Preview (never in chat or Git).

---

## 5. Environment Setup Requirements (Secret-Safe)

1. Copy `.env.example` to `.env.local` (gitignored).
2. Populate **Staging** values only in `.env.local` and Vercel Preview (`VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`).
3. Keep Production env vars isolated inside **Vercel Production** only.
4. For OpenCode MCP/CLI workflows, configure Staging credentials locally via environment variables or OAuth—never hardcode tokens into `AGENTS.md`, `TASKS.md`, or tracked config files.

---

## 6. Next Recommended Actions

1. **User:** Provision the Staging Supabase target (Option A/B/C above), link GitHub remote, and place Staging keys in `.env.local` / Vercel Preview.
2. **Agent (`engineering-git-workflow-master` + `engineering-devops-automator`):** Complete `PG-001` (ESLint, Prettier, `.github/workflows/ci.yml`) on a `feature/PG-001-ci-lint` branch off `develop`.
3. **Agent (`engineering-database-reliability-engineer` + `testing-api-tester`):** Apply `001`–`008` + `009` (`personal` plan reconciliation + Advisor fixes) to **Staging**, and implement `PG-003` live DB integration tests + `PG-004` `/api/health` readiness probe.
4. **Proceed to Phase 1** (`PG-101`–`PG-104`) only after all Phase 0 exit checks pass on Staging.
