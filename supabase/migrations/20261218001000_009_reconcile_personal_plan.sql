-- Migration 009: Reconcile `pro` vs `personal` plan code discrepancy
-- Status: PREPARED FOR STAGING — DO NOT APPLY TO PRODUCTION WITHOUT STAGING VERIFICATION
--
-- Origin:
--   20261202213518_002_helpers_triggers_seed.sql seeded the R50/month individual plan
--   with code = 'pro', name = 'Pro'.
--   On 2026-12-05 19:51:42.442985+00, the live database row (id 39b9c10a-7526-4317-adde-3c64fc3e9423)
--   was updated manually to code = 'personal', name = 'Personal' to match the frontend
--   (src/pages/auth/SignupPage.jsx and src/marketing/sections.jsx).
--
-- Safety:
--   Idempotent across both fresh Staging databases (which start from 002 with 'pro')
--   and the existing Production database (where 'personal' already exists).

do $$
begin
  if exists (select 1 from public.plans where code = 'pro')
     and not exists (select 1 from public.plans where code = 'personal') then
    update public.plans
       set code = 'personal',
           name = 'Personal',
           description = 'R50 per month'
     where code = 'pro';
  elsif not exists (select 1 from public.plans where code = 'personal') then
    insert into public.plans (
      code, name, description, audience, price_cents, currency,
      monthly_scan_limit, max_seats, features, is_active, is_public, sort_order
    ) values (
      'personal', 'Personal', 'R50 per month', 'individual', 5000, 'ZAR', 300, 1,
      '{"scan_types":["email","url","message","sms","whatsapp"],"report_export":true,"org_dashboard":false,"priority_analysis":true}'::jsonb,
      true, true, 10
    );
  end if;
end $$;
