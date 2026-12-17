# Database Reference (`phishguard`, PostgreSQL 17.12, `eu-west-2`)

All 20 tables (`19` in `public`, `1` in `private.invitation_tokens`) have Row Level Security (`RLS`) enabled. Browsers use the publishable key + user JWT; sensitive mutations run via `SECURITY DEFINER` RPCs or server-side `service_role`.

## Schema & Migrations (`supabase/migrations/`)
- `001_core_tables.sql` – `008_contact_messages.sql`: Exported read-only from live production (`vkagegmbvixoxawprfwq`).
- `009_reconcile_personal_plan.sql` *(Prepared for Staging, unapplied)*: Idempotently reconciles `002`'s `code = 'pro'` seed to match live `code = 'personal'` (`R50/month`, `300` scans).
- `010_security_and_rls_hardening.sql` *(Prepared for Staging, untested)*: Revokes unintended `anon`/`authenticated` `EXECUTE` on `private.profile_delete_cleanup()`, adds `subscriptions_provider_customer_idx`, and consolidates 10 tables with duplicate permissive `SELECT` policies.

## Calling from the App (as `authenticated`)
| Function | Purpose |
|---|---|
| `start_scan(...)` / `get_usage_summary(p_organisation_id)` | Atomic monthly scan allowance check + usage summary |
| `get_my_platform_role()` | Returns role only if active in `platform_admins` **with an `aal2` MFA session** |
| `create_organisation(...)`, `create_invitation(...)`, `accept_invitation(token)`, `revoke_invitation(id)` | Organisation & invitation lifecycle |
| `update_member(...)`, `remove_member(...)`, `leave_organisation(...)` | Organisation membership management |
| `admin_overview()`, `admin_scan_stats(days)`, `admin_set_account_status(...)`, `admin_set_organisation_status(...)` | Platform admin operations (2FA enforced) |

## Server Only (`service_role` only; revoked from `anon`/`authenticated`)
`complete_scan`, `fail_scan`, `store_scan_content`, `private.purge_expired_data()` (daily `pg_cron` job `phishguard-retention` at `00:15 UTC`).

## Plans
- `free`: `R0`, `5` scans/month, `1` seat.
- `personal`: `R50`, `300` scans/month, `1` seat *(live DB updated from `pro` on `2026-12-05T19:51:42Z`; reconciled in migration `009`)*.
- `team`: inactive/non-public placeholder (`1000` scans/month, `25` seats, `price_cents = null`).

## Retention & Timezone
- Raw content: unused (`scan_contents` kept opt-in, 30 days). Scan previews cleared after 90 days, audit log 365 days, billing events 180 days, contact messages 365 days.
- Monthly periods reset on the 1st of each month in `Africa/Johannesburg` time.

## Staging Initialization & Verification (Never Run Against Production)
1. Apply `supabase/migrations/20261202213450_001_...` through `20261218002000_010_...` to a Staging/local Postgres instance.
2. Run [`supabase/verify_schema.sql`](../supabase/verify_schema.sql) in Staging SQL Editor to assert tables, RLS, `personal` plan, privileges, policies, and cron job.
3. Optional synthetic data: run [`supabase/seed.staging.sql`](../supabase/seed.staging.sql) and `npm run seed:staging` (uses `.env.staging` / `STAGING_SUPABASE_*` and hard-blocks production ref `vkagegmbvixoxawprfwq`).
4. Run `npm run test:db` to execute [`tests/db.integration.test.js`](../tests/db.integration.test.js).
