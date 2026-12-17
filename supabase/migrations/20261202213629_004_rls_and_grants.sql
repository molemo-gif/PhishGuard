-- ───────────── enable RLS everywhere ─────────────
do $$
declare t text;
begin
  foreach t in array array['profiles','plans','organisations','organisation_memberships','organisation_invitations',
    'subscriptions','usage_periods','scans','scan_contents','scan_reports','audit_logs','platform_admins',
    'platform_settings','maintenance_status','feature_flags','system_incidents','system_notifications','billing_events'] loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- ───────────── table privileges: deny by default, grant narrowly ─────────────
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;

grant select on public.profiles, public.organisations, public.organisation_memberships,
  public.organisation_invitations, public.subscriptions, public.usage_periods,
  public.scans, public.scan_reports, public.audit_logs, public.system_notifications to authenticated;
grant select on public.plans, public.maintenance_status, public.feature_flags, public.system_incidents to anon, authenticated;
grant select on public.platform_settings to authenticated;

grant update (full_name, avatar_url, job_title, bio, timezone) on public.profiles to authenticated;
grant update (name, org_type, logo_url, contact_email, contact_phone, website_url) on public.organisations to authenticated;
grant delete on public.scans to authenticated;

-- super-admin managed (RLS decides who)
grant insert, update, delete on public.plans, public.platform_settings, public.feature_flags,
  public.system_incidents, public.system_notifications to authenticated;
grant update on public.maintenance_status to authenticated;
-- no client access at all: platform_admins, scan_contents, billing_events

-- ───────────── function privileges ─────────────
revoke execute on all functions in schema public from public, anon, authenticated;
revoke execute on all functions in schema private from public, anon, authenticated;
grant usage on schema private to authenticated;
grant execute on all functions in schema public to service_role;
grant execute on all functions in schema private to service_role;

grant execute on function private.is_platform_admin(text[]), private.org_role(uuid), private.is_org_member(uuid),
  private.is_org_admin(uuid), private.shares_org_with(uuid) to authenticated;

do $$
declare r record;
begin
  for r in select p.oid::regprocedure as sig, p.proname
             from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' loop
    if r.proname not in ('complete_scan','fail_scan','store_scan_content') then
      execute format('grant execute on function %s to authenticated', r.sig);
    end if;
  end loop;
end $$;

-- future functions are locked down by default
alter default privileges for role postgres in schema public revoke execute on functions from public, anon, authenticated;
alter default privileges for role postgres in schema private revoke execute on functions from public, anon, authenticated;

-- ───────────── profiles ─────────────
create policy profiles_select_own on public.profiles for select to authenticated
  using (id = (select auth.uid()));
create policy profiles_select_org_peers on public.profiles for select to authenticated
  using (private.shares_org_with(id));
create policy profiles_select_platform_admin on public.profiles for select to authenticated
  using (private.is_platform_admin());
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- ───────────── plans ─────────────
create policy plans_select_public on public.plans for select to anon, authenticated
  using (is_active and is_public);
create policy plans_select_platform_admin on public.plans for select to authenticated
  using (private.is_platform_admin());
create policy plans_write_super_admin on public.plans for all to authenticated
  using (private.is_platform_admin(array['super_admin'])) with check (private.is_platform_admin(array['super_admin']));

-- ───────────── organisations ─────────────
create policy organisations_select_member on public.organisations for select to authenticated
  using (private.is_org_member(id));
create policy organisations_select_platform_admin on public.organisations for select to authenticated
  using (private.is_platform_admin());
create policy organisations_update_admin on public.organisations for update to authenticated
  using (private.is_org_admin(id)) with check (private.is_org_admin(id));

-- ───────────── memberships (writes only through RPCs) ─────────────
create policy memberships_select on public.organisation_memberships for select to authenticated
  using (user_id = (select auth.uid()) or private.is_org_member(organisation_id));
create policy memberships_select_platform_admin on public.organisation_memberships for select to authenticated
  using (private.is_platform_admin());

-- ───────────── invitations (writes only through RPCs; token hash is not in this table) ─────────────
create policy invitations_select on public.organisation_invitations for select to authenticated
  using (private.is_org_admin(organisation_id)
         or (invited_by = (select auth.uid()) and private.is_org_member(organisation_id)));
create policy invitations_select_platform_admin on public.organisation_invitations for select to authenticated
  using (private.is_platform_admin());

-- ───────────── subscriptions & usage (read-only for clients) ─────────────
create policy subscriptions_select on public.subscriptions for select to authenticated
  using (user_id = (select auth.uid()) or (organisation_id is not null and private.is_org_admin(organisation_id)));
create policy subscriptions_select_platform_admin on public.subscriptions for select to authenticated
  using (private.is_platform_admin());

create policy usage_select on public.usage_periods for select to authenticated
  using (user_id = (select auth.uid()) or (organisation_id is not null and private.is_org_admin(organisation_id)));
create policy usage_select_platform_admin on public.usage_periods for select to authenticated
  using (private.is_platform_admin());

-- ───────────── scans & reports (platform admins get aggregates only, not rows) ─────────────
create policy scans_select on public.scans for select to authenticated
  using (user_id = (select auth.uid()) or (organisation_id is not null and private.is_org_admin(organisation_id)));
create policy scans_delete_own on public.scans for delete to authenticated
  using (user_id = (select auth.uid()));
create policy scan_reports_select on public.scan_reports for select to authenticated
  using (exists (select 1 from public.scans s where s.id = scan_id));

-- ───────────── audit logs (read-only) ─────────────
create policy audit_select_own_security on public.audit_logs for select to authenticated
  using (actor_user_id = (select auth.uid()) and category in ('security','user_activity'));
create policy audit_select_org_admin on public.audit_logs for select to authenticated
  using (organisation_id is not null and category in ('organisation_admin','membership','billing')
         and private.is_org_admin(organisation_id));
create policy audit_select_platform_admin on public.audit_logs for select to authenticated
  using (private.is_platform_admin());

-- ───────────── platform administration ─────────────
create policy settings_select_admin on public.platform_settings for select to authenticated
  using (private.is_platform_admin());
create policy settings_write_super_admin on public.platform_settings for all to authenticated
  using (private.is_platform_admin(array['super_admin'])) with check (private.is_platform_admin(array['super_admin']));

create policy maintenance_select_all on public.maintenance_status for select to anon, authenticated using (true);
create policy maintenance_update_super_admin on public.maintenance_status for update to authenticated
  using (private.is_platform_admin(array['super_admin'])) with check (private.is_platform_admin(array['super_admin']));

create policy flags_select_all on public.feature_flags for select to anon, authenticated using (true);
create policy flags_write_super_admin on public.feature_flags for all to authenticated
  using (private.is_platform_admin(array['super_admin'])) with check (private.is_platform_admin(array['super_admin']));

create policy incidents_select_public on public.system_incidents for select to anon, authenticated using (is_public);
create policy incidents_select_platform_admin on public.system_incidents for select to authenticated
  using (private.is_platform_admin());
create policy incidents_write_super_admin on public.system_incidents for all to authenticated
  using (private.is_platform_admin(array['super_admin'])) with check (private.is_platform_admin(array['super_admin']));

create policy notifications_select_active on public.system_notifications for select to authenticated
  using (is_active and starts_at <= now() and (ends_at is null or ends_at > now())
         and (audience = 'all'
              or exists (select 1 from public.organisation_memberships m
                          where m.user_id = (select auth.uid()) and m.status = 'active')));
create policy notifications_select_platform_admin on public.system_notifications for select to authenticated
  using (private.is_platform_admin());
create policy notifications_write_super_admin on public.system_notifications for all to authenticated
  using (private.is_platform_admin(array['super_admin'])) with check (private.is_platform_admin(array['super_admin']));
