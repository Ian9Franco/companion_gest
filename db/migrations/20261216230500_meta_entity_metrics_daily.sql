begin;

create table public.client_ad_entity_metrics_daily (
  id uuid primary key default gen_random_uuid(),
  account_link_id uuid not null references public.client_ad_account_links (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  flavor_id text not null references public.flavors (id) on delete cascade,
  source text not null,
  entity_level text not null check (entity_level in ('campaign', 'adset', 'ad')),
  entity_id text not null,
  metric_date date not null,
  spend numeric(14, 4) not null default 0,
  currency text not null default 'USD',
  impressions bigint not null default 0,
  clicks bigint not null default 0,
  ctr numeric(10, 6),
  purchases numeric(14, 4) not null default 0,
  roas numeric(14, 6),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint client_ad_entity_metrics_daily_unique unique (
    account_link_id,
    entity_level,
    entity_id,
    metric_date
  )
);

create index client_ad_entity_metrics_daily_client_idx
  on public.client_ad_entity_metrics_daily (client_id, source, entity_level, metric_date desc);

alter table public.client_ad_entity_metrics_daily enable row level security;

grant select on public.client_ad_entity_metrics_daily to authenticated;
grant all on public.client_ad_entity_metrics_daily to service_role;

create policy "Read ad entity metrics daily"
  on public.client_ad_entity_metrics_daily
  for select
  to authenticated
  using (public.client_ad_data_visible(client_id));

commit;