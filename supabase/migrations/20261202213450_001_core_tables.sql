create schema if not exists private;
revoke all on schema private from public;

create or replace function private.set_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;

-- ───────────── profiles ─────────────
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text not null default '' check (char_length(full_name) <= 120),
  avatar_url text check (char_length(avatar_url) <= 500),
  job_title text check (char_length(job_title) <= 120),
  bio text check (char_length(bio) <= 500),
  timezone text not null default 'Africa/Johannesburg',
  account_status text not null default 'active' check (account_status in ('active','suspended')),
  suspended_at timestamptz,
  suspended_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index profiles_email_idx on public.profiles (lower(email));

-- ───────────── plans ─────────────
create table public.plans (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z0-9_]+$'),
  name text not null,
  description text,
  audience text not null check (audience in ('individual','organisation','any')),
  price_cents integer check (price_cents >= 0),            -- null = not yet priced
  currency text not null default 'ZAR' check (char_length(currency) = 3),
  billing_interval text not null default 'month' check (billing_interval in ('month','year')),
  monthly_scan_limit integer check (monthly_scan_limit >= 0), -- null = unlimited
  max_seats integer check (max_seats >= 1),                   -- null = unlimited
  features jsonb not null default '{}'::jsonb,
  is_active boolean not null default true,
  is_public boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ───────────── organisations ─────────────
create table public.organisations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 120),
  org_type text not null check (org_type in ('school','small_business','professional_services','ngo','other')),
  logo_url text check (char_length(logo_url) <= 500),
  contact_email text check (char_length(contact_email) <= 254),
  contact_phone text check (char_length(contact_phone) <= 40),
  website_url text check (char_length(website_url) <= 300),
  status text not null default 'active' check (status in ('active','suspended')),
  suspended_reason text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index organisations_created_by_idx on public.organisations (created_by);

-- ───────────── invitations ─────────────
create table public.organisation_invitations (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  email text not null check (email = lower(email) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  role text not null default 'employee' check (role in ('admin','employee')),
  can_invite boolean not null default false,
  status text not null default 'pending' check (status in ('pending','accepted','revoked','expired')),
  expires_at timestamptz not null,
  invited_by uuid references public.profiles(id) on delete set null,
  accepted_by uuid references public.profiles(id) on delete set null,
  accepted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index organisation_invitations_pending_uidx
  on public.organisation_invitations (organisation_id, email) where status = 'pending';
create index organisation_invitations_org_idx on public.organisation_invitations (organisation_id, status);
create index organisation_invitations_email_idx on public.organisation_invitations (email);
create index organisation_invitations_invited_by_idx on public.organisation_invitations (invited_by);
create index organisation_invitations_accepted_by_idx on public.organisation_invitations (accepted_by);

-- invitation secrets live outside the API-exposed schema
create table private.invitation_tokens (
  invitation_id uuid primary key references public.organisation_invitations(id) on delete cascade,
  token_hash text not null unique,
  created_at timestamptz not null default now()
);
alter table private.invitation_tokens enable row level security;

-- ───────────── memberships ─────────────
create table public.organisation_memberships (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null check (role in ('owner','admin','employee')),
  status text not null default 'active' check (status in ('active','suspended')),
  can_invite boolean not null default false,
  invitation_id uuid references public.organisation_invitations(id) on delete set null,
  joined_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organisation_id, user_id)
);
create index organisation_memberships_user_idx on public.organisation_memberships (user_id);
create index organisation_memberships_org_role_idx on public.organisation_memberships (organisation_id, role);
create index organisation_memberships_invitation_idx on public.organisation_memberships (invitation_id);

-- ───────────── subscriptions (one mutable row per owner) ─────────────
create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade,
  organisation_id uuid references public.organisations(id) on delete cascade,
  plan_id uuid not null references public.plans(id),
  status text not null default 'active' check (status in ('active','trialing','past_due','cancelled','expired','incomplete')),
  billing_provider text not null default 'none' check (billing_provider in ('none','paystack','payfast','stripe','manual')),
  external_customer_id text,
  external_subscription_id text,
  current_period_start timestamptz,
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  started_at timestamptz not null default now(),
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint subscriptions_exactly_one_owner check (num_nonnulls(user_id, organisation_id) = 1)
);
create unique index subscriptions_user_uidx on public.subscriptions (user_id) where user_id is not null;
create unique index subscriptions_org_uidx on public.subscriptions (organisation_id) where organisation_id is not null;
create unique index subscriptions_provider_ref_uidx on public.subscriptions (billing_provider, external_subscription_id) where external_subscription_id is not null;
create index subscriptions_plan_idx on public.subscriptions (plan_id);
create index subscriptions_status_idx on public.subscriptions (status);

-- ───────────── usage periods ─────────────
create table public.usage_periods (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade,
  organisation_id uuid references public.organisations(id) on delete cascade,
  period_start date not null,
  period_end date not null,
  scans_used integer not null default 0 check (scans_used >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint usage_periods_exactly_one_owner check (num_nonnulls(user_id, organisation_id) = 1),
  constraint usage_periods_valid_range check (period_end > period_start)
);
create unique index usage_periods_user_uidx on public.usage_periods (user_id, period_start) where user_id is not null;
create unique index usage_periods_org_uidx on public.usage_periods (organisation_id, period_start) where organisation_id is not null;

-- ───────────── scans ─────────────
create table public.scans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete set null,
  organisation_id uuid references public.organisations(id) on delete cascade,
  scan_type text not null check (scan_type in ('email','url','message','sms','whatsapp')),
  status text not null default 'queued' check (status in ('queued','processing','completed','failed')),
  content_sha256 text check (content_sha256 ~ '^[0-9a-f]{64}$'),
  content_length integer check (content_length >= 0),
  content_preview text check (char_length(content_preview) <= 500),
  target_domain text check (char_length(target_domain) <= 253),
  risk_score smallint check (risk_score between 0 and 100),
  threat_classification text check (threat_classification in ('safe','suspicious','phishing','malicious','spam','unknown')),
  analysis_summary text,
  detected_indicators jsonb not null default '[]'::jsonb,
  recommendations jsonb not null default '[]'::jsonb,
  failure_reason text,
  usage_period_id uuid references public.usage_periods(id) on delete set null,
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  constraint scans_has_owner check (user_id is not null or organisation_id is not null),
  constraint scans_completed_has_result check (status <> 'completed' or (risk_score is not null and threat_classification is not null))
);
create index scans_user_created_idx on public.scans (user_id, created_at desc);
create index scans_org_created_idx on public.scans (organisation_id, created_at desc) where organisation_id is not null;
create index scans_unfinished_idx on public.scans (created_at) where status in ('queued','processing');
create index scans_sha_idx on public.scans (content_sha256) where content_sha256 is not null;
create index scans_usage_period_idx on public.scans (usage_period_id);
create index scans_created_idx on public.scans (created_at desc);

-- raw submitted content: opt-in, never exposed to the API, auto-expires
create table public.scan_contents (
  scan_id uuid primary key references public.scans(id) on delete cascade,
  content text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index scan_contents_expires_idx on public.scan_contents (expires_at);

create table public.scan_reports (
  id uuid primary key default gen_random_uuid(),
  scan_id uuid not null unique references public.scans(id) on delete cascade,
  detailed_analysis jsonb not null default '{}'::jsonb,
  threat_indicators jsonb not null default '[]'::jsonb,
  explanation text,
  recommended_actions jsonb not null default '[]'::jsonb,
  analysis_engine text,
  engine_version text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ───────────── audit log (append-only) ─────────────
create table public.audit_logs (
  id bigint generated always as identity primary key,
  occurred_at timestamptz not null default now(),
  category text not null check (category in ('user_activity','organisation_admin','membership','security','billing','platform_admin','system')),
  action text not null,
  actor_user_id uuid,
  organisation_id uuid,
  target_user_id uuid,
  target_type text,
  target_id text,
  metadata jsonb not null default '{}'::jsonb
);
create index audit_logs_org_idx on public.audit_logs (organisation_id, occurred_at desc) where organisation_id is not null;
create index audit_logs_actor_idx on public.audit_logs (actor_user_id, occurred_at desc);
create index audit_logs_category_idx on public.audit_logs (category, occurred_at desc);
create index audit_logs_occurred_idx on public.audit_logs (occurred_at);

-- ───────────── platform administration ─────────────
create table public.platform_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('super_admin','support','analyst')),
  is_active boolean not null default true,
  granted_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index platform_admins_granted_by_idx on public.platform_admins (granted_by);

create table public.platform_settings (
  key text primary key check (key ~ '^[a-z0-9_]+$'),
  value jsonb not null,
  description text,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index platform_settings_updated_by_idx on public.platform_settings (updated_by);

create table public.maintenance_status (
  id boolean primary key default true check (id),
  is_active boolean not null default false,
  message text,
  started_at timestamptz,
  expected_end_at timestamptz,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

create table public.feature_flags (
  key text primary key check (key ~ '^[a-z0-9_]+$'),
  description text,
  is_enabled boolean not null default false,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.system_incidents (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  severity text not null default 'minor' check (severity in ('minor','major','critical')),
  status text not null default 'investigating' check (status in ('investigating','identified','monitoring','resolved')),
  is_public boolean not null default true,
  started_at timestamptz not null default now(),
  resolved_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint incidents_resolved_has_time check (status <> 'resolved' or resolved_at is not null)
);
create index system_incidents_created_by_idx on public.system_incidents (created_by);
create index system_incidents_open_idx on public.system_incidents (started_at desc) where status <> 'resolved';

create table public.system_notifications (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text,
  level text not null default 'info' check (level in ('info','warning','critical')),
  audience text not null default 'all' check (audience in ('all','organisation_members')),
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  is_active boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index system_notifications_created_by_idx on public.system_notifications (created_by);

-- webhook idempotency for the billing provider (service-role only)
create table public.billing_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null check (provider in ('paystack','payfast','stripe','manual')),
  external_event_id text not null,
  event_type text not null,
  payload jsonb not null default '{}'::jsonb,
  subscription_id uuid references public.subscriptions(id) on delete set null,
  processed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (provider, external_event_id)
);
create index billing_events_subscription_idx on public.billing_events (subscription_id);
create index billing_events_created_idx on public.billing_events (created_at);

-- ───────────── updated_at triggers ─────────────
do $$
declare t text;
begin
  foreach t in array array['profiles','plans','organisations','organisation_memberships','organisation_invitations',
    'subscriptions','usage_periods','scans','scan_reports','platform_admins','platform_settings','maintenance_status',
    'feature_flags','system_incidents','system_notifications'] loop
    execute format('create trigger set_updated_at before update on public.%I for each row execute function private.set_updated_at()', t);
  end loop;
end $$;
