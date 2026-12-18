# PhishGuard — Observability & Environment Parity (PG-004)

**Last verified:** 2026-12-19 · **Scope:** API runtime logging, error-tracking hook, `/api/health` readiness probe, and Staging-vs-Production environment parity checklist.

---

## 1. Structured request logging (`api/_lib/logger.js`)

Every deployed API handler (`scan`, `contact`, `account-delete`, `benchmark`, `health`) is wrapped with `withRequestLogging(handler, route)`. Each completed request writes **one JSON object as a single log line**:

- `info` events go to **stdout** via `console.log`.
- `warn`/`error` events go to **stderr** via `console.error`.
- Lines are Vercel-log-drain friendly (one JSON object per line, no pretty-printing).

Example `request.completed` line:

```json
{"time":"2026-12-19T10:00:00.000Z","level":"info","service":"phishguard","env":"preview","event":"request.completed","request_id":"6f1c0e0a-6e8f-4a1d-9d0f-2b1b8a7c9d11","route":"/api/scan","method":"POST","path":"/api/scan","status":200,"duration_ms":42.5}
```

| Field | Meaning |
|---|---|
| `time` | ISO-8601 UTC timestamp |
| `level` | `info`, `warn`, or `error` |
| `service` | Always `phishguard` |
| `env` | Deployment environment from `VERCEL_ENV` (fallback `NODE_ENV`, then `development`) — `production`, `preview`, or `development` |
| `event` | Stable event name (e.g. `request.completed`, `request.unhandled_error`, `scan.complete_scan_failed`, `health.database_probe_failed`) |
| `request_id` | Correlation id: safe inbound `X-Request-Id` (`^[A-Za-z0-9_-]{8,64}$`) or a generated UUID; also returned as the `X-Request-Id` response header |
| `route` | Fixed handler route from code (e.g. `/api/scan`) for stable cardinality |
| `method` | Upper-case HTTP method (`GET`, `POST`, …) |
| `path` | Request path only — query strings and fragments are stripped |
| `status` | HTTP response status code |
| `duration_ms` | Request duration in milliseconds |
| `error_name`, `error_code`, `error_message` | Present on error events only; message is scrubbed and truncated |
| Event-specific fields | E.g. `timeout_ms`, `latency_ms` on health failures, `error_code` from database errors |

### PII-free guarantees

Request logs **never** contain request/response bodies, `Authorization`/`Cookie` headers, IP addresses, user agents, query strings, emails, raw scan messages/URLs, subjects, recipients, user ids, tokens, or stack traces. Defense in depth in `logger.js`:

- `withRequestLogging` only records method, path (query-free), route, status, duration, and correlation id.
- `sanitizeFields` drops forbidden/unknown-shaped fields and only accepts short primitive values.
- `scrubText` redacts emails, `Bearer`/`Basic` credentials, `token=`/`secret=`/`password=` style values, JWT-shaped strings, Supabase/Paystack key prefixes, URL query strings, and runs of 6+ digits before any free text is logged.
- Database/provider errors are reduced to `error_name`, `error_code`, and a scrubbed, truncated `error_message` (no `details`, `hint`, or raw row payloads).

### Adding logging to a new API route

```js
import { captureError, withRequestLogging } from "./_lib/logger.js";

export function makeMyHandler(getDeps) { /* ... */ }
export default withRequestLogging(makeMyHandler(), "/api/my-route");
```

Use `captureError(error, { event: "my_route.failed" })` instead of `console.error` for handled failures. Unhandled throws inside a wrapped handler are caught, captured, logged, and converted to a safe `500` JSON response.

---

## 2. Error-tracking hook

`captureError(error, fields)` does two things:

1. Emits a structured `level: "error"` JSON log record (always on, no external service or paid plan required).
2. If a tracker is registered with `logger.setErrorTracker(fn)`, forwards a **sanitized payload** to `fn(payload)` (`event`, `timestamp`, `service`, `env`, correlation fields when inside a request, plus scrubbed `error_name`/`error_code`/`error_message` and allowed primitive fields). Tracker exceptions and rejected promises are swallowed so logging/tracking can never break a request.

Current error hook points: `api.database_error` (unexpected DB errors), `request.unhandled_error`, `scan.config_error`, `scan.engine_error`, `scan.complete_scan_failed`, `scan.fail_scan_failed`, `contact.config_error`, `contact.insert_failed`, `account_delete.config_error`, `account_delete.owner_lookup_failed`, `account_delete.delete_user_failed`, `benchmark.config_error`, `benchmark.run_failed`, `health.config_error`, `health.database_probe_failed`.

No third-party SDK is installed (R0 budget). To add one later (e.g. Sentry/Logtail/Honeycomb), register it once in a module imported by the API handlers:

```js
import { logger } from "./api/_lib/logger.js";
logger.setErrorTracker((payload) => myTracker.capture(payload));
```

Prefer the sanitized payload; do not re-attach raw request bodies, tokens, or emails in the tracker. `logger.setSink(fn)` can likewise redirect structured records (used by tests; the default sink writes JSON lines to stdout/stderr).

---

## 3. `/api/health` readiness contract (`api/health.js`)

`GET /api/health` performs a **real lightweight database probe** against the configured Supabase project: `admin.from("plans").select("code").limit(1)` with an abort signal and a **2,500 ms** timeout (`DB_PROBE_TIMEOUT_MS`). The timeout is bounded so an unreachable database fails fast, while tolerating ~0.8–1.7 s cold PostgREST connections seen from local Staging verification.

| Condition | HTTP | Body |
|---|---|---|
| Database reachable | `200` | `{ "ok": true, "service": "PhishGuard", "configured": true, "database": { "ok": true, "latency_ms": <number> } }` |
| Database query error, thrown error, or timeout | `503` | `{ "ok": false, "service": "PhishGuard", "configured": true, "database": { "ok": false, "latency_ms": <number> } }` |
| Required server configuration missing / deps cannot be built | `503` | `{ "ok": false, "service": "PhishGuard", "configured": false, "database": { "ok": false, "latency_ms": null } }` |
| Non-`GET` method | `405` | `{ "ok": false, "error": "Method not allowed." }` + `Allow: GET` |

- Responses set `Cache-Control: no-store`; wrapped requests also set `X-Request-Id`.
- Client-facing bodies never include database error messages, env var names, project refs, or secrets; failures are captured via `captureError` for operators.
- `configured` now means server dependencies resolved successfully (not merely that env vars are non-empty). Uptime monitors should alert on non-`200` or `body.database.ok !== true`.
- Probe read is safe against both baseline `001`–`008` and Staging `001`–`010` (the `plans` table exists in both). It does not mutate data.
- Manual check: `curl -i https://<deployment-host>/api/health`

**Verification 2026-12-19 (local, against Staging `ghmjcrqqwhltplqgmjsa` only):** probe returned HTTP `200` with `database.ok: true`; warm probes ~200–228 ms, cold Node process ~835 ms–1,692 ms; Production `vkagegmbvixoxawprfwq` was not contacted.

---

## 4. Staging vs Production environment parity checklist

**Rule:** Vercel **Preview** must point exclusively at **Staging** Supabase `ghmjcrqqwhltplqgmjsa`; Vercel **Production** must point exclusively at **Production** Supabase `vkagegmbvixoxawprfwq`. Never mix scopes; never put server-only secrets behind `VITE_`. Both projects are `eu-west-2` / Free (R0). `.env.local` and `.env.staging` are gitignored; only `.env.example` placeholders are tracked.

| Variable | Scope | Vercel Preview target | Vercel Production target | Notes / current repo state |
|---|---|---|---|---|
| `VITE_SUPABASE_URL` | Browser (public) | Staging `https://ghmjcrqqwhltplqgmjsa.supabase.co` | Production `https://vkagegmbvixoxawprfwq.supabase.co` | `vercel.json` CSP `connect-src` currently hardcodes Production Supabase only — **PG-103** must parameterize CSP per environment |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Browser (public) | Staging publishable/anon key | Production publishable/anon key | Source from Supabase dashboard; do not commit new values |
| `SUPABASE_URL` | Server config | Staging URL | Production URL | Same project as `VITE_SUPABASE_URL` per scope |
| `SUPABASE_ANON_KEY` | Server config | Staging anon/publishable key | Production anon/publishable key | Used for user-scoped JWT client |
| `SUPABASE_SERVICE_ROLE_KEY` | **Server-only secret** | Staging secret key | Production secret key | Never `VITE_`; never logged/committed; used by admin/service ops |
| `PAYSTACK_SECRET_KEY`, `PAYSTACK_PUBLIC_KEY`, `PAYSTACK_PERSONAL_PLAN_CODE` | Server/browser (Phase 3) | **Not configured yet** — sandbox `sk_test_*` only when provided | **Not configured / must remain test-only** until explicit go-live approval | `billing_enabled = false`; no live payments approved (B1) |
| `VITE_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | Browser / server secret (Phase 1) | Not configured yet (`PG-102`) | Not configured yet | Free Turnstile test keys pending user decision |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Server secret (Phase 1) | Not configured yet (`PG-102`) | Not configured yet | Backing-store decision pending (Upstash vs Supabase table) |
| `ENGINE_LIVE_INTEL` | Server flag (Phase 2) | Unset/false until `PG-203` | Unset/false | No live intel network calls in baseline |
| `VERCEL_ENV` | Platform automatic | `preview` | `production` | Logged as `env` in structured records; never set manually |

**Parity verification checklist (complete in Vercel dashboard / release process):**

- [ ] Vercel project linked and Preview env vars contain **only** Staging values; Production env vars contain **only** Production values (no copied Staging keys in Production scope or vice versa).
- [ ] `SUPABASE_SERVICE_ROLE_KEY` is marked server-only in both scopes and none of the server-only variables has a `VITE_` prefix (`git grep -n "VITE_SUPABASE_SERVICE_ROLE_KEY\\|VITE_PAYSTACK_SECRET\\|VITE_TURNSTILE_SECRET"` returns nothing).
- [ ] Preview `GET /api/health` returns `200` with `configured: true` and `database.ok: true` against Staging; a Preview request log shows `env: "preview"` and includes `X-Request-Id`.
- [ ] Production `GET /api/health` returns `200` with `database.ok: true` only after the approved release; no ad-hoc Production DB/auth changes (Production untouched as of 2026-12-19; `009`–`010` await release approval).
- [ ] CSP `connect-src` matches the environment's Supabase (and later Paystack/Turnstile) origins — currently static Production-only in `vercel.json`, tracked by `PG-103`.
- [ ] `feature_flags.billing_enabled` remains `false` in Staging and Production until explicit go-live approval.
- [ ] Staging Auth settings (`password_min_length=8`, `mailer_autoconfirm=false`, TOTP MFA verified, HIBP off due to Free HTTP 402) are reviewed against Production during release approval; HIBP remains a documented R0 limitation.
- [ ] Local `.env.local` / `.env.staging` remain gitignored; `scripts/seed-staging.mjs` and `tests/db.integration.test.js` continue to hard-block Production `vkagegmbvixoxawprfwq`.
- [ ] Log/monitor pipeline consumes JSON lines from Preview and Production without capturing request bodies or secrets; alert on `status >= 500`, `health.database_probe_failed`, and repeated `request.unhandled_error`.

**Current gaps (tracked, not hidden):** Vercel project/scope configuration is not stored in this repo and could not be verified from local files; CSP is not yet environment-aware (`PG-103`); CI/ESLint/Prettier and `main` protection remain `PG-001`; no third-party error-tracking SaaS is configured under R0.

---

## 5. Verification record (2026-12-19)

| Check | Result |
|---|---|
| `npm test` | **47/47 passing, 0 skipped** (29 baseline + 18 new observability/logger/error-hook/health tests) |
| `npm run test:db` (Staging `ghmjcrqqwhltplqgmjsa`) | **5/5 passing, 0 skipped** (~29s); Production untouched |
| `npm run build` | **Passes**; existing `AdminTestingPage` chunk warning (1,053.49 kB > 700 kB, tracked by `PG-303`) |
| Real Staging health probe (local `buildDeps` with gitignored `.env.staging`; Production blocked/not contacted) | HTTP **200**, `configured: true`, `database.ok: true`; warm ~200–228 ms, cold ~835–1,692 ms |
| Source scan for leaked logging | All API handlers go through `captureError`/`withRequestLogging`; no request bodies, auth headers, emails, tokens, or query strings are logged; tests assert scrubbing |
