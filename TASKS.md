# PhishGuard — Task Backlog & Dependency Matrix

> **Startup:** Read [`AI_START_HERE.md`](./AI_START_HERE.md) first, then [`AI_PROJECT_STATE.md`](./AI_PROJECT_STATE.md) and [`AGENTS.md`](./AGENTS.md). On any status change update this file **and** `AI_PROJECT_STATE.md`; log milestones in `AI_CHANGELOG.md`; update `HANDOVER.md` before stopping.
> **Workflow Rule (`Jira Workflow Steward`):** Branch from `develop` using `feature/PG-###-slug` or `bugfix/PG-###-slug`. Use atomic commits formatted as `<gitmoji> PG-###: short description`.
> **Legend:** `[x]` Done · `[~]` Partially Complete · `[ ]` Not Started
> **Agents:** Owner/supporting IDs map directly to `.opencode/agents/<name>.md` (OpenCode), `.cursor/rules/<name>.mdc` (Cursor AI — reference/attach explicitly; specialist rules have `alwaysApply: false`), `.agents/skills/<name>/SKILL.md` (Antigravity — activate/reference explicitly), `.github/agents/<name>.md` (GitHub Copilot) and `.codex/agents/<name>.toml` (Codex). Do not assume every environment auto-discovers specialist agents; if unavailable, follow `AGENTS.md` + acceptance criteria directly.

---

## Phase 0: Repo, Database Governance & Baseline (Week 1)

| Status | ID | Task & Acceptance Criteria | Owner (Primary Agent) | Supporting Agents | Hard Dependencies / Blockers | Targets |
| :---: | :--- | :--- | :--- | :--- | :--- | :--- |
| `[~]` | **PG-001** | **Git, Lint & CI Setup:** *(Done: `git init`, `main`/`develop`, `.gitignore` verified).* **Remaining:** Add ESLint + Prettier config/scripts, `.github/workflows/ci.yml` (lint, `npm test`, `npm run build`), push to GitHub remote, protect `main`. | `engineering-git-workflow-master` | `engineering-devops-automator`, `project-management-jira-workflow-steward` | **Blocker:** GitHub remote repo URL | `.gitignore`, `package.json`, `.github/workflows/ci.yml` |
| `[~]` | **PG-002** | **Schema Export & Staging Reconciliation:** *(Done 2026-12-18 on Staging `ghmjcrqqwhltplqgmjsa`: free-tier project created; `001`–`010` applied with zero errors; `verify_schema.sql` passed — 20 RLS tables, `personal` plan reconciled, 10 duplicate SELECT policies consolidated, `profile_delete_cleanup` revoked from `anon`/`authenticated`, Paystack customer index + cron job present; `SECURITY DEFINER` privileges/`search_path` verified; Staging Auth `password_min_length=8`, TOTP MFA working).* **Remaining:** HaveIBeenPwned leaked-password protection is Pro-only (HTTP 402 on Free — deferred under R0); apply `009`–`010` to Production only via approved release. | `engineering-database-reliability-engineer` | `engineering-database-optimizer`, `engineering-backend-architect` | HIBP requires paid plan; Production apply requires release approval | `supabase/migrations/*`, `supabase/verify_schema.sql`, `docs/DATABASE.md`, `HANDOVER.md` |
| `[x]` | **PG-003** | **Live DB Integration Test Harness & Synthetic Seed:** *(Done 2026-12-18 on Staging: `npm run seed:staging` + `supabase/seed.staging.sql` populated 2 Auth users, 1 org, 3 scans/reports, subscriptions, usage, notification, contact messages with synthetic data only; `npm run test:db` passed **5/5, 0 skipped** covering user isolation, organisation isolation, scan create/complete, concurrent quota, fail/refund, subscription lookup/fallback, user deletion cleanup, last-owner guard, and `aal2` platform admin MFA gating; `npm test` passed **29/29**).* | `testing-api-tester` | `engineering-database-reliability-engineer` | Staging DB provisioned and verified | `tests/db.integration.test.js`, `scripts/seed-staging.mjs`, `supabase/seed.staging.sql` |
| `[ ]` | **PG-004** | **Observability & `/api/health` Readiness:** Add structured JSON request logging (PII-free), error tracking hook, real lightweight DB probe in `/api/health` (failing cleanly if DB unreachable), and Staging vs. Prod env parity checklist. | `engineering-sre` | `project-management-studio-operations` | `PG-002` | `api/health.js`, `api/_lib/logger.js` |

---

## Phase 1: Auth Fixes, Application Security & Live-Intel Foundation (Weeks 2–3)

| Status | ID | Task & Acceptance Criteria | Owner (Primary Agent) | Supporting Agents | Hard Dependencies / Blockers | Targets |
| :---: | :--- | :--- | :--- | :--- | :--- | :--- |
| `[ ]` | **PG-101** | **Auth & MFA Defect Fixes:** Fix render-body `navigate()` in `MfaChallengePage.jsx` (`<Navigate>` / `useEffect`); handle `mfaPending` in `RedirectIfAuthed` to avoid double redirect; enforce `profile.account_status === 'suspended'` UI block in `AuthProvider.jsx`; sync `AuthProvider` MFA state after `MfaCard` enroll/unenroll; document/wire MFA recovery path. | `engineering-identity-access-engineer` | `engineering-frontend-developer` | `PG-003` | `src/auth/AuthProvider.jsx`, `src/auth/guards.jsx`, `src/pages/auth/MfaChallengePage.jsx`, `src/components/MfaCard.jsx` |
| `[ ]` | **PG-102** | **API Rate Limiting & Bot Protection:** Add sliding-window rate limits (per-IP & per-user) on `/api/contact`, `/api/scan`, `/api/account-delete`, `/api/benchmark`; integrate Cloudflare Turnstile on `/api/contact` (`ContactPage.jsx`). | `engineering-backend-architect` | `engineering-api-platform-engineer` | `PG-003`, Turnstile keys & Redis/DB rate store decision | `api/_lib/rateLimit.js`, `api/contact.js`, `api/scan.js`, `src/marketing/ContactPage.jsx` |
| `[ ]` | **PG-103** | **Strict Validation & Dynamic CSP:** Enforce Zod schemas + body size limits on all `/api/*` endpoints; sanitize errors; parameterize/verify `vercel.json` CSP (`connect-src`, `script-src`) across Staging/Prod + Paystack/Turnstile domains. | `engineering-backend-architect` | `engineering-devops-automator`, `testing-api-tester` | `PG-001` | `api/_lib/schemas.js`, `api/_lib/http.js`, `vercel.json` |
| `[ ]` | **PG-104** | **SSRF-Safe Fetcher & Cache:** Build DNS-checked outbound HTTP client blocking loopback, RFC1918, link-local (`169.254/16`), and CGNAT IPs; manual redirect hop inspection (max 3 hops, no cookies/POST); `<= 1.5s` timeouts; TTL cache + circuit-breaker fallback. | `engineering-network-engineer` | `engineering-backend-architect`, `engineering-sre` | `PG-001` | `api/_lib/intel/safeFetch.js`, `api/_lib/intel/cache.js` |

---

## Phase 2: Detection Engine Accuracy & Benchmark Calibration (Weeks 3–5)

| Status | ID | Task & Acceptance Criteria | Owner (Primary Agent) | Supporting Agents | Hard Dependencies / Blockers | Targets |
| :---: | :--- | :--- | :--- | :--- | :--- | :--- |
| `[ ]` | **PG-201** | **Deterministic Rule Engine Upgrades:** Fix `< 6`-char brand edit-distance gap (`fnb`, `absa`, `sars`, `usps`, `dhl`, `ups`); add Unicode/IDN homoglyph folding, defanged URL parsing (`hxxps://`, `[.]`), HTML stripping, and expanded SA/global brand/TLD/shortener dictionaries. | `engineering-ai-engineer` | `engineering-email-intelligence-engineer` | `PG-001` | `engine/analyzer.js`, `engine/test/analyzer.test.js` |
| `[ ]` | **PG-202** | **Email `.eml`/MIME & Spoofing Parser:** Parse raw `.eml`/headers (`From` display-name vs. domain spoofing, `Return-Path`, `Reply-To`, `Authentication-Results` SPF/DKIM/DMARC, `Received` anomalies) and HTML `<a href>` anchor text vs. target mismatches. | `engineering-email-intelligence-engineer` | `engineering-frontend-developer` | `PG-201` | `engine/emailParser.js`, `engine/analyzer.js`, `src/pages/ScanPage.jsx` |
| `[ ]` | **PG-203** | **Commercial-Permissive Live Intelligence:** Behind `ENGINE_LIVE_INTEL` flag, add DNS (`MX`/`SPF`/`DMARC`), RDAP domain age (`< 30 days`), bounded shortener expansion (`safeFetch`), and PhishTank (commercial-permitted public dump/cache) + benign allowlist checks. **Strictly exclude Google Safe Browsing, OpenPhish Community, URLhaus Community.** Guarantee `local-rules` fallback. | `engineering-backend-architect` | `engineering-ai-engineer`, `engineering-sre` | `PG-104`, `PG-201` | `api/_lib/intel/*`, `api/_lib/scanService.js`, `api/scan.js` |
| `[ ]` | **PG-204** | **Curated >= 600-Row Corpus & Persistent Benchmarks:** Expand `docs/sample-benchmark.csv` to >= 600 balanced SA + global samples (URL, SMS/WhatsApp, Email + tricky benign negatives); store benchmark runs in Staging/Prod DB instead of `localStorage`; batch `/api/benchmark` requests to prevent serverless timeouts. | `project-management-experiment-tracker` | `engineering-data-engineer`, `engineering-ai-engineer` | `PG-002` | `docs/benchmarks/*`, `engine/benchmarkRunner.js`, `api/benchmark.js`, `src/pages/AdminTestingPage.jsx` |
| `[ ]` | **PG-205** | **Threshold Calibration & Accuracy Gate:** Run controlled experiment comparing `rules-1` vs. `hybrid-2`; achieve **Accuracy >= 92%**, **Scam Recall >= 94%**, **Precision >= 90%**, **Benign FPR <= 3.0%** across all categories. | `project-management-experiment-tracker` | `engineering-ai-engineer`, `testing-test-results-analyzer` | `PG-202`, `PG-203`, `PG-204` | `engine/analyzer.js`, benchmark report |

---

## Phase 3: Paystack Sandbox Billing, UX Polish & Compliance (Weeks 4–6)

| Status | ID | Task & Acceptance Criteria | Owner (Primary Agent) | Supporting Agents | Hard Dependencies / Blockers | Targets |
| :---: | :--- | :--- | :--- | :--- | :--- | :--- |
| `[ ]` | **PG-301** | **Paystack Sandbox Checkout & Webhooks:** Implement `/api/billing/checkout`, `/api/billing/manage` (cancel/reactivate), and `/api/billing/webhook` verifying `x-paystack-signature` (HMAC-SHA512 raw body) and enforcing idempotency in `billing_events` (`provider='paystack'`). Update `subscriptions` via `service_role`. **Note:** Address `private.effective_plan()` `past_due` vs. `billing_grace_days` discrepancy found in `002`. | `engineering-payments-billing-engineer` | `engineering-backend-architect`, `engineering-database-reliability-engineer` | `PG-003`, `PG-103`, **Blocker:** Paystack Test keys in `.env.local`/Preview | `api/billing/*.js`, `api/_lib/billingService.js` |
| `[ ]` | **PG-302** | **Billing UI & Upgrade Flow:** Wire `BillingPage.jsx` and `SignupPage.jsx` (`?plan=personal`) to Paystack checkout/cancel flows, show live subscription status/grace period, respect `feature_flags.billing_enabled`. | `engineering-frontend-developer` | `engineering-payments-billing-engineer` | `PG-301` | `src/pages/BillingPage.jsx`, `src/pages/auth/SignupPage.jsx` |
| `[ ]` | **PG-303** | **App UX & Chunk Optimization:** Add History search/date filters + user scan PDF/CSV export; label Private Mode rows clearly in `ScanRow.jsx`; unify `AdminTestingPage.jsx` theme, remove stale `/api/analyze` & `"Dangerous"` copy, lazy-load `jspdf`/`recharts` so every chunk `< 500 kB`. | `engineering-frontend-developer` | `engineering-pdf-engine-architect`, `engineering-data-visualization-engineer` | `PG-001` | `src/pages/HistoryPage.jsx`, `src/components/ScanRow.jsx`, `src/pages/AdminTestingPage.jsx` |
| `[ ]` | **PG-304** | **Privacy & Marketing Alignment:** Verify `sanitiseForStorage()` + `purge_expired_data()` retention; align `LegalPages.jsx` payment/provider language **while preserving deferred legal entity/IO placeholders (B4)**; ensure `sections.jsx` claims match shipped `v2.1` capabilities (hide/waitlist unshipped Business self-serve). | `support-legal-compliance-checker` | `engineering-privacy-engineer`, `engineering-technical-writer` | `PG-205`, `PG-302` | `src/marketing/LegalPages.jsx`, `src/marketing/sections.jsx`, `api/_lib/scanService.js` |

---

## Phase 4: Automated Testing, Performance & v2.1 Commercial Launch (Weeks 6–7)

| Status | ID | Task & Acceptance Criteria | Owner (Primary Agent) | Supporting Agents | Hard Dependencies / Blockers | Targets |
| :---: | :--- | :--- | :--- | :--- | :--- | :--- |
| `[ ]` | **PG-401** | **Frontend Unit & Playwright E2E Suite:** Add Vitest + React Testing Library component tests and Playwright E2E tests covering signup, login, MFA, all 3 scan types, quota exhaustion/refund, history delete, and Paystack sandbox checkout/webhook. | `testing-test-automation-engineer` | `testing-api-tester` | `PG-101`, `PG-205`, `PG-302` | `src/**/*.test.jsx`, `e2e/*.spec.js` |
| `[ ]` | **PG-402** | **WCAG 2.1 AA Accessibility Audit:** Audit keyboard nav, contrast, focus rings, and ARIA live regions across marketing + app + auth; resolve all AA violations. | `testing-accessibility-auditor` | `engineering-frontend-developer` | `PG-303` | `src/**/*.jsx`, `src/index.css` |
| `[ ]` | **PG-403** | **Performance & Load Benchmarking:** Verify `/api/scan` `p95 <= 400 ms` (cached/rules) and `<= 2,200 ms` (cold live intel), `/api/health < 200 ms`, DB query plans/indexes, Lighthouse Perf >= 90 / A11y >= 95. | `testing-performance-benchmarker` | `engineering-database-optimizer`, `engineering-sre` | `PG-203` | Perf report + `supabase/migrations/` |
| `[ ]` | **PG-404** | **v2.1 Pre-Launch Reality Check Gate:** Verify Staging E2E, CSP, SSRF tests, `npm audit` (0 High/Critical), and obtain explicit user approval before switching Paystack live keys or enabling `billing_enabled` on Production. | `testing-reality-checker` | `testing-evidence-collector`, `project-management-project-shepherd` | `PG-304`, `PG-401`, `PG-402`, `PG-403` | Release sign-off (`v2.1`) |

---

## Phase 5: Organisations, Team Dashboard & Admin Console — v2.2 (Weeks 8–9)

| Status | ID | Task & Acceptance Criteria | Owner (Primary Agent) | Supporting Agents | Hard Dependencies / Blockers | Targets |
| :---: | :--- | :--- | :--- | :--- | :--- | :--- |
| `[ ]` | **PG-501** | **Multi-Tenant Org RPC & RLS Audit:** Test `create_organisation`, `create_invitation`, `accept_invitation`, `revoke_invitation`, `update_member`, `remove_member`, `leave_organisation`, cross-tenant RLS isolation, and review/restrict `scans_delete_own` (`004`) so org members cannot delete `organisation_id IS NOT NULL` audit history. | `engineering-database-reliability-engineer` | `testing-api-tester`, `engineering-identity-access-engineer` | `PG-003` | `supabase/migrations/*`, `tests/org.integration.test.js` |
| `[ ]` | **PG-502** | **Organisation Workspace & Seat Billing UI:** Workspace switcher (Personal vs. Org) across `AppShell`, `DashboardPage`, `ScanPage`, `HistoryPage`; org creation, member/invitation management, shared quota, and org Paystack seat billing. | `engineering-frontend-developer` | `engineering-backend-architect`, `engineering-payments-billing-engineer` | `PG-301`, `PG-501` | `src/app/WorkspaceContext.jsx`, `src/pages/OrgPage.jsx`, `src/components/layout/AppShell.jsx` |
| `[ ]` | **PG-503** | **Platform Admin Operations Console (2FA-Gated):** Wire `admin_overview()`, `admin_scan_stats(days)`, `admin_set_account_status()`, `admin_set_organisation_status()`, plan config editor, and `contact_messages` triage UI. | `engineering-senior-developer` | `engineering-backend-architect`, `engineering-data-visualization-engineer` | `PG-501` | `src/pages/admin/*`, `src/App.jsx` |

---

## Phase 6: Final Verification & v2.2 B2B Launch (Week 10)

| Status | ID | Task & Acceptance Criteria | Owner (Primary Agent) | Supporting Agents | Hard Dependencies / Blockers | Targets |
| :---: | :--- | :--- | :--- | :--- | :--- | :--- |
| `[ ]` | **PG-601** | **Multi-Tenant Security & E2E Regression:** Playwright + API integration tests for org member isolation, invite token expiry/revocation, sole-owner deletion blocks, admin `aal2` enforcement, and org billing. | `testing-test-automation-engineer` | `testing-api-tester`, `engineering-code-reviewer` | `PG-404`, `PG-502`, `PG-503` | `e2e/org.spec.js`, `e2e/admin.spec.js` |
| `[ ]` | **PG-602** | **v2.2 Production Readiness & Ops Handover:** Incident runbooks, backup/restore drill, support SOP, and `testing-reality-checker` certification for Business/Education launch. | `testing-reality-checker` | `project-management-studio-operations`, `engineering-incident-response-commander` | `PG-601` | Runbooks + Release sign-off (`v2.2`) |
