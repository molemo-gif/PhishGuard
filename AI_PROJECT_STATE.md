# PhishGuard — AI Project State

- **Last updated:** 2026-12-19 (PG-004 complete; code commit `550f0d5` on `develop`, state-doc commit follows it)
- **Source of truth:** derived from [`TASKS.md`](./TASKS.md), Git history, repository inspection, and Staging verification evidence in [`docs/DATABASE.md`](./docs/DATABASE.md) and [`docs/OBSERVABILITY.md`](./docs/OBSERVABILITY.md). If this file and the repository disagree, verify with Git and the code, then reconcile the docs — do not assume statuses.

---

## 1. At a glance

| Item | State |
|---|---|
| Current phase | **Phase 0 — Repo, Database Governance & Baseline** (Staging DB operational; `PG-003` and `PG-004` complete; Phase 1+ not started) |
| Branch / HEAD | `develop`; latest code commit is `550f0d5` (`✨ PG-004: add structured API logging, error hook, and DB health probe`); the state-doc update commit immediately follows it (verify with `git log -1 --oneline`). `main` at `88e891f`. `origin` configured (GitHub); `develop`/`main` track `origin/develop`/`origin/main`; no CI workflow yet. |
| Budget / environment constraint | Strictly **R0 / Free tier**; Production `vkagegmbvixoxawprfwq` untouched |
| Completed tasks | `PG-003`, `PG-004` (`[x]`) |
| Partially complete | `PG-001` (`[~]`), `PG-002` (`[~]`) |
| Recommended next task | **PG-101 — Auth & MFA Defect Fixes** (unblocked; Phase 1 priority). `PG-001` lint/CI work can proceed in parallel now that the GitHub remote exists. |
| Latest test baseline | `npm test` **47/47**, `npm run test:db` **5/5** (0 skipped), `npm run build` passes (existing chunk warning) |

---

## 2. Completed phases and tasks

No phase is complete yet. Completed work on record:

- **Initial baseline (`88e891f`):** v2.0.0 prototype committed — React SPA, Vercel API handlers, deterministic engine, agent definitions, and migrations `001`–`008` exported from Production. This is the product baseline, not completed v2.1/v2.2 backlog tasks.
- **Handover seed docs (`f1aedc9`):** `AGENTS.md`, `DEVELOPMENT_STATUS.md`, `TASKS.md`.
- **Staging preparation (`48c9821`, Antigravity):** migrations `009`–`010`, `verify_schema.sql`, staging seed scripts, 1-test DB integration harness, docs updates.
- **Staging provisioned, migrated, verified, seeded and tested (`f542df6`, OpenCode):** Staging `ghmjcrqqwhltplqgmjsa` created on Free plan; `001`–`010` applied; `verify_schema.sql` passed; synthetic seed loaded; DB integration suite expanded to 5 tests and passing; `HANDOVER.md` created.
- **`PG-003` — Live DB Integration Test Harness & Synthetic Seed: `[x]` (2026-12-18).** Synthetic seed (`alice.staging@example.test`, `bob.staging@example.test`, `Karoo Primary School (Staging)`, 3 scans/reports, subscriptions, usage, 1 notification, 2 contact messages) and 5/5 live Staging DB tests passing (0 skipped).
- **Multi-AI handover system (documentation commit `49942ee`, OpenCode):** added `AI_START_HERE.md`, `AI_PROJECT_STATE.md`, `AI_CHANGELOG.md`; rewrote `HANDOVER.md`; added token-efficiency and cross-agent rules to `AGENTS.md`; added Cursor always-apply handover rule; aligned `TASKS.md`, `DEVELOPMENT_STATUS.md`, `docs/DATABASE.md`. No application runtime code touched.
- **`PG-004` — Observability & `/api/health` Readiness: `[x]` (2026-12-19, commit `550f0d5`).** Added `api/_lib/logger.js` (JSON request logs with correlation id, query-free path, duration/status, field allow-list + PII/secret scrubbing, unhandled-error capture), `captureError()` error-tracking hook with optional sanitized `logger.setErrorTracker()` forwarding; wrapped all default API handlers (`scan`, `contact`, `account-delete`, `benchmark`, `health`) and replaced raw API `console.error` calls; rebuilt `api/health.js` as `GET`-only readiness with a real abortable `plans` table DB probe (2,500 ms timeout, `200` only when reachable, safe `503` otherwise); added `docs/OBSERVABILITY.md` with Staging-vs-Production environment parity checklist; added 18 tests in `api/_lib/observability.test.js`. Verified `npm test` 47/47, `npm run test:db` 5/5 on Staging, `npm run build` passes, and a real Staging DB probe returned HTTP 200 `database.ok: true` (Production untouched).

### Task status summary (from `TASKS.md`)

| Phase | ID | Status | Task |
|---|---|---|---|
| 0 | **PG-001** | `[~]` | Git, Lint & CI Setup — `origin` configured (GitHub), branches track remote; ESLint + Prettier, CI workflow, and `main` protection remain |
| 0 | **PG-002** | `[~]` | Schema Export & Staging Reconciliation — Staging `001`–`010` applied/verified; HIBP blocked (Free) and Production apply awaits release |
| 0 | **PG-003** | `[x]` | Live DB Integration Test Harness & Synthetic Seed — seeded and 5/5 passing on Staging |
| 0 | **PG-004** | `[x]` | Observability & `/api/health` Readiness — structured PII-free logs, error hook, real DB probe, env parity checklist (`550f0d5`) |
| 1 | PG-101 | `[ ]` | Auth & MFA Defect Fixes |
| 1 | PG-102 | `[ ]` | API Rate Limiting & Bot Protection |
| 1 | PG-103 | `[ ]` | Strict Validation & Dynamic CSP |
| 1 | PG-104 | `[ ]` | SSRF-Safe Fetcher & Cache |
| 2 | PG-201 | `[ ]` | Deterministic Rule Engine Upgrades |
| 2 | PG-202 | `[ ]` | Email `.eml`/MIME & Spoofing Parser |
| 2 | PG-203 | `[ ]` | Commercial-Permissive Live Intelligence |
| 2 | PG-204 | `[ ]` | Curated >= 600-Row Corpus & Persistent Benchmarks |
| 2 | PG-205 | `[ ]` | Threshold Calibration & Accuracy Gate |
| 3 | PG-301 | `[ ]` | Paystack Sandbox Checkout & Webhooks |
| 3 | PG-302 | `[ ]` | Billing UI & Upgrade Flow |
| 3 | PG-303 | `[ ]` | App UX & Chunk Optimization |
| 3 | PG-304 | `[ ]` | Privacy & Marketing Alignment |
| 4 | PG-401 | `[ ]` | Frontend Unit & Playwright E2E Suite |
| 4 | PG-402 | `[ ]` | WCAG 2.1 AA Accessibility Audit |
| 4 | PG-403 | `[ ]` | Performance & Load Benchmarking |
| 4 | PG-404 | `[ ]` | v2.1 Pre-Launch Reality Check Gate |
| 5 | PG-501 | `[ ]` | Multi-Tenant Org RPC & RLS Audit |
| 5 | PG-502 | `[ ]` | Organisation Workspace & Seat Billing UI |
| 5 | PG-503 | `[ ]` | Platform Admin Operations Console (2FA-Gated) |
| 6 | PG-601 | `[ ]` | Multi-Tenant Security & E2E Regression |
| 6 | PG-602 | `[ ]` | v2.2 Production Readiness & Ops Handover |

---

## 3. In-progress tasks

No code task is actively in flight. After the PG-004 code and state-doc commits, no tracked modifications from this task remain. Untracked specialist-agent files from an earlier concurrent Cursor session remain in the working tree (see [`HANDOVER.md`](./HANDOVER.md) §1) and were intentionally preserved/not committed.

- **`PG-001` `[~]` — Git, Lint & CI Setup**
  - Done: `git init`, `main` + `develop`, `.gitignore` excluding `.env.local`/`.env.staging`; GitHub `origin` configured (`https://github.com/molemo-gif/PhishGuard.git`) with local branches tracking `origin/develop` and `origin/main` (verified 2026-12-19).
  - Remaining: add ESLint + Prettier config/scripts; add `.github/workflows/ci.yml` (lint, `npm test`, `npm run build`); confirm CI secrets/push workflow and protect `main`.
  - Needs confirmation: GitHub Actions/branch-protection setup (remote URL is no longer missing). `.github/workflows/` does not exist yet.
- **`PG-002` `[~]` — Schema Export & Staging Reconciliation**
  - Done on Staging `ghmjcrqqwhltplqgmjsa`: migrations `001`–`010` applied with zero errors; `verify_schema.sql` passed; 20 RLS tables; `personal` plan reconciled (`pro` absent); 10 duplicate permissive `SELECT` policies consolidated; `private.profile_delete_cleanup()` revoked from `anon`/`authenticated`; `subscriptions_provider_customer_idx` added and exercised; `pg_cron` job present; all `SECURITY DEFINER` functions use `search_path = ''`; Staging Auth `password_min_length = 8`, `mailer_autoconfirm = false`, TOTP MFA verified. Synthetic seed loaded and 5/5 DB tests pass.
  - Remaining: **HaveIBeenPwned leaked-password protection** is Pro-only (Management API returned HTTP `402 entitlement_required` under R0 — deferred); applying `009`–`010` to **Production** requires an approved release (deliberately not done; Production untouched).

---

## 4. Outstanding tasks

All remaining `[ ]` backlog tasks are listed below (`PG-001` and `PG-002` remain partial). See [`TASKS.md`](./TASKS.md) for full acceptance criteria, owners, supporting agents and targets.

- **Phase 0:** `PG-001` ESLint + Prettier, CI workflow, `main` protection; `PG-002` HIBP (blocked on Free plan) and approved Production apply of `009`–`010`. `PG-004` observability/logging/health is **done**.
- **Phase 1:** `PG-101` auth/MFA UI defects; `PG-102` API rate limiting + Cloudflare Turnstile; `PG-103` strict Zod schemas/body limits + environment-aware CSP; `PG-104` SSRF-safe fetcher + cache.
- **Phase 2:** `PG-201` deterministic engine upgrades; `PG-202` `.eml`/MIME/spoofing parser; `PG-203` commercial-permissive live intel (DNS/RDAP/PhishTank, safeFetch fallback); `PG-204` >= 600-row benchmark corpus + persistent runs; `PG-205` threshold calibration gate (Accuracy >= 92%, Scam Recall >= 94%, Precision >= 90%, benign FPR <= 3.0%).
- **Phase 3:** `PG-301` Paystack sandbox checkout + webhooks + `past_due` grace fix; `PG-302` billing UI/upgrade flow; `PG-303` History filters/export, Private Mode labels, AdminTestingPage cleanup/lazy-load chunks < 500 kB; `PG-304` privacy + marketing/legal alignment.
- **Phase 4:** `PG-401` Vitest/RTL + Playwright E2E; `PG-402` WCAG 2.1 AA audit; `PG-403` performance/load benchmarking; `PG-404` v2.1 pre-launch reality check gate.
- **Phase 5:** `PG-501` org RPC/RLS audit + restrict `scans_delete_own` for org scans; `PG-502` organisation workspace + seat billing UI; `PG-503` 2FA-gated platform admin console.
- **Phase 6:** `PG-601` multi-tenant security/E2E regression; `PG-602` v2.2 readiness/ops handover.

---

## 5. Known bugs and technical problems

Documented in `TASKS.md` / verified during audits; not re-investigated during the documentation task unless noted.

- **Auth/MFA UI defects (`PG-101`):** render-body `navigate("/login")` in `MfaChallengePage.jsx`; `RedirectIfAuthed` does not handle `mfaPending` (double-redirect risk); `AuthProvider.jsx` does not block suspended (`account_status === "suspended"`) users in the UI; MFA state not synced after `MfaCard` enroll/unenroll; MFA recovery path undocumented/unwired.
- **Detection engine gaps (`PG-201`/`PG-202`):** `< 6`-character brand edit-distance gap (`fnb`, `absa`, `sars`, `usps`, `dhl`, `ups`); no Unicode/IDN homoglyph folding, defanged URL parsing, HTML stripping; no `.eml`/MIME parser or SPF/DKIM/DMARC header analysis; no live intel beyond `local-rules` fallback.
- **API hardening gaps (`PG-102`–`PG-104`):** no rate limiting or Turnstile; no Zod schemas/body-size limits; CSP in `vercel.json` hardcodes Production Supabase and needs environment-aware Paystack/Turnstile/Staging handling; no SSRF-safe outbound fetcher/cache.
- **Observability status (`PG-004` done; remaining gaps):** `api/health.js` now probes the database (`plans` table, 2,500 ms abortable timeout) and returns `503` with a safe body when unconfigured/unreachable; every default API handler emits PII-free JSON request logs with `X-Request-Id` correlation and errors flow through `captureError()` / optional `logger.setErrorTracker()`. Remaining non-blocking gaps: Vercel Preview/Production env scopes cannot be verified from the repo (checklist in `docs/OBSERVABILITY.md`), `vercel.json` CSP `connect-src` is still Production-only (`PG-103`), and no third-party error-tracking SaaS is configured under R0.
- **Billing gaps (`PG-301`):** no `/api/billing/*` endpoints or `api/_lib/billingService.js` yet; billing UI shows disabled "Online payments opening soon" button. `private.effective_plan()` treats `past_due` as an immediate downgrade (no `billing_grace_days` grace window) — must be addressed with `PG-301`.
- **Organisation scan deletion (`PG-501`):** `scans_delete_own` policy currently lets a submitting user delete their own scan even when `organisation_id IS NOT NULL`; review/restrict before v2.2 org launch.
- **Contact-message retention:** migration `008` hardcodes `'365 days'` inside `private.purge_expired_data()` instead of reading `platform_settings`.
- **Existing build chunk warning:** `npm run build` succeeds, but `AdminTestingPage` chunk was measured at **1,053.49 kB** (> the 700 kB warning limit) on 2026-12-18. Tracked by `PG-303` (target every chunk < 500 kB).
- **Security limitation (`PG-002`):** HaveIBeenPwned leaked-password protection is unavailable on Supabase Free (HTTP 402). Currently off on Staging; Production untouched.
- **Documentation gaps found in audit:** `phishguard_project_plan.md` is absent from the repo and local workspace; `AGENTS.md` previously listed `sample-benchmark.csv` as 35 rows (actual: **31 data rows** — 13 URL, 12 SMS, 6 email); `AGENTS.md` previously described the deleted MenuQR project as still occupying a slot; those stale notes are corrected in this documentation commit.

---

## 6. Database status

| Environment | Ref | Region / Plan | State |
|---|---|---|---|
| **Production** | `vkagegmbvixoxawprfwq` | `eu-west-2` / Free (R0) | **UNTOUCHED.** Live baseline `001`–`008`; manual `personal` plan update from 2026-12-05. `009`–`010` **not applied**. |
| **Staging** | `ghmjcrqqwhltplqgmjsa` | `eu-west-2` / Free (R0) | **Operational.** `001`–`010` applied in order; schema verified; synthetic data seeded; live DB tests 5/5. |

**Staging facts (verified 2026-12-18; details in [`docs/DATABASE.md`](./docs/DATABASE.md)):**

- 20/20 tables have RLS enabled (19 `public` + `private.invitation_tokens`); 65 indexes, 25 non-internal triggers, 41 functions, 109 constraints, 38 policies.
- Plans: `free` (R0, 5 scans/month, 1 seat), `personal` (R50, 300 scans/month, 1 seat), `team` (inactive/non-public); legacy `pro` absent.
- Flags: 9 settings, 8 feature flags (`billing_enabled = false`, `team_plans = false`, `organisations = true`); `pg_cron` job `phishguard-retention` (`15 0 * * *`).
- Privileges: server-only RPCs (`complete_scan`, `fail_scan`, `store_scan_content`, `private.purge_expired_data()`, `private.profile_delete_cleanup()`) are not executable by `anon`/`authenticated`; `anon` can only `SELECT` public read tables; all `SECURITY DEFINER` functions set `search_path = ''`.
- Auth: `password_min_length = 8`; `mailer_autoconfirm = false`; TOTP MFA works; `password_hibp_enabled` could not be enabled (HTTP 402 Pro-only).
- Synthetic seed: 2 Auth users/profiles (`alice.staging@example.test`, `bob.staging@example.test`), 1 organisation (`Karoo Primary School (Staging)`), 3 scans/reports, 3 subscriptions, 2 usage periods, 1 notification, 2 contact messages; no Production data copied. Test cleanup removes temp users/orgs; audit logs retain the append-only test trail.
- Credentials live only in gitignored `.env.staging`; tests/seed hard-block the Production ref. Optional cleanup: revoke/rotate the staging Management API PAT stored there.

**Staging DB integration coverage (`npm run test:db`, 5/5):** plans reconciliation; profile bootstrap; user isolation (profiles/subscriptions/usage/scans/reports/audit logs); server-only RPC blocks; 8-way concurrent `start_scan` vs 5-scan quota; completion/refund; organisation isolation and org quota/refund; last-owner deletion guard; subscription upgrade/lookup/index/fallback; `aal1` vs `aal2` platform admin MFA, suspend/reactivate, inactive-admin revocation.

---

## 7. Detection engine status

- **Shipped (baseline):** deterministic rule engine in `engine/analyzer.js` (unchanged runtime logic from baseline), `engine/benchmarkRunner.js`, rule tests in `engine/test/analyzer.test.js`.
- **Not built:** `PG-201` rule upgrades (short-brand edit distance, IDN/homoglyph folding, defanged URLs, HTML stripping, expanded dictionaries); `PG-202` `.eml`/MIME/spoofing parser + anchor mismatches; `PG-203` live intel behind `ENGINE_LIVE_INTEL` (DNS/RDAP/PhishTank + `safeFetch`); `PG-204` corpus expansion/persistent benchmark DB storage; `PG-205` calibration gate.
- **Corpus:** `docs/sample-benchmark.csv` currently has **31 data rows** (13 URL, 12 SMS, 6 email) — far below the `>= 600` target. Current offline `npm test` suite (engine + API/observability) passes **47/47**.
- **Licensing constraints:** only RDAP, DNS, SPF/DKIM/DMARC and PhishTank are permitted; Google Safe Browsing, OpenPhish Community and URLhaus Community are forbidden.

---

## 8. Payment integration status

- **Decision:** Paystack (ZAR) approved (`B1`); **sandbox/test mode only** until explicit go-live approval.
- **Implemented:** database schema is ready (`subscriptions`, `billing_events`, feature flag `billing_enabled`); migration `010` adds the customer lookup index; staging DB tests verified `personal` plan lookup and fallback to Free on cancellation/lapse.
- **Not implemented:** `PG-301` checkout/cancel/webhook endpoints (HMAC-SHA512 verification + `billing_events` idempotency + `past_due` grace fix), `PG-302` billing UI/upgrade flow, `PG-304` privacy/marketing alignment. No Paystack keys configured in the repo.
- **UI reality:** `BillingPage.jsx` displays plans/usage and a disabled "Online payments opening soon" button; `feature_flags.billing_enabled = false` in Staging.

---

## 9. Security status

- **Staging hardened and verified:** migration `010` applied; RLS enabled everywhere; duplicate permissive policies consolidated; privilege leak fixed; admin RPCs enforce active admin + `aal2`; concurrency/refund/isolation tested; schema verification passed. Details in [`docs/DATABASE.md`](./docs/DATABASE.md) and the `f542df6` entry in [`AI_CHANGELOG.md`](./AI_CHANGELOG.md).
- **Production:** baseline `001`–`008` only; still untouched. `009`–`010` require approved release before Production apply.
- **Not yet implemented / open risks:** HIBP off (Free-plan limitation); no API rate limiting/Turnstile (`PG-102`); no strict schema validation/body limits or environment-aware CSP (`PG-103`); no SSRF-safe fetcher (`PG-104`); Auth/MFA UI defects (`PG-101`); legal placeholders intentionally retained (`B4`); `billing_enabled` must remain false and live Paystack keys unused.
- **Secret hygiene:** `.env.local` and `.env.staging` are gitignored; no secrets in tracked docs or logs. Structured logging scrubs emails/tokens/URL queries/long digit runs and drops forbidden fields. Staging Management API PAT lives only in `.env.staging` — consider revoking/rotating after use. GitHub `origin` is configured; `develop`/`main` track remote branches.

---

## 10. Infrastructure status

- **Git:** `origin` configured at `https://github.com/molemo-gif/PhishGuard.git`; `main` (`88e891f`) and `develop` (active) track `origin/main` and `origin/develop`; latest code commit `550f0d5` (PG-004); branch protection on `main` not verified/configured yet.
- **CI:** no `.github/workflows/`; `PG-001` will add lint + tests + build workflow.
- **Test commands:** `npm test` (47/47 pass, 0 skipped), `npm run test:db` (5/5 pass, 0 skipped; requires `.env.staging`), `npm run build` (passes; existing `AdminTestingPage` chunk warning), `npm run seed:staging` (synthetic staging only).
- **Deploy & observability:** `vercel.json` exists (Vite build, SPA rewrites, security headers/CSP pointing at Production Supabase). No Vercel deployment metadata in repo; Vercel Preview must use Staging values and Vercel Production must use Production values (full checklist in [`docs/OBSERVABILITY.md`](./docs/OBSERVABILITY.md)). `/api/health` is a real DB-readiness probe; logs are one-line JSON with request correlation; error tracker hook available but no external SaaS configured.
- **Supabase org:** `oqcnxfqfijdhmiropbnj` (`MenuTap`, `tier_free`) — max 2 projects both occupied: Production `vkagegmbvixoxawprfwq` and Staging `ghmjcrqqwhltplqgmjsa`. MenuQR (`azkrnnkffiotncpygvna`) was confirmed deleted before Staging creation.

---

## 11. Decisions already made

- **B1:** Paystack (ZAR) payment provider; sandbox/test only until explicit approval.
- **B2:** R0 budget; Production must remain untouched; all migrations/tests on free-tier Staging `ghmjcrqqwhltplqgmjsa` (`eu-west-2`) or local Postgres/Supabase.
- **B3:** Threat-intel licensing — allowed: RDAP, DNS, Email Header Auth (SPF/DKIM/DMARC), PhishTank; forbidden: Google Safe Browsing, OpenPhish Community, URLhaus Community API.
- **B4:** Legal entity/registration/Information Officer details deferred; keep placeholders, never invent them.
- **B5:** Release phasing — v2.1 commercial individual launch, then v2.2 organisations + 2FA-gated admin console.
- **Staging decisions:** region `eu-west-2` (matches Production; `af-south-1` unavailable); migrations `009`–`010` applied and verified on Staging only; policy consolidation preserves exact `004` authorization semantics; synthetic `.test`/`.example` data only; HIBP skipped under R0; credentials kept only in gitignored `.env.staging`.
- **Testing decision:** `PG-003` expanded coverage accepted as 5 integration tests covering RLS isolation, quotas/concurrency, refunds, org lifecycle, subscription lookup/fallback and `aal2` admin MFA.

---

## 12. Decisions still requiring user input

1. **GitHub remote is configured (`origin`)** — confirm CI/Actions secrets and `main` branch protection workflow for the remaining `PG-001` items (no remote URL input needed anymore).
2. **Cloudflare Turnstile keys** (site + secret test keys) and choice of **rate-limit backing store** — Upstash Redis free tier via Vercel Marketplace vs Supabase table (`PG-102`).
3. **Paystack Test Mode keys** (`sk_test_*`, `pk_test_*`, test R50/month plan code) delivered through `.env.local`/`.env.staging`/Vercel Preview — never in chat or Git (`PG-301`).
4. **HaveIBeenPwned under R0:** accept the documented Free-plan risk or approve a paid Supabase upgrade later (currently deferred; no paid plan permitted).
5. **Production migration approval:** when/how to apply `009`–`010` to Production through the approved Staging-verified release process (not ad hoc).
6. **Legal details (B4):** company/registration/Information Officer details remain deferred; needed before final legal-page release (`PG-304`), not for Phase 0.
7. **`phishguard_project_plan.md`:** not found in the repo/workspace — confirm whether it exists elsewhere and should be added, or whether `TASKS.md`/`AI_PROJECT_STATE.md` suffice.
8. **Staging PAT hygiene:** whether to revoke/rotate the Management API PAT stored in `.env.staging` now that provisioning is complete (optional but recommended).

---

## 13. Current blockers

| Blocker | Affects | Notes |
|---|---|---|
| GitHub Actions/`main` protection confirmation | `PG-001` remaining CI/protection items | `origin` exists and local branches track remote; CI workflow not authored yet |
| Turnstile keys + rate-store decision | `PG-102` | Free-plan options only |
| Paystack Test keys | `PG-301` (and `PG-302`) | Also depends on `PG-103` in task matrix |
| HIBP is Pro-only (HTTP 402) | `PG-002` remaining item | R0 conflict; explicitly deferred/needs user decision |
| Production release approval | Applying `009`–`010` to Production | Do not touch Production ad hoc |
| `phishguard_project_plan.md` missing | Documentation completeness | Not blocking development; do not invent contents |

**No blocker for `PG-101`**, and local `PG-001` lint/CI files can still be authored before branch-protection setup.

---

## 14. Latest test results (2026-12-19)

| Command | Result | Notes |
|---|---|---|
| `npm test` | **47/47 passing, 0 skipped** | Offline engine + mocked API + new observability tests; ~0.5–1s |
| `npm run test:db` | **5/5 passing, 0 skipped** | Live Staging `ghmjcrqqwhltplqgmjsa`; ~29s; requires `.env.staging`; tests clean up temp users/orgs |
| `npm run build` | **Passes** | Vite build ~17s; warning: `AdminTestingPage` chunk 1,053.49 kB > 700 kB warning limit (existing, tracked by `PG-303`) |
| Real Staging `/api/health` probe | **HTTP 200**, `configured: true`, `database.ok: true` | Via `buildDeps` with gitignored `.env.staging`; warm ~200–228 ms, cold ~835–1,692 ms; Production not contacted |
| `supabase/verify_schema.sql` | **Passed** | Last run against Staging after `010` and again after seeds/tests; see `docs/DATABASE.md` |

---

## 15. Recommended next task

**Start `PG-101` — Auth & MFA Defect Fixes** (unblocked; owner `engineering-identity-access-engineer`, supporting `engineering-frontend-developer`). Acceptance criteria in [`TASKS.md`](./TASKS.md): fix render-body `navigate()` in `MfaChallengePage.jsx`; handle `mfaPending` in `RedirectIfAuthed`; enforce suspended-account UI block in `AuthProvider.jsx`; sync MFA state after `MfaCard` enroll/unenroll; document/wire MFA recovery path. Run `npm test` + `npm run build`; update `TASKS.md`, `AI_PROJECT_STATE.md`, `AI_CHANGELOG.md` if a milestone, and `HANDOVER.md`.

`PG-001`'s remaining local ESLint/Prettier and CI workflow work can proceed in parallel (remote configured; only CI secrets/`main` protection need confirmation). `PG-002` remains partial only for the Free-plan HIBP limitation and approved Production apply of `009`–`010`.
