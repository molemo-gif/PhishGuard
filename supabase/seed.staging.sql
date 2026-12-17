-- Synthetic Staging Non-Auth Seed Data
-- IMPORTANT:
--   * ONLY run against a Staging or Local Supabase database. NEVER run on Production.
--   * Contains 100% synthetic test data (zero real customer data or PII).
--   * Auth users, profiles, organisations, and scans are seeded via `scripts/seed-staging.mjs`
--     so Supabase Auth triggers (`on_auth_user_created`) and RPCs execute authentically.

-- Example synthetic public system incident / notification banner for UI verification
insert into public.system_notifications (id, title, body, level, audience, is_active)
values (
  '00000000-0000-4000-8000-000000000101',
  'Staging environment active',
  'This is synthetic staging notification data for UI verification.',
  'info',
  'all',
  true
)
on conflict (id) do nothing;

-- Example synthetic contact messages for Admin triage testing (PG-503)
insert into public.contact_messages (id, name, email, topic, message, status)
values
  (
    '00000000-0000-4000-8000-000000000201',
    'Staging School Admin',
    'admin@staging-school.example',
    'education',
    'Synthetic staging inquiry: requesting information on 25 staff seats for next term.',
    'new'
  ),
  (
    '00000000-0000-4000-8000-000000000202',
    'Staging Small Business',
    'ops@staging-sme.example',
    'business',
    'Synthetic staging inquiry: evaluating phishing scanner for our finance team.',
    'read'
  )
on conflict (id) do nothing;
