# PhishGuard — AI Development Changelog

Chronological log (oldest → newest) of milestones another AI needs to know: what changed, why, which commit, tests, and important discoveries. Do **not** log every minor edit. Append new entries at the bottom; use the commit hash of the change (or a `git log` reference for the commit that introduces an entry about itself).

---

## 2026-12-17 — Baseline repository initialized (v2.0.0 prototype + migrations 001–008)

- **AI/agent responsible:** Not recorded in commit metadata (initial baseline setup; commit author `molemo-gif`).
- **Git commit:** `88e891f` — `🔧 PG-001: initialize baseline repo and export supabase migrations 001-008`
- **What changed:** Committed the v2.0.0 PhishGuard codebase: React/Vite SPA (`src/`), Vercel API handlers (`api/`), deterministic engine (`engine/`), local scripts, exported baseline Supabase migrations `001`–`008`, benchmark sample CSV, root README/config, and specialist agent definitions for OpenCode (`.opencode/agents`), Antigravity (`.agents/skills`), Cursor (`.cursor/rules`), GitHub Copilot (`.github/agents`) and Codex (`.codex/agents`).
- **Files affected:** 471 files added (see `git show --stat 88e891f`), including `supabase/migrations/20261202213450_001_core_tables.sql` through `20261205071612_008_contact_messages.sql`.
- **Tests performed:** Not recorded for this commit. Current baseline offline suite (`npm test`) passes **29/29** (engine + mocked API).
- **Important discoveries / context:** Baseline is a functional individual prototype, not production-hardened or commercially launched. Production Supabase (`vkagegmbvixoxawprfwq`, `eu-west-2`) already holds `001`–`008` plus a manual `personal` plan update from `2026-12-05`. No Git remote exists.

---

## 2026-12-18 — Handover seed documentation for OpenCode

- **AI/agent responsible:** Not explicitly recorded in commit metadata (commit prepared handover docs for OpenCode).
- **Git commit:** `f1aedc9` — `📚 PG-001: add AGENTS.md, DEVELOPMENT_STATUS.md, TASKS.md for OpenCode handover`
- **What changed:** Added `AGENTS.md` (engineering/security/git rules), `DEVELOPMENT_STATUS.md` (Phase 0/database narrative, B1–B5 decisions), and `TASKS.md` (PG-001–PG-602 backlog with owners, dependencies, acceptance criteria); also added finance-bookkeeper agent definitions.
- **Files affected:** `AGENTS.md`, `DEVELOPMENT_STATUS.md`, `TASKS.md`, `.agents/skills/finance-bookkeeper-controller/SKILL.md`, `.opencode/agents/finance-bookkeeper-controller.md` (and related agent files).
- **Tests performed:** Documentation only; no runtime changes.
- **Important discoveries:** Established locked stakeholder decisions B1–B5: Paystack ZAR sandbox-only, R0 budget/Staging protection, threat-intel licensing allow/deny list, deferred legal details, and v2.1 → v2.2 release phasing.

---

## 2026-12-18 — Migrations 009–010, staging seed and initial DB test harness prepared

- **AI/agent responsible:** Antigravity (identified in prior handover context).
- **Git commit:** `48c9821` — `🗄️ PG-002: prepare migrations 009-010, staging seed, and db integration tests`
- **What changed:** Added migration `009` (idempotent `pro` → `personal` plan reconciliation), migration `010` (security/RLS hardening: revoke `private.profile_delete_cleanup()` from `anon`/`authenticated`, add `subscriptions_provider_customer_idx`, consolidate duplicate permissive `SELECT` policies on 10 tables), `supabase/verify_schema.sql` (assertions), `supabase/seed.staging.sql`, `scripts/seed-staging.mjs`, `tests/db.integration.test.js` (initial 1-test harness) and npm scripts `test:db`/`seed:staging`; updated `AGENTS.md`, `DEVELOPMENT_STATUS.md`, `TASKS.md`, `docs/DATABASE.md`.
- **Files affected:** `supabase/migrations/20261218001000_009_reconcile_personal_plan.sql`, `supabase/migrations/20261218002000_010_security_and_rls_hardening.sql`, `supabase/verify_schema.sql`, `supabase/seed.staging.sql`, `scripts/seed-staging.mjs`, `tests/db.integration.test.js`, `package.json`, plus docs.
- **Tests performed:** Not run against live Staging at this commit (no Staging target existed yet); prepared for verification once provisioned.
- **Important discoveries:** `002` seeded the paid plan as `code = 'pro'` while Production was manually renamed to `personal` (frontend expects `personal`). Before `010`, `private.profile_delete_cleanup()` was executable by `anon` and `authenticated`; 10 tables had 2–3 duplicate permissive `SELECT` policies for `authenticated`.

---

## 2026-12-18 — Staging provisioned; migrations 001–010 applied, verified, seeded and integration-tested

- **AI/agent responsible:** OpenCode.
- **Git commit:** `f542df6` — `🗄️ PG-002/PG-003: provision staging DB, apply 001-010, seed and expand DB tests`
- **What changed:**
  - Confirmed MenuQR (`azkrnnkffiotncpygvna`) was deleted, freeing the second Free-tier slot in org `oqcnxfqfijdhmiropbnj` (`MenuTap`, `tier_free`).
  - Created Free-tier Staging project `phishguard-staging` — ref **`ghmjcrqqwhltplqgmjsa`**, region **`eu-west-2`**, Postgres `17.12`, status `ACTIVE_HEALTHY`; stored URL/keys/password/PAT only in gitignored `.env.staging`.
  - Applied migrations `001`–`008`, inspected `010` against `004` policy semantics, then applied `009` and `010` to Staging with zero errors. **Production `vkagegmbvixoxawprfwq` was never modified.**
  - Ran `supabase/verify_schema.sql` (passed) plus deep catalog/privilege checks: 20 RLS tables, 65 indexes, 25 triggers, 41 functions, 109 constraints, 38 policies; plans `free`/`personal`/`team`, no `pro`; server-only RPCs/trigger revoked from clients; all `SECURITY DEFINER` functions set `search_path = ''`.
  - Configured Staging Auth: `password_min_length = 8`, `mailer_autoconfirm = false`; TOTP MFA verified. HIBP enablement failed with HTTP `402 entitlement_required` (Pro-only).
  - Ran `npm run seed:staging` and `supabase/seed.staging.sql` to load synthetic data (2 Auth users, Karoo Primary School (Staging) org, 3 scans/reports, subscriptions, usage, 1 notification, 2 contact messages). Zero Production data copied.
  - Expanded `tests/db.integration.test.js` from 1 to **5 tests** covering isolation, quota/concurrency, refunds, org lifecycle, subscription lookup/fallback, deletion cleanup, sole-owner guard, and `aal2` platform admin MFA.
  - Created `HANDOVER.md` (staging database record) and updated `AGENTS.md`, `DEVELOPMENT_STATUS.md`, `TASKS.md`, `docs/DATABASE.md`.
- **Files affected:** `AGENTS.md`, `DEVELOPMENT_STATUS.md`, `HANDOVER.md` (new), `TASKS.md`, `docs/DATABASE.md`, `tests/db.integration.test.js`.
- **Tests performed:** `npm test` **29/29 pass, 0 skipped**; `npm run test:db` **5/5 pass, 0 skipped** (~27s) against Staging; `verify_schema.sql` passed. Synthetic seed counts confirmed clean after tests.
- **Important discoveries:**
  - `010` policy consolidation preserved original `004` authorization semantics; separate `anon`/`authenticated` policies retained on `plans`/`system_incidents`.
  - `get_my_platform_role()` / admin RPCs require an active `platform_admins` row **and** an `aal2` session; TOTP enroll/challenge/verify works against Staging.
  - `private.effective_plan()` treats `past_due` as immediate downgrade despite `billing_grace_days` — tracked for `PG-301`.
  - `scans_delete_own` allows deleting own organisation-linked scans — tracked for `PG-501`.
  - `008` hardcodes contact-message retention (`365 days`) inside `private.purge_expired_data()` instead of reading `platform_settings`.
  - HIBP is Pro-only on Supabase (HTTP 402), a documented R0 limitation.

---

## 2026-12-18 — Token-efficient multi-AI handover documentation system created

- **AI/agent responsible:** OpenCode.
- **Git commit:** The documentation-handover commit on `develop` immediately following `f542df6` (retrieve with `git log --oneline --reverse f542df6..develop -- AI_CHANGELOG.md`; the first entry is this commit).
- **What changed:**
  - Added `AI_START_HERE.md` (concise orientation, stack, locations, environments, rules, docs map), `AI_PROJECT_STATE.md` (central progress/state source: tasks, bugs, DB/engine/payments/security/infrastructure status, decisions, blockers, next task) and this `AI_CHANGELOG.md`.
  - Rewrote `HANDOVER.md` into the live per-session handover document (last completed task, unfinished task, stopping point, files changed, commit, tests, errors, next action, user decisions) with a staging snapshot summary.
  - Updated `AGENTS.md`: added the 10 token-efficiency/startup/handover rules; documented OpenCode, Cursor AI, Antigravity (and optional GitHub Copilot/Codex) agent access; fixed stale Staging slot/MenuQR note, sample CSV count (31 rows), staging-first rules and completed `PG-003` test status.
  - Added `.cursor/rules/00-phishguard-handover.mdc` (`alwaysApply: true`) pointing Cursor at startup docs and requiring explicit specialist rule references.
  - Aligned headers/links in `TASKS.md`, `DEVELOPMENT_STATUS.md`, the `docs/DATABASE.md` onboarding note, and added an AI/contributor onboarding pointer to `README.md`.
  - Audited all docs for secrets; no credentials added. No application runtime code (`src/`, `api/`, `engine/`, migrations) changed.
- **Files affected:** `AI_START_HERE.md` (new), `AI_PROJECT_STATE.md` (new), `AI_CHANGELOG.md` (new), `HANDOVER.md`, `AGENTS.md`, `TASKS.md`, `DEVELOPMENT_STATUS.md`, `docs/DATABASE.md`, `README.md`, `.cursor/rules/00-phishguard-handover.mdc` (new).
- **Tests performed:** Re-ran `npm test` (**29/29 pass, 0 skipped**), `npm run test:db` against Staging (**5/5 pass, 0 skipped**), and `npm run build` (**passes**; existing `AdminTestingPage` chunk 1,053.49 kB > 700 kB warning). Verified Git status/commits and checked tracked docs for secrets.
- **Important discoveries:**
  - `phishguard_project_plan.md` is not present anywhere in the repo or local workspace; noted as a gap rather than invented.
  - `docs/sample-benchmark.csv` has **31 data rows** (13 URL, 12 SMS, 6 email), not 35 as previously stated in `AGENTS.md`; still well below the 600-row `PG-204` target.
  - `AGENTS.md` still named deleted MenuQR `azkrnnkffiotncpygvna` as occupying a Supabase slot; corrected to Production `vkagegmbvixoxawprfwq` + Staging `ghmjcrqqwhltplqgmjsa`.
  - `npm run build` emits an existing chunk-size warning because `AdminTestingPage` is 1,053.49 kB; tracked by `PG-303`.
