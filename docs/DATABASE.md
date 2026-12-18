# Database Reference (`phishguard`, PostgreSQL 17.12, `eu-west-2`)

> **Project onboarding/state:** start with [`AI_START_HERE.md`](../AI_START_HERE.md) → [`AI_PROJECT_STATE.md`](../AI_PROJECT_STATE.md) → [`AGENTS.md`](../AGENTS.md). This file is the detailed database reference and Staging verification record.

All 20 tables (`19` in `public`, `1` in `private.invitation_tokens`) have Row Level Security (`RLS`) enabled. Browsers use the publishable key + user JWT; sensitive mutations run via `SECURITY DEFINER` RPCs or server-side `service_role`.

## Environments

| Environment | Project ref | Region | Plan | State (as of 2026-12-18) |
|---|---|---|---|---|
| Production | `vkagegmbvixoxawprfwq` | `eu-west-2` | Free (R0) | Untouched: live baseline (`001`–`008`; manual `personal` plan update). `009`–`010` not applied. |
| Staging | `ghmjcrqqwhltplqgmjsa` | `eu-west-2` | Free (R0) | `001`–`010` applied, schema verified, synthetic data seeded, integration tests passing. |

Staging was created on 2026-12-17 (UTC) in the existing `MenuTap` organisation (`oqcnxfqfijdhmiropbnj`) after the unused MenuQR project was deleted. Staging credentials and Management API token live only in the gitignored `.env.staging` file (never commit them).

## Schema & Migrations (`supabase/migrations/`)
- `20261202213450_001_core_tables.sql` – `20261205071612_008_contact_messages.sql`: Exported read-only from live production (`vkagegmbvixoxawprfwq`).
- `20261218001000_009_reconcile_personal_plan.sql`: Idempotently reconciles `002`'s `code = 'pro'` seed to `code = 'personal'`, `name = 'Personal'`, `R50/month`, `300` scans. **Applied and verified on Staging; not applied to Production.**
- `20261218002000_010_security_and_rls_hardening.sql`: Revokes unintended `public`/`anon`/`authenticated` `EXECUTE` on `private.profile_delete_cleanup()` (granted to `service_role`), adds index `subscriptions_provider_customer_idx (billing_provider, external_customer_id) where external_customer_id is not null`, and consolidates duplicate permissive `SELECT` policies on 10 tables into single `OR`-combined policies for `authenticated` while splitting `anon` policies on `plans` and `system_incidents`. Each consolidated policy was reviewed against `004` before applying: identical authorization semantics. **Applied and verified on Staging; not applied to Production.**

## Calling from the App (as `authenticated`)
| Function | Purpose |
|---|---|
| `start_scan(...)` / `get_usage_summary(p_organisation_id)` | Atomic monthly scan allowance check + usage summary |
| `get_my_platform_role()` | Returns role only if active in `platform_admins` **with an `aal2` MFA session** |
| `create_organisation(...)`, `create_invitation(...)`, `accept_invitation(token)`, `revoke_invitation(id)` | Organisation & invitation lifecycle |
| `update_member(...)`, `remove_member(...)`, `leave_organisation(...)` | Organisation membership management |
| `admin_overview()`, `admin_scan_stats(days)`, `admin_set_account_status(...)`, `admin_set_organisation_status(...)` | Platform admin operations (2FA enforced) |

## Server Only (`service_role` only; revoked from `anon`/`authenticated`)
`complete_scan`, `fail_scan`, `store_scan_content`, `private.purge_expired_data()` (daily `pg_cron` job `phishguard-retention` at `00:15 UTC`), `private.profile_delete_cleanup()` (trigger function).

## Plans
- `free`: `R0`, `5` scans/month, `1` seat.
- `personal`: `R50`, `300` scans/month, `1` seat *(live Production DB updated from `pro` on `2026-12-05T19:51:42Z`; fresh databases reconciled by migration `009`)*.
- `team`: inactive/non-public placeholder (`1000` scans/month, `25` seats, `price_cents = null`).

## Retention & Timezone
- Raw content: unused (`scan_contents` kept opt-in, 30 days). Scan previews cleared after 90 days, audit log 365 days, billing events 180 days, contact messages 365 days.
- Monthly periods reset on the 1st of each month in `Africa/Johannesburg` time.

## Staging Verification Results (2026-12-18)
Run against Staging ref `ghmjcrqqwhltplqgmjsa` after applying `001`–`010` in order via the Supabase Management API SQL endpoint:

- [`supabase/verify_schema.sql`](../supabase/verify_schema.sql) passed with no exceptions.
- **Tables / RLS:** all 20 tables exist and have `relrowsecurity = true` (`19` in `public`, `private.invitation_tokens`).
- **Structure:** `65` indexes (including the new `subscriptions_provider_customer_idx`), `25` non-internal triggers (including `auth.users` bootstrap/update triggers), `41` functions (`public` + `private`), `109` constraints, `38` policies.
- **Plans:** `free`, `personal` (`price_cents = 5000`, `monthly_scan_limit = 300`, `name = 'Personal'`), `team` inactive/non-public; legacy `pro` code absent.
- **Settings & flags:** `9` platform settings, `8` feature flags (`billing_enabled = false`, `team_plans = false`, `organisations = true`), `pg_cron` job `phishguard-retention` (`15 0 * * *`) present.
- **No unintended public access:**
  - `anon` can only `SELECT` `plans`, `maintenance_status`, `feature_flags`, `system_incidents` (all with RLS filters).
  - `authenticated` has `SELECT` on the intended app tables, column-limited `UPDATE` on `profiles`/`organisations`/`maintenance_status`/`contact_messages(status)`, `DELETE` on own `scans`, and no table access to `platform_admins`, `scan_contents`, `billing_events`, or `private.invitation_tokens`.
  - `complete_scan`, `fail_scan`, `store_scan_content`, `private.purge_expired_data()`, `private.profile_delete_cleanup()` are not executable by `anon` or `authenticated` (verified with `has_function_privilege`).
  - Only the intended RLS helper functions in `private` are executable by `authenticated` (`is_platform_admin`, `org_role`, `is_org_member`, `is_org_admin`, `shares_org_with`); `anon` has no `USAGE` on schema `private`.
  - All `SECURITY DEFINER` functions set `search_path = ''`.
- **Policies after 010:** every `public` table has at most one permissive `SELECT` policy for `authenticated`; public `plans`/`system_incidents` each have separate `anon` and `authenticated` `SELECT` policies preserving prior visibility rules.
- **Auth settings (Staging):** TOTP MFA enrolled/verified successfully; `mailer_autoconfirm = false` (email confirmation on); `password_min_length = 8`.
- **Remaining free-tier limitation:** HaveIBeenPwned leaked-password protection (`password_hibp_enabled`) returned HTTP `402 entitlement_required` ("available on Pro Plans and up"). It could not be enabled on the R0 Free plan, and Production was not modified.

## Staging Initialization & Verification (Never Run Against Production)
1. Apply `supabase/migrations/20261202213450_001_...` through `supabase/migrations/20261218002000_010_...` to the Staging/local Postgres instance in filename order.
2. Run [`supabase/verify_schema.sql`](../supabase/verify_schema.sql) in the Staging SQL Editor (or via Management API) to assert tables, RLS, `personal` plan, privileges, policies, and cron job.
3. Populate synthetic data: run [`supabase/seed.staging.sql`](../supabase/seed.staging.sql) (system notification + contact messages) and `npm run seed:staging` (Auth users, profile bootstrap, organisation, scans via real RPC pipeline; reads `.env.staging` / `STAGING_SUPABASE_*` and hard-blocks production ref `vkagegmbvixoxawprfwq`).
4. Run `npm run test:db` to execute [`tests/db.integration.test.js`](../tests/db.integration.test.js) against Staging.

### Synthetic Staging Dataset (Post-Seed)
- `2` synthetic Auth users: `alice.staging@example.test`, `bob.staging@example.test` (generated passwords stored only in the Auth system, not in repo docs).
- `2` profiles, `3` subscriptions (2 personal Free + 1 organisation Free), `2` usage periods.
- `1` organisation: **Karoo Primary School (Staging)** owned by Alice, `1` owner membership.
- `3` completed scans + `3` scan reports (personal phishing URL, personal safe SMS, organisation safe URL).
- `1` synthetic system notification, `2` synthetic contact messages (`new`, `read`).
- Zero Production rows copied; all domains use reserved `.test` / `.example` names.

### Integration Test Coverage (`npm run test:db`)
Executed 2026-12-18 against Staging with `STAGING_SUPABASE_*` loaded from `.env.staging`: **5/5 tests passing, 0 skipped**:
1. Plans reconciliation (`free`/`personal` readable, no `pro`), profile bootstrap, non-admin role `null`, `complete_scan` blocked for `authenticated`, 8 parallel `start_scan` calls vs 5-scan quota (exactly 5 succeed, 3 `quota_exceeded`), `complete_scan`, `fail_scan` refund, cross-user scan/report isolation, `deleteUser` personal-scan cleanup.
2. User isolation across profiles (read/update), subscriptions, usage periods, scans (read/delete), scan reports, audit logs; `fail_scan` and `store_scan_content` blocked for `authenticated`.
3. Organisation isolation (cross-tenant reads blocked on organisations, memberships, subscriptions, usage, scans, reports; non-member `start_scan`/`get_usage_summary` rejected), org scan creation/completion/quota increment, org `fail_scan` refund, non-member org update blocked, sole active owner deletion blocked by `membership_guard`.
4. Subscription lookup: `personal` plan readable, bootstrap Free subscription, service-role upgrade to `personal` reflected by `get_usage_summary` (`R50`, `300` scans), lookup by `(billing_provider, external_customer_id)` via index from `010`, cross-user subscription read blocked, cancelled and lapsed-beyond-grace subscriptions fall back to Free.
5. Platform role permissions: active `super_admin` with `aal1` gets `null` and `admin_overview` forbidden; TOTP enroll/challenge/verify produces `aal2` JWT; `get_my_platform_role` returns `super_admin` at `aal2`; `admin_overview`/`admin_scan_stats` work; suspend blocks user `start_scan` (`account_suspended`) and reactivation restores access; deactivating `platform_admins.is_active` revokes role even at `aal2`.

Offline suite `npm test` also passes **47/47** after PG-004 (29 baseline engine/API tests + 18 observability/health tests; no DB required; was 29/29 at the PG-003 milestone).

## Known Follow-ups (Not Blocking Staging)
- Apply migrations `009`–`010` to Production only after an approved, Staging-verified release (per `AGENTS.md`); Production was not touched during this setup.
- HaveIBeenPwned leaked-password protection requires a paid Supabase plan (HTTP 402 on Free); revisit if the organisation upgrades, or document as an accepted R0 risk.
- `scans_delete_own` currently lets a submitting user delete their own organisation-linked scan rows; planned review in `PG-501` before the v2.2 organisation launch.
- `private.effective_plan()` treats `past_due` as immediate downgrade (no grace window) despite `billing_grace_days`; to be addressed with `PG-301` billing webhook state mapping.
- `008` hardcodes the `365 days` contact-message retention inside `private.purge_expired_data()` instead of reading `platform_settings`.
