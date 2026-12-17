-- Personal scans (no organisation) must be erased with the account; org scans stay with the org (user_id becomes null)
create or replace function private.profile_delete_cleanup()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.scans where user_id = old.id and organisation_id is null;
  return old;
end $$;
create trigger profile_delete_cleanup before delete on public.profiles
  for each row execute function private.profile_delete_cleanup();
