create index feature_flags_updated_by_idx on public.feature_flags (updated_by);
create index maintenance_status_updated_by_idx on public.maintenance_status (updated_by);

do $$
declare r record;
begin
  for r in select * from (values
      ('plans','plans_write_super_admin','plans'),
      ('platform_settings','settings_write_super_admin','settings'),
      ('feature_flags','flags_write_super_admin','flags'),
      ('system_incidents','incidents_write_super_admin','incidents'),
      ('system_notifications','notifications_write_super_admin','notifications')
    ) as v(tbl, old_policy, prefix) loop
    execute format('drop policy %I on public.%I', r.old_policy, r.tbl);
    execute format('create policy %I on public.%I for insert to authenticated with check (private.is_platform_admin(array[''super_admin'']))', r.prefix || '_insert_super_admin', r.tbl);
    execute format('create policy %I on public.%I for update to authenticated using (private.is_platform_admin(array[''super_admin''])) with check (private.is_platform_admin(array[''super_admin'']))', r.prefix || '_update_super_admin', r.tbl);
    execute format('create policy %I on public.%I for delete to authenticated using (private.is_platform_admin(array[''super_admin'']))', r.prefix || '_delete_super_admin', r.tbl);
  end loop;
end $$;
