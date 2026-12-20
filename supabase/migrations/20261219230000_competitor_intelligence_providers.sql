begin;

-- Competidores monitoreados por cliente (Instagram público).
-- No se atan proveedores fijos por cliente: el Provider Manager decide en runtime.
create table public.client_competitors (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete cascade,
  flavor_id text not null references public.flavors (id) on delete cascade,
  instagram_username text not null,
  display_name text not null default '',
  profile_url text not null,
  active boolean not null default true,
  last_provider text check (last_provider in ('bright_data', 'instagapi', 'apify')),
  last_synced_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (client_id, instagram_username)
);

create index client_competitors_flavor_active_idx
  on public.client_competitors (flavor_id, active);

create index client_competitors_client_active_idx
  on public.client_competitors (client_id, active);

alter table public.client_competitors enable row level security;

grant select on public.client_competitors to authenticated;
grant all on public.client_competitors to service_role;

create policy "Read client competitors"
  on public.client_competitors
  for select
  to authenticated
  using (public.client_ad_data_visible(client_id));

-- Publicaciones de competidores deduplicadas por (competitor_id, platform_post_id).
create table public.competitor_posts (
  id uuid primary key default gen_random_uuid(),
  competitor_id uuid not null references public.client_competitors (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  flavor_id text not null references public.flavors (id) on delete cascade,
  platform_post_id text not null,
  media_type text not null default 'POST',
  permalink text,
  thumbnail_url text,
  media_url text,
  caption text,
  published_at timestamptz,
  likes_count integer,
  comments_count integer,
  views_count integer,
  source_provider text not null check (source_provider in ('bright_data', 'instagapi', 'apify')),
  raw_metadata jsonb not null default '{}'::jsonb,
  fetched_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (competitor_id, platform_post_id)
);

create index competitor_posts_competitor_published_idx
  on public.competitor_posts (competitor_id, published_at desc nulls last);

create index competitor_posts_client_fetched_idx
  on public.competitor_posts (client_id, fetched_at desc);

alter table public.competitor_posts enable row level security;

grant select on public.competitor_posts to authenticated;
grant all on public.competitor_posts to service_role;

create policy "Read competitor posts"
  on public.competitor_posts
  for select
  to authenticated
  using (public.client_ad_data_visible(client_id));

-- Contador mensual de cuota y circuit breaker por proveedor (solo servidor).
create table public.instagram_provider_usage (
  provider text not null check (provider in ('bright_data', 'instagapi', 'apify')),
  period_month text not null check (period_month ~ '^\d{4}-\d{2}$'),
  unit_type text not null check (unit_type in ('records', 'requests', 'usd_micros')),
  used_units bigint not null default 0 check (used_units >= 0),
  quota_limit bigint not null check (quota_limit > 0),
  alert_threshold_pct integer not null default 80 check (alert_threshold_pct between 1 and 100),
  alert_triggered_at timestamptz,
  consecutive_failures integer not null default 0 check (consecutive_failures >= 0),
  circuit_open_until timestamptz,
  last_error text,
  last_success_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (provider, period_month)
);

alter table public.instagram_provider_usage enable row level security;

-- Solo el servidor (service_role) lee y actualiza cuotas y estado de circuit breaker.
grant all on public.instagram_provider_usage to service_role;

-- Historial de extracciones para auditar estabilidad, latencia y consumo por proveedor.
create table public.instagram_extraction_runs (
  id uuid primary key default gen_random_uuid(),
  competitor_id uuid references public.client_competitors (id) on delete set null,
  client_id uuid references public.clients (id) on delete cascade,
  flavor_id text not null references public.flavors (id) on delete cascade,
  instagram_username text not null,
  provider text not null check (provider in ('bright_data', 'instagapi', 'apify')),
  operation text not null check (operation in ('profile', 'posts')),
  status text not null check (status in ('success', 'error', 'skipped_quota', 'skipped_circuit')),
  units_consumed integer not null default 0 check (units_consumed >= 0),
  items_returned integer not null default 0 check (items_returned >= 0),
  items_new integer not null default 0 check (items_new >= 0),
  duration_ms integer check (duration_ms is null or duration_ms >= 0),
  error_message text,
  created_at timestamptz not null default now()
);

create index instagram_extraction_runs_flavor_created_idx
  on public.instagram_extraction_runs (flavor_id, created_at desc);

create index instagram_extraction_runs_provider_created_idx
  on public.instagram_extraction_runs (provider, created_at desc);

alter table public.instagram_extraction_runs enable row level security;

grant all on public.instagram_extraction_runs to service_role;

commit;
