-- ───────────── settings / flags helpers ─────────────
create or replace function private.setting_int(p_key text, p_default integer)
returns integer language sql stable security definer set search_path = '' as $$
  select coalesce((select (value #>> '{}')::integer from public.platform_settings where key = p_key), p_default)
$$;

create or replace function private.flag_enabled(p_key text)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select is_enabled from public.feature_flags where key = p_key), false)
$$;

create or replace function private.current_period_start()
returns date language sql stable set search_path = '' as $$
  select (date_trunc('month', now() at time zone 'Africa/Johannesburg'))::date
$$;

-- ───────────── authorisation helpers (used by RLS + RPCs) ─────────────
create or replace function private.is_platform_admin(p_roles text[] default null)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_role text;
  v_require_mfa boolean;
begin
  if v_uid is null then return false; end if;
  select pa.role into v_role from public.platform_admins pa where pa.user_id = v_uid and pa.is_active;
  if v_role is null then return false; end if;
  if p_roles is not null and not (v_role = any (p_roles)) then return false; end if;
  select coalesce((select (value #>> '{}')::boolean from public.platform_settings where key = 'admin_require_mfa'), true) into v_require_mfa;
  if v_require_mfa and coalesce(auth.jwt() ->> 'aal', 'aal1') <> 'aal2' then return false; end if;
  return true;
end $$;

create or replace function private.org_role(p_org uuid)
returns text language sql stable security definer set search_path = '' as $$
  select m.role from public.organisation_memberships m
  where m.organisation_id = p_org and m.user_id = (select auth.uid()) and m.status = 'active'
$$;

create or replace function private.is_org_member(p_org uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.org_role(p_org) is not null
$$;

create or replace function private.is_org_admin(p_org uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(private.org_role(p_org) in ('owner','admin'), false)
$$;

create or replace function private.shares_org_with(p_other uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.organisation_memberships a
    join public.organisation_memberships b on b.organisation_id = a.organisation_id
    where a.user_id = (select auth.uid()) and a.status = 'active'
      and b.user_id = p_other and b.status = 'active'
  )
$$;

-- ───────────── audit helper ─────────────
create or replace function private.log_event(
  p_category text, p_action text, p_actor uuid, p_org uuid, p_target_user uuid,
  p_target_type text, p_target_id text, p_metadata jsonb default '{}'::jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.audit_logs (category, action, actor_user_id, organisation_id, target_user_id, target_type, target_id, metadata)
  values (p_category, p_action, p_actor, p_org, p_target_user, p_target_type, p_target_id, coalesce(p_metadata, '{}'::jsonb));
end $$;

create or replace function private.audit_immutable()
returns trigger language plpgsql set search_path = '' as $$
begin raise exception 'audit_logs rows are immutable' using errcode = '42501'; end $$;
create trigger audit_no_update before update on public.audit_logs
  for each row execute function private.audit_immutable();

-- ───────────── effective plan (falls back to Free if paid sub lapsed) ─────────────
create or replace function private.effective_plan(p_user uuid, p_org uuid)
returns public.plans language plpgsql stable security definer set search_path = '' as $$
declare
  v_sub public.subscriptions;
  v_plan public.plans;
  v_grace integer := private.setting_int('billing_grace_days', 3);
begin
  if p_org is not null then
    select * into v_sub from public.subscriptions where organisation_id = p_org;
  else
    select * into v_sub from public.subscriptions where user_id = p_user;
  end if;
  if v_sub.id is not null
     and v_sub.status in ('active','trialing')
     and (v_sub.current_period_end is null or v_sub.current_period_end + make_interval(days => v_grace) > now()) then
    select * into v_plan from public.plans where id = v_sub.plan_id;
  end if;
  if v_plan.id is null then
    select * into v_plan from public.plans where code = 'free';
  end if;
  return v_plan;
end $$;

-- ───────────── new-user bootstrap ─────────────
create or replace function private.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_free uuid;
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, coalesce(new.email, ''), left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 120));
  select id into v_free from public.plans where code = 'free';
  if v_free is not null then
    insert into public.subscriptions (user_id, plan_id, status, billing_provider)
    values (new.id, v_free, 'active', 'none');
  end if;
  perform private.log_event('user_activity', 'account_created', new.id, null, new.id, 'user', new.id::text, '{}'::jsonb);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

-- security events from auth.users (never allowed to block login)
create or replace function private.handle_auth_user_updated()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  begin
    if new.email is distinct from old.email then
      update public.profiles set email = coalesce(new.email, '') where id = new.id;
      perform private.log_event('security', 'email_changed', new.id, null, new.id, 'user', new.id::text, '{}'::jsonb);
    end if;
    if new.encrypted_password is distinct from old.encrypted_password then
      perform private.log_event('security', 'password_changed', new.id, null, new.id, 'user', new.id::text, '{}'::jsonb);
    end if;
    if new.last_sign_in_at is distinct from old.last_sign_in_at and new.last_sign_in_at is not null then
      perform private.log_event('security', 'sign_in', new.id, null, new.id, 'user', new.id::text, '{}'::jsonb);
    end if;
  exception when others then
    null;
  end;
  return new;
end $$;
create trigger on_auth_user_updated after update on auth.users
  for each row execute function private.handle_auth_user_updated();

-- ───────────── membership guard + audit ─────────────
create or replace function private.membership_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.role = 'owner' and old.status = 'active'
     and (tg_op = 'DELETE' or new.role <> 'owner' or new.status <> 'active')
     and exists (select 1 from public.organisations o where o.id = old.organisation_id)
     and not exists (
       select 1 from public.organisation_memberships m
       where m.organisation_id = old.organisation_id and m.role = 'owner' and m.status = 'active' and m.id <> old.id)
  then
    raise exception 'last_owner' using errcode = 'P0001', detail = 'An organisation must keep at least one active owner.';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;
create trigger membership_guard before update or delete on public.organisation_memberships
  for each row execute function private.membership_guard();

create or replace function private.membership_audit()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_actor uuid := auth.uid();
begin
  if tg_op = 'INSERT' then
    perform private.log_event('membership', 'member_added', v_actor, new.organisation_id, new.user_id, 'membership', new.id::text, jsonb_build_object('role', new.role));
  elsif tg_op = 'UPDATE' then
    if new.role <> old.role then
      perform private.log_event('membership', 'member_role_changed', v_actor, new.organisation_id, new.user_id, 'membership', new.id::text, jsonb_build_object('from', old.role, 'to', new.role));
    end if;
    if new.status <> old.status then
      perform private.log_event('membership', 'member_status_changed', v_actor, new.organisation_id, new.user_id, 'membership', new.id::text, jsonb_build_object('from', old.status, 'to', new.status));
    end if;
    if new.can_invite <> old.can_invite then
      perform private.log_event('membership', 'member_invite_permission_changed', v_actor, new.organisation_id, new.user_id, 'membership', new.id::text, jsonb_build_object('can_invite', new.can_invite));
    end if;
  else
    perform private.log_event('membership', 'member_removed', v_actor, old.organisation_id, old.user_id, 'membership', old.id::text, jsonb_build_object('role', old.role));
  end if;
  return null;
end $$;
create trigger membership_audit after insert or update or delete on public.organisation_memberships
  for each row execute function private.membership_audit();

create or replace function private.organisation_audit()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.name is distinct from old.name or new.org_type is distinct from old.org_type
     or new.status is distinct from old.status or new.contact_email is distinct from old.contact_email then
    perform private.log_event('organisation_admin', 'organisation_updated', auth.uid(), new.id, null, 'organisation', new.id::text,
      jsonb_build_object('status', new.status));
  end if;
  return null;
end $$;
create trigger organisation_audit after update on public.organisations
  for each row execute function private.organisation_audit();

create or replace function private.subscription_audit()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.plan_id is distinct from old.plan_id or new.status is distinct from old.status
     or new.cancel_at_period_end is distinct from old.cancel_at_period_end then
    perform private.log_event('billing', 'subscription_changed', auth.uid(), new.organisation_id, new.user_id, 'subscription', new.id::text,
      jsonb_build_object('plan_changed', new.plan_id is distinct from old.plan_id, 'from_status', old.status, 'to_status', new.status));
  end if;
  return null;
end $$;
create trigger subscription_audit after update on public.subscriptions
  for each row execute function private.subscription_audit();

create or replace function private.subscription_plan_check()
returns trigger language plpgsql set search_path = '' as $$
declare v_aud text;
begin
  select audience into v_aud from public.plans where id = new.plan_id;
  if new.organisation_id is not null and v_aud = 'individual' then
    raise exception 'plan_not_available_for_organisations' using errcode = 'P0001';
  end if;
  if new.user_id is not null and v_aud = 'organisation' then
    raise exception 'plan_not_available_for_individuals' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger subscription_plan_check before insert or update of plan_id on public.subscriptions
  for each row execute function private.subscription_plan_check();

-- ───────────── seed data ─────────────
insert into public.plans (code, name, description, audience, price_cents, currency, monthly_scan_limit, max_seats, features, is_active, is_public, sort_order) values
 ('free', 'Free', '5 scans per month', 'any', 0, 'ZAR', 5, 1,
   '{"scan_types":["email","url","message","sms","whatsapp"],"report_export":false,"org_dashboard":false,"priority_analysis":false}', true, true, 0),
 ('pro', 'Pro', 'R50 per month', 'individual', 5000, 'ZAR', 300, 1,
   '{"scan_types":["email","url","message","sms","whatsapp"],"report_export":true,"org_dashboard":false,"priority_analysis":true}', true, true, 10),
 ('team', 'Team (placeholder)', 'Placeholder for the future organisation plan - not yet priced or offered', 'organisation', null, 'ZAR', 1000, 25,
   '{"scan_types":["email","url","message","sms","whatsapp"],"report_export":true,"org_dashboard":true,"priority_analysis":true}', false, false, 20);

insert into public.platform_settings (key, value, description) values
 ('scan_content_retention_days',  '30',   'Days before opt-in stored scan content is deleted'),
 ('scan_preview_retention_days',  '90',   'Days before the redacted content preview on a scan is cleared'),
 ('scan_preview_max_chars',       '300',  'Maximum characters kept in a scan preview'),
 ('audit_retention_days',         '365',  'Days audit log rows are kept'),
 ('billing_event_retention_days', '180',  'Days billing webhook payloads are kept'),
 ('invitation_expiry_days',       '7',    'Days an organisation invitation stays valid'),
 ('max_orgs_per_user',            '3',    'Maximum organisations one user may create'),
 ('billing_grace_days',           '3',    'Days a paid plan keeps working after current_period_end'),
 ('admin_require_mfa',            'true', 'Platform admin privileges require an MFA (aal2) session');

insert into public.maintenance_status (id, is_active) values (true, false);

insert into public.feature_flags (key, description, is_enabled) values
 ('scan_email',    'Email scanning', true),
 ('scan_url',      'URL scanning', true),
 ('scan_message',  'Generic message scanning', true),
 ('scan_sms',      'SMS scanning', true),
 ('scan_whatsapp', 'WhatsApp message scanning', true),
 ('organisations', 'Organisation accounts', true),
 ('billing_enabled','Paid upgrades visible in the UI (turn on once payments are wired)', false),
 ('team_plans',    'Organisation/school paid tiers', false);
