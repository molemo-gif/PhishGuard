# Database quick reference (Supabase project `phishguard`, region eu-west-2)

All tables have Row Level Security on. Browsers use the publishable key + the user's session; nothing writes
sensitive tables directly. Functions are the only way to change plans, usage, memberships and scans.

## Calling from the app (as the signed-in user)
| Function | Purpose |
|---|---|
| `get_usage_summary(p_organisation_id)` | plan, limit, used, remaining, reset date, entitlements |
| `get_my_platform_role()` | `null` unless platform admin **with a 2FA session** |
| `create_organisation(...)`, `create_invitation(...)`, `accept_invitation(token)`, `revoke_invitation(id)` | organisations |
| `update_member(...)`, `remove_member(...)`, `leave_organisation(...)` | membership management |
| `admin_overview()`, `admin_scan_stats(days)`, `admin_set_account_status(...)`, `admin_set_organisation_status(...)` | platform admin |

## Server only (service role; granted to nobody else)
`complete_scan`, `fail_scan`, `store_scan_content`, `private.purge_expired_data()` (runs daily via pg_cron).

## Plans
`free` (R0, 5 scans/month) · `personal` (R50, 300 scans/month, placeholder allowance) · `team` (inactive placeholder).
Change a limit/price with a normal `update public.plans ...` (or the admin dashboard later).

## Retention
Raw content: never stored by the app (`scan_contents` exists but is unused). Scan previews cleared after 90 days,
audit log 12 months, contact messages 12 months, billing webhooks 6 months. Tunable in `platform_settings`.

## Months
Allowances reset on the 1st of each month, Africa/Johannesburg time.
