-- Read-only Staging / Post-Migration Schema Verification Script
-- Run against a Staging or Local Supabase database after applying migrations 001-010.
-- Every assertion raises an exception if the database does not match the expected baseline.

do $$
declare
  v_count integer;
  v_missing text[];
begin
  -- 1. Verify all 20 tables exist with RLS enabled
  select array_agg(t) into v_missing
  from unnest(array[
    'public.profiles', 'public.plans', 'public.organisations', 'public.organisation_invitations',
    'private.invitation_tokens', 'public.organisation_memberships', 'public.subscriptions',
    'public.usage_periods', 'public.scans', 'public.scan_contents', 'public.scan_reports',
    'public.audit_logs', 'public.platform_admins', 'public.platform_settings',
    'public.maintenance_status', 'public.feature_flags', 'public.system_incidents',
    'public.system_notifications', 'public.billing_events', 'public.contact_messages'
  ]) as t
  where not exists (
    select 1
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname || '.' || c.relname = t
      and c.relkind = 'r'
      and c.relrowsecurity = true
  );
  if v_missing is not null then
    raise exception 'Missing tables or RLS disabled: %', v_missing;
  end if;

  -- 2. Verify plans reconciliation (009): 'personal' exists, 'pro' does not
  if not exists (select 1 from public.plans where code = 'personal' and price_cents = 5000 and monthly_scan_limit = 300) then
    raise exception 'Expected public.plans row for code=personal (R50 / 300 scans) is missing or mismatched.';
  end if;
  if exists (select 1 from public.plans where code = 'pro') then
    raise exception 'Legacy plan code=pro still exists; migration 009 has not reconciled it.';
  end if;

  -- 3. Verify baseline feature flags and settings
  select count(*) into v_count from public.feature_flags;
  if v_count < 8 then
    raise exception 'Expected at least 8 feature_flags rows, found %', v_count;
  end if;
  select count(*) into v_count from public.platform_settings;
  if v_count < 9 then
    raise exception 'Expected at least 9 platform_settings rows, found %', v_count;
  end if;

  -- 4. Verify private.profile_delete_cleanup is locked down (010)
  if has_function_privilege('anon', 'private.profile_delete_cleanup()', 'EXECUTE')
     or has_function_privilege('authenticated', 'private.profile_delete_cleanup()', 'EXECUTE') then
    raise exception 'private.profile_delete_cleanup() is still executable by anon/authenticated (apply 010).';
  end if;

  -- 5. Verify no duplicate permissive SELECT policies remain for authenticated (010)
  select count(*) into v_count
  from (
    select schemaname, tablename
    from pg_policies
    where schemaname = 'public'
      and cmd = 'SELECT'
      and permissive = 'PERMISSIVE'
      and 'authenticated' = any(roles)
    group by schemaname, tablename
    having count(*) > 1
  ) dupes;
  if v_count > 0 then
    raise exception 'Found % tables with multiple permissive SELECT policies for authenticated (apply 010).', v_count;
  end if;

  -- 6. Verify retention cron job exists
  if not exists (select 1 from cron.job where jobname = 'phishguard-retention') then
    raise exception 'pg_cron job phishguard-retention is missing.';
  end if;

  raise notice 'Schema verification PASSED: 20 RLS tables, personal plan reconciled, privileges and policies clean.';
end $$;
