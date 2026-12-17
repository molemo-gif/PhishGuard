create table public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  email text not null check (char_length(email) between 3 and 254 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  topic text not null default 'general' check (topic in ('general','business','education','billing','support')),
  message text not null check (char_length(message) between 5 and 4000),
  status text not null default 'new' check (status in ('new','read','replied','spam')),
  user_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index contact_messages_status_idx on public.contact_messages (status, created_at desc);
create index contact_messages_user_idx on public.contact_messages (user_id);
create trigger set_updated_at before update on public.contact_messages
  for each row execute function private.set_updated_at();

alter table public.contact_messages enable row level security;
revoke all on public.contact_messages from anon, authenticated;
-- inserts happen server-side (service role) only; platform admins can read and triage
grant select, update (status) on public.contact_messages to authenticated;
create policy contact_select_platform_admin on public.contact_messages for select to authenticated
  using (private.is_platform_admin());
create policy contact_update_platform_admin on public.contact_messages for update to authenticated
  using (private.is_platform_admin(array['super_admin','support']))
  with check (private.is_platform_admin(array['super_admin','support']));

-- contact messages are personal data: purge after 12 months (added to the daily retention job)
create or replace function private.purge_expired_data()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare a integer; b integer; c integer; d integer; e integer; f integer;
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
  delete from public.contact_messages where created_at < now() - interval '365 days';
  get diagnostics f = row_count;
  return jsonb_build_object('contents_deleted', a, 'previews_cleared', b, 'audit_rows_deleted', c,
    'billing_events_deleted', d, 'invitations_expired', e, 'contact_messages_deleted', f);
end $$;
revoke execute on function private.purge_expired_data() from public, anon, authenticated;
grant execute on function private.purge_expired_data() to service_role;
