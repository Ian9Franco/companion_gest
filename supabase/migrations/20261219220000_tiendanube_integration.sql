begin;

-- G1: Vínculo tienda Tiendanube <-> cliente (token cifrado en servidor AES-256-GCM).
create table public.client_store_links (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete cascade,
  flavor_id text not null references public.flavors (id) on delete cascade,
  source text not null default 'tiendanube' check (source in ('tiendanube')),
  store_id text not null,
  store_name text not null default '',
  encrypted_access_token text not null,
  scopes text not null default '',
  connected_at timestamptz not null default now(),
  last_synced_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (client_id, source)
);

create index client_store_links_flavor_idx
  on public.client_store_links (flavor_id, source);

alter table public.client_store_links enable row level security;

-- Nunca exponer encrypted_access_token al cliente autenticado: solo service_role lee/escribe.
grant all on public.client_store_links to service_role;

-- G1: Caché diaria de métricas de ventas pagadas (ART).
create table public.client_tiendanube_metrics_daily (
  client_id uuid not null references public.clients (id) on delete cascade,
  flavor_id text not null references public.flavors (id) on delete cascade,
  day date not null,
  orders_count integer not null default 0,
  gross_sales numeric(14, 2) not null default 0,
  shipping_total numeric(14, 2) not null default 0,
  currency text not null default 'ARS',
  updated_at timestamptz not null default now(),
  primary key (client_id, day)
);

create index client_tiendanube_metrics_daily_flavor_day_idx
  on public.client_tiendanube_metrics_daily (flavor_id, day desc);

alter table public.client_tiendanube_metrics_daily enable row level security;
grant select on public.client_tiendanube_metrics_daily to authenticated;
grant all on public.client_tiendanube_metrics_daily to service_role;

create policy "Read tiendanube metrics daily"
  on public.client_tiendanube_metrics_daily
  for select
  to authenticated
  using (public.client_ad_data_visible(client_id));

-- G1: Caché de últimas órdenes pagadas (hasta 50 por cliente).
create table public.client_tiendanube_orders (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete cascade,
  flavor_id text not null references public.flavors (id) on delete cascade,
  store_id text not null,
  external_order_id text not null,
  order_number text not null,
  payment_status text not null default 'paid',
  created_at_art text not null default '',
  ordered_at timestamptz not null,
  subtotal numeric(14, 2) not null default 0,
  shipping numeric(14, 2) not null default 0,
  total numeric(14, 2) not null default 0,
  currency text not null default 'ARS',
  line_items jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now(),
  unique (client_id, external_order_id)
);

create index client_tiendanube_orders_client_ordered_idx
  on public.client_tiendanube_orders (client_id, ordered_at desc);

alter table public.client_tiendanube_orders enable row level security;
grant select on public.client_tiendanube_orders to authenticated;
grant all on public.client_tiendanube_orders to service_role;

create policy "Read tiendanube orders"
  on public.client_tiendanube_orders
  for select
  to authenticated
  using (public.client_ad_data_visible(client_id));

commit;
