-- Migration 010: Database security & RLS performance hardening
-- Status: PREPARED FOR STAGING — UNTESTED — DO NOT APPLY TO PRODUCTION BEFORE STAGING TESTS PASS
--
-- Addresses verified findings from the Phase 0 audit of migrations 001-008 + Supabase Advisors:
--   1. Revoke unintended PUBLIC/anon/authenticated EXECUTE privilege on private.profile_delete_cleanup()
--      introduced when 006 ran after 004.
--   2. Add partial index on subscriptions(billing_provider, external_customer_id) for Paystack
--      customer/webhook lookups (PG-301).
--   3. Consolidate 10 tables flagged with `multiple_permissive_policies` for `authenticated` SELECT
--      into single OR-combined policies per role while preserving exact authorization semantics.

-- 1. Lock down trigger function execution privileges
revoke execute on function private.profile_delete_cleanup() from public, anon, authenticated;
grant execute on function private.profile_delete_cleanup() to service_role;

-- 2. Paystack / external customer lookup index
create index if not exists subscriptions_provider_customer_idx
  on public.subscriptions (billing_provider, external_customer_id)
  where external_customer_id is not null;

-- 3. Consolidate duplicate permissive SELECT policies

-- audit_logs
drop policy if exists audit_select_own_security on public.audit_logs;
drop policy if exists audit_select_org_admin on public.audit_logs;
drop policy if exists audit_select_platform_admin on public.audit_logs;
create policy audit_select_authenticated on public.audit_logs
  for select to authenticated
  using (
    (actor_user_id = (select auth.uid()) and category in ('security', 'user_activity'))
    or (organisation_id is not null and category in ('organisation_admin', 'membership', 'billing') and private.is_org_admin(organisation_id))
    or private.is_platform_admin()
  );

-- organisation_invitations
drop policy if exists invitations_select on public.organisation_invitations;
drop policy if exists invitations_select_platform_admin on public.organisation_invitations;
create policy invitations_select_authenticated on public.organisation_invitations
  for select to authenticated
  using (
    private.is_org_admin(organisation_id)
    or (invited_by = (select auth.uid()) and private.is_org_member(organisation_id))
    or private.is_platform_admin()
  );

-- organisation_memberships
drop policy if exists memberships_select on public.organisation_memberships;
drop policy if exists memberships_select_platform_admin on public.organisation_memberships;
create policy memberships_select_authenticated on public.organisation_memberships
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or private.is_org_member(organisation_id)
    or private.is_platform_admin()
  );

-- organisations
drop policy if exists organisations_select_member on public.organisations;
drop policy if exists organisations_select_platform_admin on public.organisations;
create policy organisations_select_authenticated on public.organisations
  for select to authenticated
  using (
    private.is_org_member(id)
    or private.is_platform_admin()
  );

-- plans (split anon vs authenticated so authenticated has a single permissive SELECT policy)
drop policy if exists plans_select_public on public.plans;
drop policy if exists plans_select_platform_admin on public.plans;
create policy plans_select_anon on public.plans
  for select to anon
  using (is_active and is_public);
create policy plans_select_authenticated on public.plans
  for select to authenticated
  using ((is_active and is_public) or private.is_platform_admin());

-- profiles
drop policy if exists profiles_select_own on public.profiles;
drop policy if exists profiles_select_org_peers on public.profiles;
drop policy if exists profiles_select_platform_admin on public.profiles;
create policy profiles_select_authenticated on public.profiles
  for select to authenticated
  using (
    id = (select auth.uid())
    or private.shares_org_with(id)
    or private.is_platform_admin()
  );

-- subscriptions
drop policy if exists subscriptions_select on public.subscriptions;
drop policy if exists subscriptions_select_platform_admin on public.subscriptions;
create policy subscriptions_select_authenticated on public.subscriptions
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or (organisation_id is not null and private.is_org_admin(organisation_id))
    or private.is_platform_admin()
  );

-- system_incidents (split anon vs authenticated)
drop policy if exists incidents_select_public on public.system_incidents;
drop policy if exists incidents_select_platform_admin on public.system_incidents;
create policy incidents_select_anon on public.system_incidents
  for select to anon
  using (is_public);
create policy incidents_select_authenticated on public.system_incidents
  for select to authenticated
  using (is_public or private.is_platform_admin());

-- system_notifications
drop policy if exists notifications_select_active on public.system_notifications;
drop policy if exists notifications_select_platform_admin on public.system_notifications;
create policy notifications_select_authenticated on public.system_notifications
  for select to authenticated
  using (
    (
      is_active
      and starts_at <= now()
      and (ends_at is null or ends_at > now())
      and (
        audience = 'all'
        or exists (
          select 1 from public.organisation_memberships m
          where m.user_id = (select auth.uid()) and m.status = 'active'
        )
      )
    )
    or private.is_platform_admin()
  );

-- usage_periods
drop policy if exists usage_select on public.usage_periods;
drop policy if exists usage_select_platform_admin on public.usage_periods;
create policy usage_select_authenticated on public.usage_periods
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or (organisation_id is not null and private.is_org_admin(organisation_id))
    or private.is_platform_admin()
  );
