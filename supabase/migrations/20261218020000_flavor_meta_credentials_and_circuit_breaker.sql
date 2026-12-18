begin;

-- Per-flavor Meta Ads credentials encrypted at rest (AES-256-GCM, AAD includes
-- the flavor id). Only the service role can touch this table: RLS is enabled
-- with no policies and anon/authenticated lose every privilege.
create table if not exists public.flavor_meta_credentials (
  flavor_id text primary key references public.flavors (id) on delete cascade,
  encrypted_token text not null,
  token_fingerprint text not null,
  status text not null default 'active' check (status in ('active', 'invalid')),
  last_error_code text,
  last_validated_at timestamptz,
  last_test_at timestamptz,
  detected_accounts jsonb not null default '[]'::jsonb
    constraint flavor_meta_credentials_detected_accounts_is_array
    check (jsonb_typeof(detected_accounts) = 'array'),
  detected_accounts_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.flavor_meta_credentials enable row level security;

revoke all on table public.flavor_meta_credentials from public, anon, authenticated;
grant all on table public.flavor_meta_credentials to service_role;

-- Never publish encrypted credentials to Supabase Realtime.
do $$
begin
  if exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'flavor_meta_credentials'
  ) then
    execute 'alter publication supabase_realtime drop table public.flavor_meta_credentials';
  end if;
end
$$;

-- Sliding-window guard for POST /api/meta/credentials/test (max 5 attempts per
-- 10 minutes and at least 30 seconds between tests, per flavor). Stores no
-- token material, only timestamps.
create table if not exists public.flavor_meta_credential_tests (
  id bigserial primary key,
  flavor_id text not null references public.flavors (id) on delete cascade,
  attempted_at timestamptz not null default now()
);

create index if not exists flavor_meta_credential_tests_flavor_time_idx
  on public.flavor_meta_credential_tests (flavor_id, attempted_at desc);

alter table public.flavor_meta_credential_tests enable row level security;

revoke all on table public.flavor_meta_credential_tests from public, anon, authenticated;
grant all on table public.flavor_meta_credential_tests to service_role;

do $$
begin
  if exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'flavor_meta_credential_tests'
  ) then
    execute 'alter publication supabase_realtime drop table public.flavor_meta_credential_tests';
  end if;
end
$$;

-- Persistent circuit breaker + attempt/usage telemetry per flavor.
alter table public.meta_sync_status
  add column if not exists rate_limited_until timestamptz,
  add column if not exists usage_peak_pct numeric,
  add column if not exists last_attempt_at timestamptz,
  add column if not exists last_error_code text;

-- Per-client attempt timestamp so cooldowns can use the equivalent of
-- greatest(last_synced_at, last_attempt_at) even when a sync fails or is
-- rate-limited before a successful sync timestamp is written.
alter table public.client_ad_account_links
  add column if not exists last_attempt_at timestamptz;

commit;
