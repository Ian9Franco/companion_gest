begin;

-- Links a client to an external ad account (Meta today; google, tiendanube, etc. later).
create table public.client_ad_account_links (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete cascade,
  flavor_id text not null references public.flavors (id) on delete cascade,
  source text not null check (source in ('meta', 'google', 'ga4', 'tiendanube')),
  external_account_id text not null,
  name text not null default '',
  active boolean not null default true,
  last_synced_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id) on delete set null,
  constraint client_ad_account_links_external_id_chk check (
    external_account_id ~ '^act_[0-9]+$' or source <> 'meta'
  ),
  constraint client_ad_account_links_unique unique (client_id, source, external_account_id)
);

create index client_ad_account_links_client_idx
  on public.client_ad_account_links (client_id)
  where active;

create index client_ad_account_links_sync_idx
  on public.client_ad_account_links (source, active)
  where active;

-- Daily aggregated ad metrics (no PII).
create table public.client_ad_metrics_daily (
  id uuid primary key default gen_random_uuid(),
  account_link_id uuid not null references public.client_ad_account_links (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  flavor_id text not null references public.flavors (id) on delete cascade,
  source text not null,
  metric_date date not null,
  spend numeric(14, 4) not null default 0,
  currency text not null default 'USD',
  impressions bigint not null default 0,
  reach bigint,
  clicks bigint not null default 0,
  ctr numeric(10, 6),
  cpc numeric(14, 6),
  cpm numeric(14, 6),
  results numeric(14, 4),
  conversions numeric(14, 4),
  actions jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint client_ad_metrics_daily_unique unique (account_link_id, metric_date)
);

create index client_ad_metrics_daily_client_date_idx
  on public.client_ad_metrics_daily (client_id, source, metric_date desc);

alter table public.client_ad_account_links enable row level security;
alter table public.client_ad_metrics_daily enable row level security;

grant select, insert, update, delete on public.client_ad_account_links to authenticated;
grant select on public.client_ad_metrics_daily to authenticated;
grant all on public.client_ad_account_links, public.client_ad_metrics_daily to service_role;

create or replace function public.is_flavor_admin(p_flavor text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.profiles p
    join public.user_flavors uf on uf.user_id = p.id and uf.flavor_id = p_flavor
    where p.id = auth.uid()
      and p.approval_status = 'approved'
      and (uf.role = 'admin' or p.app_role = 'admin')
  );
$$;

revoke all on function public.is_flavor_admin(text) from public, anon;
grant execute on function public.is_flavor_admin(text) to authenticated;

create or replace function public.client_ad_data_visible(p_client_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.clients c
    where c.id = p_client_id
      and c.flavor_id = public.current_user_flavor()
      and c.deleted_at is null
      and (
        public.client_visible(c.id)
        or public.is_flavor_admin(c.flavor_id)
      )
  );
$$;

revoke all on function public.client_ad_data_visible(uuid) from public, anon;
grant execute on function public.client_ad_data_visible(uuid) to authenticated;

create policy "Read ad account links"
  on public.client_ad_account_links
  for select
  to authenticated
  using (public.client_ad_data_visible(client_id));

create policy "Admins manage ad account links"
  on public.client_ad_account_links
  for all
  to authenticated
  using (
    flavor_id = public.current_user_flavor()
    and public.is_flavor_admin(flavor_id)
    and exists (
      select 1 from public.clients c
      where c.id = client_id and c.flavor_id = flavor_id and c.deleted_at is null
    )
  )
  with check (
    flavor_id = public.current_user_flavor()
    and public.is_flavor_admin(flavor_id)
    and exists (
      select 1 from public.clients c
      where c.id = client_id and c.flavor_id = flavor_id and c.deleted_at is null
    )
  );

create policy "Read ad metrics daily"
  on public.client_ad_metrics_daily
  for select
  to authenticated
  using (public.client_ad_data_visible(client_id));

commit;