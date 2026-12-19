begin;

-- Caché persistente del feed IG orgánico (Apify). Lectura instantánea en ficha; sync manual o cron.
create table public.client_instagram_organic_cache (
  client_id uuid primary key references public.clients (id) on delete cascade,
  flavor_id text not null references public.flavors (id) on delete cascade,
  instagram_username text not null default '',
  posts_limit integer not null default 4 check (posts_limit between 1 and 12),
  posts jsonb not null default '[]'::jsonb,
  stories jsonb not null default '[]'::jsonb,
  stories_note text,
  hints jsonb not null default '[]'::jsonb,
  sync_status text not null default 'idle' check (sync_status in ('idle', 'syncing', 'error')),
  last_sync_source text check (last_sync_source in ('manual', 'cron')),
  last_error text,
  last_synced_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index client_instagram_organic_cache_flavor_sync_idx
  on public.client_instagram_organic_cache (flavor_id, last_synced_at desc nulls last);

alter table public.client_instagram_organic_cache enable row level security;

grant select on public.client_instagram_organic_cache to authenticated;
grant all on public.client_instagram_organic_cache to service_role;

create policy "Read instagram organic cache"
  on public.client_instagram_organic_cache
  for select
  to authenticated
  using (public.client_ad_data_visible(client_id));

commit;