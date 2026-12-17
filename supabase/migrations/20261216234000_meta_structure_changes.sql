begin;

-- Audit log of Meta Ads structure changes (campaigns, ad sets, ads) per sync run.
-- Strictly read-only mirror (no PII).
create table public.client_ad_structure_changes (
  id uuid primary key default gen_random_uuid(),
  account_link_id uuid not null references public.client_ad_account_links (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  flavor_id text not null references public.flavors (id) on delete cascade,
  source text not null default 'meta',
  sync_date date not null,
  synced_at timestamptz not null default now(),
  change_kind text not null check (change_kind in ('added', 'deactivated', 'changed')),
  entity_level text not null check (entity_level in ('campaign', 'adset', 'ad')),
  external_id text not null,
  entity_name text not null,
  changed_fields jsonb not null default '[]'::jsonb,
  field_diffs jsonb not null default '[]'::jsonb,
  actor_name text,
  created_at timestamptz not null default now(),
  constraint client_ad_structure_changes_unique unique (
    account_link_id,
    sync_date,
    change_kind,
    entity_level,
    external_id
  )
);

create index client_ad_structure_changes_client_idx
  on public.client_ad_structure_changes (client_id, source, sync_date desc, synced_at desc);

create index client_ad_structure_changes_flavor_date_idx
  on public.client_ad_structure_changes (flavor_id, source, sync_date desc, synced_at desc);

alter table public.client_ad_structure_changes enable row level security;

grant select on public.client_ad_structure_changes to authenticated;
grant all on public.client_ad_structure_changes to service_role;

create policy "Read ad structure changes"
  on public.client_ad_structure_changes
  for select
  to authenticated
  using (public.client_ad_data_visible(client_id));

commit;
