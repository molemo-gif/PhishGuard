-- ───────────── guards ─────────────
create or replace function private.assert_can_use_platform()
returns void language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_status text;
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  select account_status into v_status from public.profiles where id = v_uid;
  if v_status is null then raise exception 'profile_not_found' using errcode = 'P0001'; end if;
  if v_status <> 'active' then raise exception 'account_suspended' using errcode = 'P0001'; end if;
end $$;

create or replace function private.assert_not_in_maintenance()
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if coalesce((select is_active from public.maintenance_status where id), false) then
    raise exception 'maintenance_mode' using errcode = 'P0001';
  end if;
end $$;

-- ───────────── quota: atomic, cannot be bypassed from the client ─────────────
create or replace function private.consume_scan_quota(p_user uuid, p_org uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_plan public.plans := private.effective_plan(p_user, p_org);
  v_limit integer := v_plan.monthly_scan_limit;
  v_start date := private.current_period_start();
  v_id uuid;
begin
  insert into public.usage_periods (user_id, organisation_id, period_start, period_end)
  values (case when p_org is null then p_user end, p_org, v_start, (v_start + interval '1 month')::date)
  on conflict do nothing;

  -- single UPDATE takes a row lock, so concurrent scans serialise and cannot exceed the limit
  update public.usage_periods up
     set scans_used = up.scans_used + 1
   where up.period_start = v_start
     and ((p_org is not null and up.organisation_id = p_org) or (p_org is null and up.user_id = p_user))
     and (v_limit is null or up.scans_used < v_limit)
  returning up.id into v_id;

  if v_id is null then
    raise exception 'quota_exceeded' using errcode = 'P0001',
      detail = format('plan=%s limit=%s', v_plan.code, v_limit),
      hint = 'Upgrade your plan or wait for the next monthly period.';
  end if;
  return v_id;
end $$;

-- ───────────── organisations ─────────────
create or replace function public.create_organisation(
  p_name text, p_org_type text, p_contact_email text default null,
  p_contact_phone text default null, p_website_url text default null, p_logo_url text default null)
returns public.organisations language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_org public.organisations;
  v_free uuid;
begin
  perform private.assert_can_use_platform();
  perform private.assert_not_in_maintenance();
  if not private.flag_enabled('organisations') then
    raise exception 'feature_disabled' using errcode = 'P0001', detail = 'organisations';
  end if;
  if (select count(*) from public.organisations where created_by = v_uid) >= private.setting_int('max_orgs_per_user', 3) then
    raise exception 'organisation_limit_reached' using errcode = 'P0001';
  end if;

  insert into public.organisations (name, org_type, contact_email, contact_phone, website_url, logo_url, created_by)
  values (btrim(p_name), p_org_type, p_contact_email, p_contact_phone, p_website_url, p_logo_url, v_uid)
  returning * into v_org;

  insert into public.organisation_memberships (organisation_id, user_id, role, status, can_invite)
  values (v_org.id, v_uid, 'owner', 'active', true);

  select id into v_free from public.plans where code = 'free';
  insert into public.subscriptions (organisation_id, plan_id, status, billing_provider)
  values (v_org.id, v_free, 'active', 'none');

  perform private.log_event('organisation_admin', 'organisation_created', v_uid, v_org.id, null, 'organisation', v_org.id::text, jsonb_build_object('org_type', p_org_type));
  return v_org;
end $$;

-- ───────────── invitations ─────────────
create or replace function public.create_invitation(
  p_organisation_id uuid, p_email text, p_role text default 'employee', p_can_invite boolean default false)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_caller_role text;
  v_caller_can_invite boolean;
  v_email text := lower(btrim(p_email));
  v_token text;
  v_id uuid;
  v_exp timestamptz;
  v_plan public.plans;
  v_seats integer;
  v_org_status text;
begin
  perform private.assert_can_use_platform();
  perform private.assert_not_in_maintenance();
  if p_role not in ('admin','employee') then raise exception 'invalid_role' using errcode = '22023'; end if;

  select m.role, m.can_invite into v_caller_role, v_caller_can_invite
    from public.organisation_memberships m
   where m.organisation_id = p_organisation_id and m.user_id = v_uid and m.status = 'active';
  if v_caller_role is null then raise exception 'not_a_member' using errcode = '42501'; end if;

  if v_caller_role = 'owner' then
    null;
  elsif v_caller_role = 'admin' then
    if p_role = 'admin' then raise exception 'insufficient_privileges' using errcode = '42501'; end if;
  elsif v_caller_role = 'employee' and v_caller_can_invite then
    if p_role <> 'employee' or p_can_invite then raise exception 'insufficient_privileges' using errcode = '42501'; end if;
  else
    raise exception 'insufficient_privileges' using errcode = '42501';
  end if;

  select status into v_org_status from public.organisations where id = p_organisation_id;
  if v_org_status <> 'active' then raise exception 'organisation_suspended' using errcode = 'P0001'; end if;

  if exists (select 1 from public.organisation_memberships m join public.profiles p on p.id = m.user_id
              where m.organisation_id = p_organisation_id and lower(p.email) = v_email) then
    raise exception 'already_member' using errcode = 'P0001';
  end if;

  update public.organisation_invitations i set status = 'expired'
   where i.organisation_id = p_organisation_id and i.email = v_email and i.status = 'pending' and i.expires_at < now();

  v_plan := private.effective_plan(null, p_organisation_id);
  if v_plan.max_seats is not null then
    select (select count(*) from public.organisation_memberships where organisation_id = p_organisation_id)
         + (select count(*) from public.organisation_invitations where organisation_id = p_organisation_id and status = 'pending' and expires_at > now())
      into v_seats;
    if v_seats >= v_plan.max_seats then
      raise exception 'seat_limit_reached' using errcode = 'P0001', detail = format('plan=%s max_seats=%s', v_plan.code, v_plan.max_seats);
    end if;
  end if;

  v_token := encode(extensions.gen_random_bytes(32), 'hex');
  v_exp := now() + make_interval(days => private.setting_int('invitation_expiry_days', 7));

  begin
    insert into public.organisation_invitations (organisation_id, email, role, can_invite, status, expires_at, invited_by)
    values (p_organisation_id, v_email, p_role, p_can_invite, 'pending', v_exp, v_uid)
    returning id into v_id;
  exception when unique_violation then
    raise exception 'invitation_already_pending' using errcode = 'P0001';
  end;

  insert into private.invitation_tokens (invitation_id, token_hash)
  values (v_id, encode(sha256(convert_to(v_token, 'UTF8')), 'hex'));

  perform private.log_event('organisation_admin', 'invitation_created', v_uid, p_organisation_id, null, 'invitation', v_id::text, jsonb_build_object('role', p_role));
  -- the raw token is returned ONCE here and is never stored; the backend emails it to the invitee
  return jsonb_build_object('invitation_id', v_id, 'token', v_token, 'expires_at', v_exp);
end $$;

create or replace function public.accept_invitation(p_token text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_hash text := encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex');
  v_inv public.organisation_invitations;
  v_email text;
  v_confirmed timestamptz;
  v_plan public.plans;
  v_seats integer;
  v_org_status text;
begin
  perform private.assert_can_use_platform();
  perform private.assert_not_in_maintenance();

  select i.* into v_inv
    from public.organisation_invitations i
    join private.invitation_tokens t on t.invitation_id = i.id
   where t.token_hash = v_hash
   for update of i;
  if v_inv.id is null then raise exception 'invalid_invitation' using errcode = 'P0001'; end if;
  if v_inv.status <> 'pending' then raise exception 'invitation_not_pending' using errcode = 'P0001'; end if;
  if v_inv.expires_at < now() then raise exception 'invitation_expired' using errcode = 'P0001'; end if;

  select u.email, u.email_confirmed_at into v_email, v_confirmed from auth.users u where u.id = v_uid;
  if v_confirmed is null then raise exception 'email_not_confirmed' using errcode = 'P0001'; end if;
  if lower(v_email) <> v_inv.email then raise exception 'invitation_email_mismatch' using errcode = '42501'; end if;

  select status into v_org_status from public.organisations where id = v_inv.organisation_id;
  if v_org_status <> 'active' then raise exception 'organisation_suspended' using errcode = 'P0001'; end if;

  if exists (select 1 from public.organisation_memberships where organisation_id = v_inv.organisation_id and user_id = v_uid) then
    raise exception 'already_member' using errcode = 'P0001';
  end if;

  v_plan := private.effective_plan(null, v_inv.organisation_id);
  if v_plan.max_seats is not null then
    select (select count(*) from public.organisation_memberships where organisation_id = v_inv.organisation_id)
         + (select count(*) from public.organisation_invitations where organisation_id = v_inv.organisation_id and status = 'pending' and expires_at > now() and id <> v_inv.id)
      into v_seats;
    if v_seats >= v_plan.max_seats then raise exception 'seat_limit_reached' using errcode = 'P0001'; end if;
  end if;

  insert into public.organisation_memberships (organisation_id, user_id, role, status, can_invite, invitation_id)
  values (v_inv.organisation_id, v_uid, v_inv.role, 'active', v_inv.can_invite, v_inv.id);

  update public.organisation_invitations set status = 'accepted', accepted_by = v_uid, accepted_at = now() where id = v_inv.id;
  delete from private.invitation_tokens where invitation_id = v_inv.id;

  perform private.log_event('organisation_admin', 'invitation_accepted', v_uid, v_inv.organisation_id, v_uid, 'invitation', v_inv.id::text, '{}'::jsonb);
  return v_inv.organisation_id;
end $$;

create or replace function public.revoke_invitation(p_invitation_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_inv public.organisation_invitations;
begin
  perform private.assert_can_use_platform();
  select * into v_inv from public.organisation_invitations where id = p_invitation_id for update;
  if v_inv.id is null then raise exception 'invitation_not_found' using errcode = 'P0001'; end if;
  if not (private.is_org_admin(v_inv.organisation_id)
          or (v_inv.invited_by = v_uid and private.is_org_member(v_inv.organisation_id))) then
    raise exception 'insufficient_privileges' using errcode = '42501';
  end if;
  if v_inv.status <> 'pending' then raise exception 'invitation_not_pending' using errcode = 'P0001'; end if;
  update public.organisation_invitations set status = 'revoked' where id = v_inv.id;
  delete from private.invitation_tokens where invitation_id = v_inv.id;
  perform private.log_event('organisation_admin', 'invitation_revoked', v_uid, v_inv.organisation_id, null, 'invitation', v_inv.id::text, '{}'::jsonb);
end $$;

-- ───────────── membership management (server-validated, never trusts client roles) ─────────────
create or replace function public.update_member(
  p_organisation_id uuid, p_user_id uuid,
  p_role text default null, p_status text default null, p_can_invite boolean default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_caller text;
  v_target public.organisation_memberships;
begin
  perform private.assert_can_use_platform();
  if p_role is not null and p_role not in ('owner','admin','employee') then raise exception 'invalid_role' using errcode = '22023'; end if;
  if p_status is not null and p_status not in ('active','suspended') then raise exception 'invalid_status' using errcode = '22023'; end if;

  v_caller := private.org_role(p_organisation_id);
  if v_caller is null then raise exception 'not_a_member' using errcode = '42501'; end if;
  if v_caller not in ('owner','admin') then raise exception 'insufficient_privileges' using errcode = '42501'; end if;

  select * into v_target from public.organisation_memberships
   where organisation_id = p_organisation_id and user_id = p_user_id for update;
  if v_target.id is null then raise exception 'member_not_found' using errcode = 'P0001'; end if;

  if p_role is not null and v_caller <> 'owner' then raise exception 'insufficient_privileges' using errcode = '42501'; end if;
  if v_caller = 'admin' and (v_target.role <> 'employee' or p_user_id = v_uid) then
    raise exception 'insufficient_privileges' using errcode = '42501';
  end if;

  update public.organisation_memberships
     set role = coalesce(p_role, role),
         status = coalesce(p_status, status),
         can_invite = coalesce(p_can_invite, can_invite)
   where id = v_target.id;
end $$;

create or replace function public.remove_member(p_organisation_id uuid, p_user_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_caller text; v_target public.organisation_memberships;
begin
  perform private.assert_can_use_platform();
  if p_user_id = v_uid then raise exception 'use_leave_organisation' using errcode = 'P0001'; end if;
  v_caller := private.org_role(p_organisation_id);
  if v_caller is null then raise exception 'not_a_member' using errcode = '42501'; end if;
  if v_caller not in ('owner','admin') then raise exception 'insufficient_privileges' using errcode = '42501'; end if;
  select * into v_target from public.organisation_memberships where organisation_id = p_organisation_id and user_id = p_user_id for update;
  if v_target.id is null then raise exception 'member_not_found' using errcode = 'P0001'; end if;
  if v_caller = 'admin' and v_target.role <> 'employee' then raise exception 'insufficient_privileges' using errcode = '42501'; end if;
  delete from public.organisation_memberships where id = v_target.id;
end $$;

create or replace function public.leave_organisation(p_organisation_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_n integer;
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  delete from public.organisation_memberships where organisation_id = p_organisation_id and user_id = v_uid;
  get diagnostics v_n = row_count;
  if v_n = 0 then raise exception 'not_a_member' using errcode = '42501'; end if;
end $$;

-- ───────────── scans ─────────────
create or replace function public.start_scan(
  p_scan_type text, p_organisation_id uuid default null, p_content_sha256 text default null,
  p_content_length integer default null, p_content_preview text default null, p_target_domain text default null)
returns public.scans language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_scan public.scans;
  v_period uuid;
  v_org_status text;
begin
  perform private.assert_can_use_platform();
  perform private.assert_not_in_maintenance();
  if p_scan_type is null or p_scan_type not in ('email','url','message','sms','whatsapp') then
    raise exception 'invalid_scan_type' using errcode = '22023';
  end if;
  if not private.flag_enabled('scan_' || p_scan_type) then
    raise exception 'feature_disabled' using errcode = 'P0001', detail = 'scan_' || p_scan_type;
  end if;
  if p_organisation_id is not null then
    if private.org_role(p_organisation_id) is null then raise exception 'not_a_member' using errcode = '42501'; end if;
    select status into v_org_status from public.organisations where id = p_organisation_id;
    if v_org_status <> 'active' then raise exception 'organisation_suspended' using errcode = 'P0001'; end if;
  end if;

  v_period := private.consume_scan_quota(v_uid, p_organisation_id);

  insert into public.scans (user_id, organisation_id, scan_type, status, content_sha256, content_length, content_preview, target_domain, usage_period_id)
  values (v_uid, p_organisation_id, p_scan_type, 'queued', lower(p_content_sha256), p_content_length,
          left(p_content_preview, private.setting_int('scan_preview_max_chars', 300)), p_target_domain, v_period)
  returning * into v_scan;
  return v_scan;
end $$;

-- service-role only (called by your backend after analysis)
create or replace function public.complete_scan(
  p_scan_id uuid, p_risk_score integer, p_threat_classification text, p_analysis_summary text,
  p_detected_indicators jsonb default '[]', p_recommendations jsonb default '[]',
  p_detailed_analysis jsonb default '{}', p_explanation text default null,
  p_recommended_actions jsonb default '[]', p_analysis_engine text default null, p_engine_version text default null)
returns public.scans language plpgsql security definer set search_path = '' as $$
declare v_scan public.scans;
begin
  update public.scans
     set status = 'completed', risk_score = p_risk_score, threat_classification = p_threat_classification,
         analysis_summary = p_analysis_summary,
         detected_indicators = coalesce(p_detected_indicators, '[]'::jsonb),
         recommendations = coalesce(p_recommendations, '[]'::jsonb),
         completed_at = now()
   where id = p_scan_id and status in ('queued','processing')
  returning * into v_scan;
  if v_scan.id is null then raise exception 'scan_not_found_or_already_finished' using errcode = 'P0001'; end if;

  insert into public.scan_reports (scan_id, detailed_analysis, threat_indicators, explanation, recommended_actions, analysis_engine, engine_version)
  values (p_scan_id, coalesce(p_detailed_analysis, '{}'::jsonb), coalesce(p_detected_indicators, '[]'::jsonb), p_explanation,
          coalesce(p_recommended_actions, '[]'::jsonb), p_analysis_engine, p_engine_version)
  on conflict (scan_id) do update
     set detailed_analysis = excluded.detailed_analysis, threat_indicators = excluded.threat_indicators,
         explanation = excluded.explanation, recommended_actions = excluded.recommended_actions,
         analysis_engine = excluded.analysis_engine, engine_version = excluded.engine_version;
  return v_scan;
end $$;

-- service-role only: system failure -> mark failed and refund the allowance once
create or replace function public.fail_scan(p_scan_id uuid, p_reason text default null, p_refund boolean default true)
returns void language plpgsql security definer set search_path = '' as $$
declare v_scan public.scans;
begin
  update public.scans set status = 'failed', failure_reason = left(p_reason, 500), completed_at = now()
   where id = p_scan_id and status in ('queued','processing')
  returning * into v_scan;
  if v_scan.id is null then raise exception 'scan_not_found_or_already_finished' using errcode = 'P0001'; end if;
  if p_refund and v_scan.usage_period_id is not null then
    update public.usage_periods set scans_used = greatest(scans_used - 1, 0) where id = v_scan.usage_period_id;
  end if;
end $$;

-- service-role only: optional short-lived raw content (never readable via the API)
create or replace function public.store_scan_content(p_scan_id uuid, p_content text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.scan_contents (scan_id, content, expires_at)
  values (p_scan_id, p_content, now() + make_interval(days => private.setting_int('scan_content_retention_days', 30)))
  on conflict (scan_id) do update set content = excluded.content, expires_at = excluded.expires_at;
end $$;

-- ───────────── usage summary for the UI ─────────────
create or replace function public.get_usage_summary(p_organisation_id uuid default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_plan public.plans;
  v_sub public.subscriptions;
  v_start date := private.current_period_start();
  v_used integer;
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  if p_organisation_id is not null and private.org_role(p_organisation_id) is null then
    raise exception 'not_a_member' using errcode = '42501';
  end if;
  v_plan := private.effective_plan(v_uid, p_organisation_id);
  if p_organisation_id is not null then
    select * into v_sub from public.subscriptions where organisation_id = p_organisation_id;
    select scans_used into v_used from public.usage_periods where organisation_id = p_organisation_id and period_start = v_start;
  else
    select * into v_sub from public.subscriptions where user_id = v_uid;
    select scans_used into v_used from public.usage_periods where user_id = v_uid and period_start = v_start;
  end if;
  v_used := coalesce(v_used, 0);
  return jsonb_build_object(
    'plan_code', v_plan.code, 'plan_name', v_plan.name,
    'price_cents', v_plan.price_cents, 'currency', v_plan.currency,
    'subscription_status', v_sub.status,
    'cancel_at_period_end', v_sub.cancel_at_period_end,
    'current_period_end', v_sub.current_period_end,
    'scan_limit', v_plan.monthly_scan_limit,
    'scans_used', v_used,
    'scans_remaining', case when v_plan.monthly_scan_limit is null then null else greatest(v_plan.monthly_scan_limit - v_used, 0) end,
    'period_start', v_start,
    'period_end', (v_start + interval '1 month')::date,
    'max_seats', v_plan.max_seats,
    'entitlements', v_plan.features);
end $$;

-- ───────────── platform administration ─────────────
create or replace function public.get_my_platform_role()
returns text language sql stable security definer set search_path = '' as $$
  select case when private.is_platform_admin()
              then (select role from public.platform_admins where user_id = (select auth.uid()))
         end
$$;

create or replace function public.admin_overview()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_platform_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return jsonb_build_object(
    'generated_at', now(),
    'users', (select count(*) from public.profiles),
    'suspended_users', (select count(*) from public.profiles where account_status = 'suspended'),
    'organisations', (select count(*) from public.organisations),
    'active_subscriptions_by_plan', (
      select coalesce(jsonb_object_agg(code, n), '{}'::jsonb)
        from (select p.code, count(*) n from public.subscriptions s join public.plans p on p.id = s.plan_id
               where s.status in ('active','trialing') group by p.code) x),
    'scans_last_30_days', (select count(*) from public.scans where created_at > now() - interval '30 days'),
    'scans_by_type_30d', (
      select coalesce(jsonb_object_agg(scan_type, n), '{}'::jsonb)
        from (select scan_type, count(*) n from public.scans where created_at > now() - interval '30 days' group by scan_type) x),
    'open_incidents', (select count(*) from public.system_incidents where status <> 'resolved'),
    'maintenance_active', (select is_active from public.maintenance_status where id));
end $$;

create or replace function public.admin_scan_stats(p_days integer default 30)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_platform_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return (
    select coalesce(jsonb_agg(to_jsonb(r) order by r.day), '[]'::jsonb)
      from (select (created_at at time zone 'Africa/Johannesburg')::date as day, scan_type, threat_classification, count(*) as scans
              from public.scans
             where created_at > now() - make_interval(days => least(greatest(coalesce(p_days, 30), 1), 365))
             group by 1, 2, 3) r);
end $$;

create or replace function public.admin_set_account_status(p_user_id uuid, p_status text, p_reason text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_platform_admin(array['super_admin','support']) then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_status not in ('active','suspended') then raise exception 'invalid_status' using errcode = '22023'; end if;
  if p_user_id = auth.uid() then raise exception 'cannot_modify_self' using errcode = 'P0001'; end if;
  update public.profiles
     set account_status = p_status,
         suspended_at = case when p_status = 'suspended' then now() end,
         suspended_reason = case when p_status = 'suspended' then left(p_reason, 500) end
   where id = p_user_id;
  if not found then raise exception 'user_not_found' using errcode = 'P0001'; end if;
  perform private.log_event('platform_admin', 'account_status_changed', auth.uid(), null, p_user_id, 'user', p_user_id::text,
    jsonb_build_object('status', p_status, 'reason', left(p_reason, 200)));
end $$;

create or replace function public.admin_set_organisation_status(p_organisation_id uuid, p_status text, p_reason text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_platform_admin(array['super_admin','support']) then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_status not in ('active','suspended') then raise exception 'invalid_status' using errcode = '22023'; end if;
  update public.organisations
     set status = p_status, suspended_reason = case when p_status = 'suspended' then left(p_reason, 500) end
   where id = p_organisation_id;
  if not found then raise exception 'organisation_not_found' using errcode = 'P0001'; end if;
  perform private.log_event('platform_admin', 'organisation_status_changed', auth.uid(), p_organisation_id, null, 'organisation', p_organisation_id::text,
    jsonb_build_object('status', p_status));
end $$;

-- ───────────── retention (run daily by pg_cron) ─────────────
create or replace function private.purge_expired_data()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare a integer; b integer; c integer; d integer; e integer;
begin
  delete from public.scan_contents where expires_at < now();
  get diagnostics a = row_count;
  update public.scans set content_preview = null
   where content_preview is not null
     and created_at < now() - make_interval(days => private.setting_int('scan_preview_retention_days', 90));
  get diagnostics b = row_count;
  delete from public.audit_logs where occurred_at < now() - make_interval(days => private.setting_int('audit_retention_days', 365));
  get diagnostics c = row_count;
  delete from public.billing_events where created_at < now() - make_interval(days => private.setting_int('billing_event_retention_days', 180));
  get diagnostics d = row_count;
  update public.organisation_invitations set status = 'expired' where status = 'pending' and expires_at < now();
  get diagnostics e = row_count;
  delete from private.invitation_tokens t using public.organisation_invitations i
   where i.id = t.invitation_id and i.status <> 'pending';
  return jsonb_build_object('contents_deleted', a, 'previews_cleared', b, 'audit_rows_deleted', c, 'billing_events_deleted', d, 'invitations_expired', e);
end $$;
