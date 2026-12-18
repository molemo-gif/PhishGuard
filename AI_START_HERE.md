# PhishGuard — AI Start Here

**Last updated:** 2026-12-19 · **Read this first**, then [`AI_PROJECT_STATE.md`](./AI_PROJECT_STATE.md), then [`AGENTS.md`](./AGENTS.md). Only open detailed docs when the current task needs them.

---

## 1. What PhishGuard is

PhishGuard is a **South Africa–focused SaaS phishing-detection platform** for **individuals and small organisations** (schools, small businesses), priced in **ZAR**. A user submits a URL, SMS/WhatsApp message, or email content and receives a risk-scored report with saved history and monthly scan quotas.

- **v2.0.0 — current baseline:** functional individual prototype (marketing site, Supabase Auth + TOTP MFA, deterministic rule engine, `/api/scan`, basic admin benchmark UI). **Not yet commercially viable or production-hardened.**
- **v2.1 — next release:** hardened detection engine, Auth/MFA fixes, rate limiting/Turnstile/validation/SSRF guards, Paystack ZAR sandbox→live billing, automated tests (commercial individual launch).
- **v2.2 — later release:** multi-tenant Organisations/team dashboard and 2FA-gated Platform Admin console.

---

## 2. Stack & architecture

| Layer | Technology |
|---|---|
| Runtime | Node.js `>= 22`, ESM (`"type": "module"`) |
| Frontend | React `18.3.1`, Vite `6.0.3`, Tailwind CSS `4.2.2`, React Router `7.14.1`, `@supabase/supabase-js` `2.45.0` |
| API | Vercel serverless handlers in `api/`; local Express wrapper on `:3001`, Vite dev server on `:5173` proxying `/api` |
| Database/Auth | Supabase PostgreSQL `17.12`, Auth + TOTP MFA, RLS on all 20 tables, `SECURITY DEFINER` RPCs, `pg_cron` retention |
| Detection | Deterministic rule engine in `engine/analyzer.js` + benchmark runner; **no live intel yet** |
| Payments | Paystack (ZAR) approved; **sandbox/test only, not implemented yet** |

**Single repo / single domain layout:** marketing site `/`, authenticated app `/app/*`, API `/api/*`.

**Core scan flow:** Browser → `POST /api/scan` (Bearer Supabase JWT) → `authenticate()` → validate input → `analyse()` → `userClient.rpc("start_scan")` (atomic DB quota + row lock) → `admin.rpc("complete_scan")` (service role; sanitised previews) → on save failure `admin.rpc("fail_scan", { p_refund: true })`.

---

## 3. Important project locations

| Path | What lives there |
|---|---|
| `src/` | React SPA: `src/marketing/` public pages, `src/pages/auth/` auth pages, `src/pages/` app pages, `src/auth/` AuthProvider + guards, `src/app/` contexts, `src/services/`, `src/utils/` |
| `api/` | Vercel handlers (`scan.js`, `contact.js`, `account-delete.js`, `benchmark.js`, `health.js`) |
| `api/_lib/` | Server helpers (`deps.js`, `http.js`, `scanService.js`, `logger.js`) and mocked unit tests (`api.test.js`, `observability.test.js`) |
| `engine/` | `analyzer.js`, `benchmarkRunner.js`, tests in `engine/test/analyzer.test.js` |
| `supabase/migrations/` | Sequential SQL migrations `001`–`010` (baseline `001`–`008`; Staging-verified `009`–`010`) |
| `supabase/` | `verify_schema.sql`, `seed.staging.sql` |
| `tests/` | `db.integration.test.js` — live Staging PostgreSQL integration suite |
| `scripts/` | `dev.mjs`, `dev-api.mjs`, `seed-staging.mjs`, `scope-figma-css.mjs` |
| `docs/` | `DATABASE.md` (DB reference + staging verification), `OBSERVABILITY.md` (logging/error hook/health contract + Staging-vs-Production env parity checklist), `sample-benchmark.csv` (31 samples) |
| Root docs | `AI_START_HERE.md`, `AI_PROJECT_STATE.md`, `AI_CHANGELOG.md`, `HANDOVER.md`, `AGENTS.md`, `TASKS.md`, `DEVELOPMENT_STATUS.md`, `README.md` |
| Agent definitions | `.opencode/agents/`, `.cursor/rules/`, `.agents/skills/`, `.github/agents/`, `.codex/agents/` |

---

## 4. Git state

- **Active branch:** `develop` (never commit directly to `main`).
- **Latest product commit:** `550f0d5` — `✨ PG-004: add structured API logging, error hook, and DB health probe` (2026-12-19).
- **Current HEAD:** the PG-004 state-doc update commit immediately follows `550f0d5` on `develop`; confirm with `git log --oneline -5`.
- **Previous milestones:** `49942ee` multi-AI handover docs; `f542df6` Staging DB provisioned/migrated/seeded/tested; `88e891f` baseline repo + migrations `001`–`008` (`main`).
- **Remote:** `origin` = `https://github.com/molemo-gif/PhishGuard.git`; `develop` tracks `origin/develop` and `main` tracks `origin/main`. No CI workflow yet (`.github/agents/` exists but `.github/workflows/` does not); `main` protection not verified.
- **Docs gap found during audit:** `phishguard_project_plan.md` is **not present** in the repository or local workspace. Do not invent its contents; ask the user if it is needed.

---

## 5. Environments

| Environment | Project ref | Region | Plan | State (2026-12-18) |
|---|---|---|---|---|
| **Production** | `vkagegmbvixoxawprfwq` | `eu-west-2` | Free (R0) | **UNTOUCHED.** Live baseline `001`–`008`; manual `personal` plan update. `009`–`010` **not applied**. |
| **Staging** | `ghmjcrqqwhltplqgmjsa` | `eu-west-2` | Free (R0) | `001`–`010` applied, `verify_schema.sql` passed, synthetic data seeded, DB integration tests **5/5** passing. |
| Local | — | — | — | `npm run dev` uses `.env.local` (Production values by default); local Postgres/Supabase CLI allowed. |

- **Credentials are never committed or printed:** Production values live in gitignored `.env.local`; Staging credentials/token live only in gitignored `.env.staging`. `.env.example` contains only public placeholders.
- `scripts/seed-staging.mjs` and `tests/db.integration.test.js` read `.env.staging`/`STAGING_SUPABASE_*` and **hard-block the Production ref**.
- Staging Supabase org `oqcnxfqfijdhmiropbnj` (`MenuTap`) is on `tier_free` with the maximum 2 projects occupied (Production + Staging). No Supabase Branching.

---

## 6. Non-negotiable rules

- **Budget strictly R0:** keep the Free plan; no paid services or upgrades.
- **Never modify Production** `vkagegmbvixoxawprfwq`: no DDL, data writes, auth-setting changes, seed or tests against it. All DB work happens on Staging or local.
- **No live payments:** Paystack stays in Test/Sandbox mode; `feature_flags.billing_enabled` stays `false` in Production until explicit user approval.
- **Secrets:** never put service-role keys, DB passwords, PATs, Paystack/Turnstile secrets in tracked files, chat, or logs. Server-only secrets must never use the `VITE_` prefix.
- **Threat-intel policy (B3):** FORBIDDEN — Google Safe Browsing, OpenPhish Community Feed, URLhaus Community API. PERMITTED — RDAP, DNS/SPF/DKIM/DMARC, PhishTank.
- **Legal policy (B4):** keep deferred legal-entity/Information Officer placeholders; never invent registration details.
- **Security:** zero client trust (DB RLS/RPCs enforce roles, quotas, plans, org permissions); never disable RLS or weaken policies to pass a test; admin RPCs require active `platform_admins` + `aal2` MFA.
- **Verification honesty:** run real tests; never report skipped tests as passing. Before adding dependencies or changing scope, follow `AGENTS.md` and `TASKS.md`.
- **Git workflow:** branch from `develop` (`feature/PG-###-slug`, `bugfix/PG-###-slug`, `hotfix/PG-###-slug`); atomic commits `<gitmoji> PG-###: short description`; never commit to `main`; security-sensitive changes need the review gates in `AGENTS.md`.
- **Multi-AI safety:** check `git status` and recent commits before editing; never overwrite another agent's unfinished work; update state docs and `HANDOVER.md` before stopping.

---

## 7. Which documents to read for a task

| If you need to… | Read / use |
|---|---|
| Know current progress, blockers, next task | [`AI_PROJECT_STATE.md`](./AI_PROJECT_STATE.md) (then [`TASKS.md`](./TASKS.md) for acceptance criteria) |
| Know permanent engineering/security/git rules | [`AGENTS.md`](./AGENTS.md) |
| Resume an interrupted session | [`HANDOVER.md`](./HANDOVER.md), then `git status` + `git log -5` |
| Understand historical milestones/decisions | [`AI_CHANGELOG.md`](./AI_CHANGELOG.md), [`DEVELOPMENT_STATUS.md`](./DEVELOPMENT_STATUS.md) for detailed Phase 0/database narrative |
| Work on database schema, RLS, RPCs, seeding, tests | [`docs/DATABASE.md`](./docs/DATABASE.md), `supabase/migrations/`, `supabase/verify_schema.sql`, `supabase/seed.staging.sql`, `scripts/seed-staging.mjs`, `tests/db.integration.test.js` |
| Work on frontend/auth/UI | `src/`, `TASKS.md` (`PG-101`, `PG-303`, `PG-401`, `PG-402`) |
| Work on API/security | `api/`, `TASKS.md` (`PG-102`–`PG-104`), `api/_lib/api.test.js`, `api/_lib/observability.test.js` |
| Work on logging, error tracking, `/api/health`, env parity | [`docs/OBSERVABILITY.md`](./docs/OBSERVABILITY.md), `api/_lib/logger.js`, `api/health.js`, `api/_lib/observability.test.js` |
| Work on detection engine | `engine/`, `docs/sample-benchmark.csv`, `TASKS.md` (`PG-201`–`PG-205`) |
| Work on billing | `TASKS.md` (`PG-301`–`PG-304`), `docs/DATABASE.md` (plans/subscriptions/billing_events), `api/`, `src/pages/BillingPage.jsx` |

### Agent instructions by environment

| Environment | Entry point | Specialist agents | How to access |
|---|---|---|---|
| **OpenCode** | `AGENTS.md` → startup docs | `.opencode/agents/<agent-id>.md` | Automatically reads `AGENTS.md`; use the `subagent` tool/persona name or read the matching `.opencode/agents/<agent-id>.md`. |
| **Cursor AI** | `AGENTS.md` + `.cursor/rules/00-phishguard-handover.mdc` (`alwaysApply: true`) | `.cursor/rules/<agent-id>.mdc` (`alwaysApply: false`) | Cursor loads the always-apply handover rule; for specialist work explicitly reference/attach `@engineering-...` or open the matching `.cursor/rules/<agent-id>.mdc` — **do not assume specialist rules auto-load**. |
| **Google Antigravity** | `AGENTS.md` → startup docs | `.agents/skills/<agent-id>/SKILL.md` | Activate the matching skill by name or explicitly ask it to read `.agents/skills/<agent-id>/SKILL.md`; **do not assume auto-discovery**. |
| GitHub Copilot / Codex (optional) | `AGENTS.md` | `.github/agents/<agent-id>.md` / `.codex/agents/<agent-id>.toml` | Explicitly reference the matching file if the tool supports agent definitions. |

**Fallback:** if a specialist agent is unavailable, still follow `AGENTS.md`, the task acceptance criteria in `TASKS.md`, and the relevant specialist file's instructions directly. The role IDs in `TASKS.md` (Owner / Supporting Agents) map to the filenames above.

---

## 8. Baseline commands

```bash
npm test            # offline engine + mocked API + observability tests (last verified: 47/47, 0 skipped)
npm run build       # Vite production build (passes; existing AdminTestingPage chunk-size warning)
npm run test:db     # live Staging PostgreSQL suite (last verified: 5/5, 0 skipped; needs .env.staging)
npm run seed:staging # synthetic Staging seed (idempotent; hard-blocks Production)
```

**Latest verified task:** `PG-004` (Observability & `/api/health` readiness) complete at `550f0d5`. Next recommended task: `PG-101` (Auth & MFA Defect Fixes).
