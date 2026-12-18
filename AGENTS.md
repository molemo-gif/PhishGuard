# AGENTS.md — PhishGuard Engineering & AI Agent Guide

This is the **permanent engineering instruction file** for PhishGuard. It is shared by **OpenCode**, **Cursor AI**, **Google Antigravity** (and optionally GitHub Copilot / Codex). Before planning, editing, or running commands, follow the startup order in Section 0.

---

## 0. Token-Efficient Startup & Handover Rules (Mandatory)

1. **Always read [`AI_START_HERE.md`](./AI_START_HERE.md) first.**
2. **Read [`AI_PROJECT_STATE.md`](./AI_PROJECT_STATE.md) second.**
3. **Consult detailed documentation only when relevant to the task** (map in `AI_START_HERE.md` §7 — e.g. `docs/DATABASE.md` only for DB work, `TASKS.md` for acceptance criteria, `HANDOVER.md` when resuming).
4. **Do not reread entire documentation files unnecessarily**; read targeted sections/line ranges when possible.
5. **Do not repeat investigations already documented** unless verification is genuinely needed. If docs and repo disagree, verify with `git`/code/tests and reconcile.
6. **Before starting a task, check Git status and recent commits** (`git status --short --branch`, `git log --oneline -5`).
7. **Never overwrite another agent's unfinished work.** Inspect uncommitted changes and reconcile before editing; record any intentional WIP in `HANDOVER.md`.
8. **Update project-state documentation after completing meaningful work:** `TASKS.md` + `AI_PROJECT_STATE.md` for task state, `AI_CHANGELOG.md` for milestones, `AI_PROJECT_STATE.md` test baseline when it changes.
9. **Commit completed work safely:** atomic commits on the correct non-`main` branch, format `<gitmoji> PG-###: short description`; never commit secrets, `.env.local` or `.env.staging`.
10. **Update [`HANDOVER.md`](./HANDOVER.md) before stopping** — even mid-task or blocked — with: last completed task, current unfinished task, exact stopping point, files changed, latest Git commit, test results, outstanding errors, next precise action, and user decisions required.

**Project-state document roles:**

| Document | Role |
|---|---|
| `AI_START_HERE.md` | Concise orientation, stack, locations, environments, rule summary, docs map |
| `AI_PROJECT_STATE.md` | Central current-state source of truth: completed/in-progress/outstanding tasks, bugs, DB/engine/payments/security/infrastructure status, decisions, blockers, recommended next task |
| `AI_CHANGELOG.md` | Chronological milestone log (date, agent, change, files, commit, tests, discoveries) |
| `HANDOVER.md` | Live per-session handover; update before every stop |
| `TASKS.md` | Task backlog/acceptance criteria/owners/dependencies (status labels must agree with `AI_PROJECT_STATE.md`) |
| `DEVELOPMENT_STATUS.md` | Detailed Phase 0 / database / staging narrative and B1–B5 decision record |
| `docs/DATABASE.md` | Detailed database reference, verification evidence and staging test coverage |

---

## 1. Project Overview & Phased Roadmap

**PhishGuard** is a SaaS phishing-detection platform for individuals and small organisations (South Africa–focused, ZAR pricing).

- **v2.0.0 (Current Baseline):** Functional individual prototype (marketing site, Supabase Auth + TOTP MFA, deterministic rule engine, `/api/scan`, basic admin benchmark UI). **Not yet commercially viable or production-hardened.**
- **v2.1 (Release 1 — Commercial Individual Launch):** Hardened detection engine (rules + `.eml` parser + commercial-permissive live intel), calibrated >= 600-sample benchmark corpus, Auth/MFA fixes, API rate limiting + Turnstile + SSRF guards, Paystack ZAR sandbox→live billing, automated unit/integration/E2E/a11y test suites.
- **v2.2 (Release 2 — Business & Education Launch):** Multi-tenant Organisation workspace (invitations, roles, shared quotas/seats) and 2FA-gated Platform Admin operations console.

---

## 2. Project Architecture & Technology Stack

### Stack
- **Runtime & Language:** Node.js `>= 22` (`"type": "module"` ESM across frontend, API, and engine).
- **Frontend:** React `18.3.1`, Vite `6.0.3`, Tailwind CSS `4.2.2` (`@tailwindcss/vite`), React Router `7.14.1`, `@supabase/supabase-js` `2.45.0`.
- **Charts / Export / Motion:** `recharts`, `jspdf`, `jspdf-autotable`, `papaparse`, `framer-motion` (admin benchmark UI).
- **Backend / Serverless:** Vercel serverless handlers in `api/` (`vercel.json`); local dev Express `4.21.0` wrapper (`scripts/dev-api.mjs` on port `3001`) proxied by Vite (`vite.config.js` on port `5173`).
- **Database & Auth:** Supabase (PostgreSQL `17.12`, Row Level Security, PL/pgSQL RPCs, `pg_cron` retention).
- **Payments (Approved B1):** **Paystack (ZAR)** — sandbox-only during development; not yet implemented.

### Directory Layout
```text
AI_*.md, HANDOVER.md  Multi-AI startup, project state, changelog and live session handover
AGENTS.md, TASKS.md   Permanent engineering rules and task backlog/acceptance criteria
DEVELOPMENT_STATUS.md Detailed Phase 0 / Staging database narrative & B1–B5 decisions
api/                  Vercel serverless functions (scan, contact, account-delete, benchmark, health)
api/_lib/             Pure server logic (deps.js, http.js, scanService.js, logger.js), mocked unit tests (api.test.js, observability.test.js)
docs/                 DATABASE.md DB reference, OBSERVABILITY.md logging/health/env parity checklist, sample-benchmark.csv (31 rows)
engine/               Deterministic phishing engine (analyzer.js, benchmarkRunner.js, test/analyzer.test.js)
scripts/              Local dev runners (dev.mjs, dev-api.mjs), seed-staging.mjs, scope-figma-css.mjs
src/                  React SPA
  src/marketing/      Public pages (sections.jsx, ContactPage.jsx, LegalPages.jsx) scoped under `.mk` CSS
  src/pages/auth/     Login, Signup, MFA challenge, Password recovery
  src/pages/          Authenticated app (Dashboard, Scan, History, Billing, Settings, AdminTestingPage)
  src/auth/           AuthProvider.jsx & route guards (RequireAuth, RequireAdmin, RedirectIfAuthed)
  src/app/            PrefsContext (privateMode), UsageContext
  src/services/       API fetch wrappers (scanApi.js, benchmarkApi.js)
  src/utils/          scanMapping.js, csvBenchmark.js, benchmarkMetrics.js, pdfReport.js
supabase/migrations/  Versioned SQL migrations 001–010 (001–008 baseline; 009–010 Staging-verified)
supabase/             verify_schema.sql, seed.staging.sql
tests/                db.integration.test.js (live Staging DB integration suite)
.cursor/rules/        Cursor specialist rules + 00-phishguard-handover.mdc (alwaysApply)
.opencode/agents/     OpenCode specialist subagents (mode: subagent)
.agents/skills/       Antigravity specialist skills
.github/agents/       GitHub Copilot agent definitions
.codex/agents/        Codex agent definitions
```

### Core Scan Data Flow
`Browser` → `POST /api/scan` (Bearer Supabase JWT) → `authenticate()` → `parseScanRequest()` → `analyse()` (`engine/analyzer.js`) → `userClient.rpc("start_scan")` (atomic DB quota check + row lock) → `admin.rpc("complete_scan")` (service role; `sanitiseForStorage()` strips URL query strings & reduces emails to domains) → on failure `admin.rpc("fail_scan", { p_refund: true })`.

---

## 3. Multi-Environment Agent Workflow (OpenCode, Cursor AI, Antigravity)

All tasks in [`TASKS.md`](./TASKS.md) are owned by specialist agents. The **Owner** and **Supporting Agents** columns contain role IDs; the same role maps to per-environment instruction files. **Do not assume every environment automatically discovers specialist agents** — reference/read the matching file explicitly when needed.

| Environment | Project entry point | Specialist agent files | How to access |
|---|---|---|---|
| **OpenCode** | `AGENTS.md` → startup docs | `.opencode/agents/<agent-id>.md` | OpenCode reads `AGENTS.md`; invoke the specialist persona/subagent by name or explicitly read `.opencode/agents/<agent-id>.md`. |
| **Cursor AI** | `AGENTS.md` + `.cursor/rules/00-phishguard-handover.mdc` (`alwaysApply: true`) | `.cursor/rules/<agent-id>.mdc` (`alwaysApply: false`) | The always-apply rule loads startup instructions. Specialist rules are **not** auto-loaded; reference/attach e.g. `@engineering-database-reliability-engineer` or open `.cursor/rules/<agent-id>.mdc`. |
| **Google Antigravity** | `AGENTS.md` → startup docs | `.agents/skills/<agent-id>/SKILL.md` | Activate the matching skill by name or explicitly ask the agent to read `.agents/skills/<agent-id>/SKILL.md`; do not assume auto-discovery. |
| GitHub Copilot (optional) | `AGENTS.md` | `.github/agents/<agent-id>.md` | Explicitly reference the matching file if supported. |
| Codex (optional) | `AGENTS.md` | `.codex/agents/<agent-id>.toml` | Explicitly reference the matching file if supported. |

**Fallback rule:** if a specialist is unavailable in the current environment, still follow `AGENTS.md`, the relevant acceptance criteria in `TASKS.md`, and the matching specialist file's instructions directly. Security/review gates apply regardless of environment.

### Mandatory Delivery & Git Governance (`Jira Workflow Steward`)
1. **Branches:**
   - `main`: Production-ready baseline. **Never commit directly to `main`.**
   - `develop`: Active integration branch.
   - Work branches: `feature/PG-###-short-slug`, `bugfix/PG-###-short-slug`, or `hotfix/PG-###-short-slug` (hotfixes from `main`).
2. **Commits:** Atomic, single-purpose commits formatted as `<gitmoji> PG-###: short description` (e.g., `✨ PG-102: add rate limiting to contact endpoint`, `🐛 PG-101: fix MFA challenge redirect`).
3. **Mandatory Review Gates:** Any change touching **Authentication/MFA, RLS/SQL migrations, Billing/Webhooks, Outbound Fetching (SSRF), or Privacy/PII scrubbing** requires explicit verification against the security requirements below and sign-off by `testing-reality-checker` / `engineering-code-reviewer` before merging to `main`.
4. **Session Handover Discipline:** Update `TASKS.md` and `AI_PROJECT_STATE.md` whenever a `PG-###` task changes state; append milestones to `AI_CHANGELOG.md`; update `HANDOVER.md` before stopping (see Section 0).
5. **No Overwrite Rule:** Before editing, inspect `git status`/recent commits; preserve another agent's unfinished work and note WIP in `HANDOVER.md`.

---

## 4. Development Rules

1. **Follow Approved Scope:** Implement **v2.1** tasks before **v2.2** tasks unless explicitly re-prioritized by the user. Do not add unrequested features.
2. **Do Not Assume Code Works Because It Exists:** Verify behavior with tests against real/staging dependencies, not just mocks.
3. **Threat Intelligence Licensing Policy (Strict B3 Rule):**
   - **FORBIDDEN:** **Google Safe Browsing** (strictly prohibited due to non-commercial usage restrictions).
   - **FORBIDDEN without explicit paid commercial approval:** **OpenPhish Community Feed** and **URLhaus Community API** (both prohibit free-tier integration into commercial security products/services).
   - **PERMITTED for v2.1:** **RDAP**, **DNS (`MX`/`NS`/`TXT` SPF & DMARC)**, **Email Header Auth (`SPF`/`DKIM`/`DMARC`)**, and **PhishTank** (commercial use permitted free of charge; note new `app_key` registrations are closed so evaluate public feed dump caching + polite User-Agent).
4. **Legal Entity Policy (Strict B4 Rule):** Legal entity name, company registration number, and Information Officer contact are intentionally deferred. Keep the draft placeholders in `src/marketing/LegalPages.jsx`; **never invent legal registration details**.
5. **Marketing Honesty:** Never advertise unshipped capabilities (e.g., redirect/reputation checks, business dashboards) as live on `src/marketing/sections.jsx` until those features are actually live in production.
6. **Clean Code & Bundle Discipline:** Avoid duplicating logic; keep `AdminTestingPage.jsx` heavy exports (`jspdf`, `html2canvas`, `recharts`) code-split/lazy-loaded so chunks stay under `500 kB` (current build has an existing 1,053 kB `AdminTestingPage` chunk warning; tracked by `PG-303`).

---

## 5. Security Requirements

1. **Secret Hygiene:**
   - Server-only secrets (`SUPABASE_SERVICE_ROLE_KEY`, `PAYSTACK_SECRET_KEY`, `TURNSTILE_SECRET_KEY`, `UPSTASH_REDIS_REST_TOKEN`, staging Management API token) must **NEVER** use the `VITE_` prefix, **NEVER** appear in `src/`, **NEVER** be committed to Git (`.env.local` and `.env.staging` are gitignored), and **NEVER** be printed in logs, tests, docs, or chat.
2. **Zero Client Trust:**
   - Never trust roles, plans, quotas, or organisation permissions from request bodies or client state. Always verify via Supabase JWT + DB RLS / `SECURITY DEFINER` RPCs (`get_my_platform_role()` requires `aal2` MFA).
3. **SSRF Protection (Mandatory for `PG-104` / `PG-203`):**
   - Any server-side URL/redirect/RDAP/DNS resolver must resolve DNS first and block loopback (`127.0.0.0/8`, `::1`), RFC1918 (`10/8`, `172.16/12`, `192.168/16`), link-local/cloud metadata (`169.254.0.0/16`, `fe80::/10`), and CGNAT (`100.64.0.0/10`), disable automatic redirects (inspect hop-by-hop, max 3 hops), strip cookies/auth headers, and enforce `<= 1.5s` timeouts.
4. **Input Validation & Abuse Controls:**
   - Validate all `/api/*` request bodies with strict schemas (e.g., Zod), enforce payload size limits, rate-limit `/api/contact`, `/api/scan`, `/api/account-delete`, and protect `/api/contact` with Cloudflare Turnstile.
5. **Payment Webhook Security (`PG-301`):**
   - Verify Paystack `x-paystack-signature` (HMAC-SHA512 over raw body), deduplicate via `public.billing_events (provider, external_event_id)`, and perform all subscription updates server-side via `service_role`.
6. **Privacy / PII Preservation:**
   - Never persist raw pasted message/email bodies (`scan_contents` stays unused unless explicitly consented). Preserve `sanitiseForStorage()` behavior (scrub query strings, reduce email addresses to domains, mask >= 6 digit runs in previews).
7. **CSP Headers (`vercel.json`):**
   - Keep strict CSP (`frame-ancestors 'none'`, `object-src 'none'`, `base-uri 'self'`). Update `connect-src` / `script-src` cleanly per environment when adding Staging Supabase, Paystack, or Turnstile.

---

## 6. Database Safety Requirements

1. **Protect Production (`vkagegmbvixoxawprfwq`):**
   - **NEVER** run ad-hoc DDL, destructive SQL, test fixtures, or integration test suites against the production Supabase project (`vkagegmbvixoxawprfwq`, `eu-west-2`).
   - All schema development, seed changes, and integration tests **MUST run against Staging (`ghmjcrqqwhltplqgmjsa`) or a local Postgres/Supabase instance**.
2. **Schema-as-Code:**
   - Baseline migrations `001`–`008` are stored in `supabase/migrations/`.
   - **Known Schema Drift (Resolved on Staging):** `002_helpers_triggers_seed.sql` seeds the R50 plan with `code = 'pro'`, while live `public.plans` was updated manually on `2026-12-05` to `code = 'personal'` (matching `SignupPage.jsx`). Migrations `009_reconcile_personal_plan.sql` and `010_security_and_rls_hardening.sql` are applied and verified on **Staging** `ghmjcrqqwhltplqgmjsa` (Free, `eu-west-2`; credentials in gitignored `.env.staging`); **unapplied to Production** pending approved release.
   - All new DB changes must be added as sequential SQL migrations under `supabase/migrations/` and verified on Staging first.
3. **Database Security Baseline:**
   - Keep RLS enabled on every table (`public.*` and `private.*`); never disable RLS or weaken policies to make a test pass.
   - Audit all `SECURITY DEFINER` RPCs executable by `authenticated` (`set search_path = ''`, explicit `auth.uid()` / `aal2` / membership checks).
   - Enable **HaveIBeenPwned leaked password protection** in Supabase Auth settings (Pro-plan only; blocked by HTTP 402 on Free Staging under R0 until organisation upgrades or risk is formally accepted).
   - Keep duplicate permissive `SELECT` policies consolidated (migration `010`).

---

## 7. Testing Requirements

- **Current Baseline Commands (last verified 2026-12-19):**
  - `npm test` → runs `node --test "engine/test/*.test.js" "api/_lib/*.test.js"` (**47/47** passing, 0 skipped; API/observability tests use mocks).
  - `npm run test:db` → runs `tests/db.integration.test.js` against Staging (`STAGING_SUPABASE_*` env vars loaded from `.env.staging`; **5/5** passing, 0 skipped against `ghmjcrqqwhltplqgmjsa`; hard-blocks Production `vkagegmbvixoxawprfwq`).
  - `npm run seed:staging` → runs `scripts/seed-staging.mjs` to populate synthetic Staging users/orgs/scans (hard-blocks Production).
  - `npm run build` → runs `vite build` (passes; existing `AdminTestingPage` chunk-size warning tracked by `PG-303`).
  - `npm run dev` → runs local web (`:5173`) + Express API (`:3001`) against `.env.local`.
- **Status:** Live Staging DB integration tests (`PG-003`) are complete and passing; keep them green when touching DB/auth/scan flows.
- **Mandatory Additions Before `v2.1` Release:**
  1. **Linting & Formatting:** ESLint + Prettier passing in CI (`PG-001`).
  2. **Engine Accuracy Benchmark Gate (`PG-204`/`PG-205`):** >= 600-row curated dataset passing **Accuracy >= 92%**, **Scam Recall >= 94%**, **Precision >= 90%**, **Benign FPR <= 3.0%**.
  3. **Frontend & E2E Tests (`PG-401`/`PG-402`):** Vitest + React Testing Library component tests, Playwright E2E suite (auth, MFA, scanning, history, Paystack sandbox checkout/webhook), and WCAG 2.1 AA accessibility verification.

---

## 8. Environment Setup Requirements (Without Secrets)

Create `.env.local` locally by copying `.env.example` (never commit `.env.local`). Staging secrets/keys live only in gitignored `.env.staging` (never commit). Bind **Vercel Preview** strictly to **Staging** values and **Vercel Production** strictly to **Production** values; use the parity checklist in [`docs/OBSERVABILITY.md`](./docs/OBSERVABILITY.md).

| Variable | Scope | Environment | Purpose |
| :--- | :--- | :--- | :--- |
| `VITE_SUPABASE_URL` | Browser (public) | Staging / Prod | Supabase project URL for client SDK |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Browser (public) | Staging / Prod | Supabase publishable/anon key |
| `SUPABASE_URL` | Server-only | Staging / Prod | Server-side Supabase URL |
| `SUPABASE_ANON_KEY` | Server-only | Staging / Prod | Server-side anon key (`userClient` JWT checks) |
| `SUPABASE_SERVICE_ROLE_KEY` | **Server-only secret** | Staging / Prod | Bypasses RLS for `complete_scan`, `fail_scan`, billing webhooks, `account-delete` |
| `PAYSTACK_SECRET_KEY` | **Server-only secret** | Phase 3+ (`sk_test_*` only until approved) | Paystack API auth & HMAC webhook verification |
| `PAYSTACK_PUBLIC_KEY` | Browser / Server | Phase 3+ (`pk_test_*` only until approved) | Paystack public checkout key (if needed) |
| `PAYSTACK_PERSONAL_PLAN_CODE` | Server-only | Phase 3+ | Paystack test/live plan code for R50/mo Personal |
| `VITE_TURNSTILE_SITE_KEY` | Browser (public) | Phase 1+ | Cloudflare Turnstile widget site key |
| `TURNSTILE_SECRET_KEY` | **Server-only secret** | Phase 1+ | Server-side Turnstile verification |
| `UPSTASH_REDIS_REST_URL` / `_TOKEN` | **Server-only secret** | Phase 1+ (if Redis chosen) | Sliding-window API rate limiter & intel cache |
| `ENGINE_LIVE_INTEL` | Server-only flag | Phase 2+ | Feature toggle for live DNS/RDAP/PhishTank enrichers |

**Staging-only extras:** `STAGING_PROJECT_REF`, `STAGING_SUPABASE_URL`, `STAGING_SUPABASE_ANON_KEY`, `STAGING_SUPABASE_SERVICE_ROLE_KEY`, `STAGING_DB_PASSWORD`, `SUPABASE_ACCESS_TOKEN` live only in `.env.staging` (gitignored) for Staging scripts/tests/Management API; never copy them into tracked files.

---

## 9. Deployment & Operational Restrictions

1. **No Live Payments Without Explicit Approval:** Paystack must remain in **Test/Sandbox mode** (`sk_test_*`) and `feature_flags.billing_enabled` must stay `false` in Production until the project owner explicitly approves live activation.
2. **No Direct Production DB/Config Edits:** Do not modify `vkagegmbvixoxawprfwq` data, auth settings, or `vercel.json` production behavior without an approved Staging-verified PR.
3. **Staging First:** Supabase organization `oqcnxfqfijdhmiropbnj` (`MenuTap`) is on `tier_free` (max 2 projects, both occupied: Production `vkagegmbvixoxawprfwq` and Staging `ghmjcrqqwhltplqgmjsa`; no Supabase Branching). The old MenuQR project (`azkrnnkffiotncpygvna`) was deleted before Staging creation. Run all DB-mutating tasks against Staging/local, never Production.
4. **Release Gate:** Merging `develop` → `main` for `v2.1` or `v2.2` requires green CI, passing Staging E2E/load/a11y checks, and `testing-reality-checker` sign-off.
