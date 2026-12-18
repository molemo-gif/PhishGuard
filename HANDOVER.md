# PhishGuard — AI Session Handover

> **Live handover document.** Every AI updates this file whenever it stops working, including when work is unfinished or blocked. New sessions: read [`AI_START_HERE.md`](./AI_START_HERE.md) → [`AI_PROJECT_STATE.md`](./AI_PROJECT_STATE.md) → [`AGENTS.md`](./AGENTS.md) first, then use this file and `git status`/`git log -5`.

- **Last updated:** 2026-12-19
- **Prepared by:** OpenCode (PG-004 takeover after Cursor usage limit; Cursor's untracked specialist-agent files were preserved)
- **Branch:** `develop`
- **Production safety:** Production `vkagegmbvixoxawprfwq` (`eu-west-2`, Free) was **not modified**; no Production DB/auth/config/secret changes. PG-004 changed API runtime code only. No paid services/upgrades added (R0). No secrets are recorded in this file or logs.

---

## 1. Handover state

| Field | Value |
|---|---|
| **Last completed task** | **PG-004 — Observability & `/api/health` Readiness `[x]`** (code commit `550f0d5`; state-doc commit follows). Added structured PII-free JSON request logging (`api/_lib/logger.js`), `X-Request-Id` correlation, `captureError()` error-tracking hook + `logger.setErrorTracker()`, wrapped all default API handlers, replaced raw `console.error`, rebuilt `GET /api/health` with a real abortable DB probe (2,500 ms timeout; `200` reachable / safe `503` unreachable or unconfigured / `405` non-GET), added `docs/OBSERVABILITY.md` (incl. Staging-vs-Production env parity checklist), and added 18 tests (`api/_lib/observability.test.js`). Previous product task: **PG-003** complete (`f542df6`). |
| **Current unfinished task** | **None in progress.** Next selected task: **PG-101 — Auth & MFA Defect Fixes** (unblocked, Phase 1 priority). `PG-001` (ESLint/Prettier/CI/`main` protection) and `PG-002` (Free-plan HIBP + approved Production apply of `009`–`010`) remain partial in `TASKS.md`. |
| **Exact stopping point** | PG-004 is implemented, tested, documented, and committed on `develop`; no tracked WIP remains. **Not staged/committed:** 52 untracked specialist-agent files that existed at takeover from a concurrent Cursor/session (`.agents/skills/security-*` 12 dirs, `.cursor/rules/project-management-*`/`security-*`/`support-finance-tracker.mdc`, matching `.opencode/agents/` files). OpenCode did not create or modify them and preserved them untouched; inspect before committing in a future docs/agents task. |
| **Latest Git commit** | Current HEAD is the PG-004 state-doc commit on `develop`, immediately following code commit **`550f0d5`** (`✨ PG-004: add structured API logging, error hook, and DB health probe`), whose parent is `49942ee`. Verify with `git log -3 --oneline`. `main` is at `88e891f`. `origin` is configured at `https://github.com/molemo-gif/PhishGuard.git`; `origin/develop` was at `49942ee` before this task and **OpenCode did not push** — local `develop` is ahead until the user pushes. |
| **Files changed in PG-004** | Code/docs commit `550f0d5`: `api/_lib/logger.js` (new), `api/_lib/observability.test.js` (new), `docs/OBSERVABILITY.md` (new), `api/_lib/http.js`, `api/health.js`, `api/scan.js`, `api/contact.js`, `api/account-delete.js`, `api/benchmark.js`. State-doc commit: `TASKS.md`, `AI_PROJECT_STATE.md`, `AI_CHANGELOG.md`, `AI_START_HERE.md`, `DEVELOPMENT_STATUS.md`, `HANDOVER.md`, `AGENTS.md`, `docs/DATABASE.md`. |
| **Test results** | `npm test`: **47/47 passing, 0 skipped** (~0.5–1 s; 29 baseline + 18 new observability tests). `npm run test:db` (live Staging `ghmjcrqqwhltplqgmjsa`): **5/5 passing, 0 skipped** (~29 s). `npm run build`: **passes** (~17 s) with the pre-existing `AdminTestingPage` chunk warning (1,053.49 kB > 700 kB, tracked by `PG-303`). Real Staging health probe via gitignored `.env.staging`: HTTP **200**, `configured: true`, `database.ok: true` (warm ~200–228 ms; cold ~835–1,692 ms); Production not contacted. |
| **Outstanding errors** | No new errors/failures from PG-004. Known product/security gaps remain tracked: PG-101 auth/MFA UI defects; PG-102–104 rate limiting/Turnstile/validation/CSP/SSRF; PG-301 billing + `past_due` grace; PG-501 org-scan delete policy; hardcoded contact-message retention; existing AdminTestingPage chunk warning; HIBP unavailable on Free (HTTP 402). Non-blocking PG-004 follow-ups: Vercel Preview/Production env-scope parity checklist is documented in `docs/OBSERVABILITY.md` but cannot be verified from the repo; `vercel.json` CSP remains Production-only (`PG-103`); no third-party error-tracking SaaS configured under R0 (`logger.setErrorTracker()` hook is ready). |
| **Next precise action** | Start **PG-101** per `TASKS.md`: fix `MfaChallengePage.jsx` render-body `navigate()`; handle `mfaPending` in `RedirectIfAuthed`; enforce `account_status === "suspended"` UI block in `AuthProvider.jsx`; sync MFA state after `MfaCard` enroll/unenroll; document/wire MFA recovery path. Add/update tests, run `npm test` + `npm run build`, update state docs and `HANDOVER.md`, commit on `develop` unless the user directs a work branch. `PG-001`'s local ESLint/Prettier + `.github/workflows/ci.yml` work can proceed in parallel now that `origin` exists. |
| **User decisions required** | (1) GitHub remote is now configured; confirm CI/GitHub Actions secrets and `main` branch protection workflow for `PG-001`; (2) Turnstile test keys + rate-limit store choice (Upstash Redis free tier vs Supabase table) for `PG-102`; (3) Paystack Test Mode keys + test plan code for `PG-301` (via env, never chat/Git); (4) accept Free-plan HIBP risk or later approve paid Supabase upgrade; (5) approve future Production apply of `009`–`010` via release process; (6) legal entity/Information Officer details remain deferred (B4); (7) confirm whether `phishguard_project_plan.md` exists outside repo (still not found); (8) optionally revoke/rotate Staging Management API PAT in `.env.staging`. |

---

## 2. PG-004 implementation summary for the next AI

- **Logging (`api/_lib/logger.js`):** `withRequestLogging(handler, route)` wraps every default API handler; emits one JSON line per completed request (`time`, `level`, `service: "phishguard"`, `env`, `event: "request.completed"`, `request_id`, `route`, `method`, query-free `path`, `status`, `duration_ms`). Inbound `X-Request-Id` accepted only if `^[A-Za-z0-9_-]{8,64}$`, otherwise UUID; response echoes `X-Request-Id`. Never logs bodies, auth headers, cookies, query strings, IPs, emails, raw scan content, user ids, tokens, or stacks.
- **Error tracking:** `captureError(error, { event, ... })` emits a scrubbed `level: "error"` JSON record and forwards a sanitized payload to an optional function registered via `logger.setErrorTracker(fn)`; tracker throws/rejections are swallowed. No external dependency (R0). `api/_lib/http.js` and all API handlers now use `captureError` instead of `console.error`; uncaught handler errors are caught by the wrapper and returned as a safe `500` with `request_id`.
- **Health (`api/health.js`):** `GET` only (`405` + `Allow: GET` otherwise). Gets deps (config failure → `503`, `configured: false`), probes `admin.from("plans").select("code").limit(1)` with `AbortSignal` + 2,500 ms timeout. Returns `200` `{ ok:true, service:"PhishGuard", configured:true, database:{ ok:true, latency_ms } }`; DB error/rejection/timeout → `503` with safe body; never exposes DB error text or env names. Probe is read-only and works on baseline `001`–`008` and Staging `001`–`010`.
- **Docs/tests:** `docs/OBSERVABILITY.md` contains log schema, PII guarantees, tracker wiring, health contract, Staging-vs-Production variable parity table/checklist, verification record. `api/_lib/observability.test.js` covers logger redaction/fields, default JSON sink, scrubText, request ids, wrapper completion/error handling, tracker robustness, wrapped scan handler success/error, and health 200/DB-error/reject/timeout/abort/config-error/method cases. `npm test` glob picks up all `api/_lib/*.test.js`.

---

## 3. Environment snapshot

| Environment | Ref | Region / Plan | State |
|---|---|---|---|
| **Production** | `vkagegmbvixoxawprfwq` | `eu-west-2` / Free (R0) | **UNTOUCHED.** Baseline `001`–`008` + manual `personal` plan update. `009`–`010` not applied. |
| **Staging** | `ghmjcrqqwhltplqgmjsa` | `eu-west-2` / Free (R0) | `001`–`010` applied, schema verified, synthetic data seeded, live DB tests 5/5 passing. `/api/health` probe verified 200. Auth: `password_min_length=8`, `mailer_autoconfirm=false`, TOTP MFA verified, HIBP off (HTTP 402 Pro-only). |

- **Secrets/credentials:** Staging URL/keys/DB password/Management API PAT live only in gitignored `.env.staging`; Production values live in gitignored `.env.local`; never commit or print them. `tests/db.integration.test.js` and `scripts/seed-staging.mjs` hard-block the Production ref. Logs are scrubbed and tests assert no secret/PII leakage.
- **Staging detailed record:** [`docs/DATABASE.md`](./docs/DATABASE.md) (database/verification evidence), [`docs/OBSERVABILITY.md`](./docs/OBSERVABILITY.md) (observability contract + env parity checklist), and `f542df6`/`550f0d5` entries in [`AI_CHANGELOG.md`](./AI_CHANGELOG.md).
- **Commands:** `npm test` (offline, 47/47), `npm run test:db` (Staging; needs `.env.staging`, 5/5), `npm run build` (passes; chunk warning), `npm run seed:staging` (synthetic only).

---

## 4. Handover checklist for the next AI

Before stopping (including mid-task or blocked):

1. Run `git status --short --branch` and `git log --oneline -5`; never overwrite another agent's unfinished work or the preserved untracked specialist files.
2. Update `TASKS.md` (status/notes) **and** `AI_PROJECT_STATE.md` for any task-state change.
3. Append a milestone entry to `AI_CHANGELOG.md` if the work is significant to another AI (commit, files, tests, discoveries).
4. Update this `HANDOVER.md`: last completed task, current unfinished task, exact stopping point, files changed, latest commit, tests, outstanding errors, next precise action, decisions needed.
5. Run relevant tests (`npm test`, `npm run test:db` if DB/auth touched, `npm run build`); never report skipped tests as passing; never log secrets or PII.
6. Commit completed work atomically formatted as `<gitmoji> PG-###: short description`; never commit directly to `main`; follow the review gates in `AGENTS.md` (PG-004 was committed directly on `develop` per explicit user instruction; future work branches follow `AGENTS.md` unless the user directs otherwise).
7. Leave the working tree clean (or explicitly explain any untracked/uncommitted WIP in this file for the next agent).
