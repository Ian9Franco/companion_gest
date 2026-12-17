-- ============================================================================
-- companion_gest (Flavor: Palo Alto) — Campañas Activas e Historial de Presupuesto v5
-- ============================================================================

create table if not exists public.client_campaigns (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  name text not null,
  channel text not null check (channel in ('Meta Ads', 'Google Ads', 'Mailing', 'YouTube', 'TikTok Ads')),
  monthly_budget text not null default '',
  status text not null default 'activa' check (status in ('activa', 'pausada')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.client_budget_changelog (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  target text not null,
  previous_value text not null,
  new_value text not null,
  changed_by text not null,
  changed_at timestamptz not null default now()
);

alter table public.client_campaigns enable row level security;
alter table public.client_budget_changelog enable row level security;

create policy "Same flavor client_campaigns" on public.client_campaigns
  for all to authenticated using (
    exists (
      select 1 from public.clients c
      join public.profiles p on p.flavor_id = c.flavor_id
      where c.id = client_campaigns.client_id and p.id = auth.uid()
    )
  );

create policy "Same flavor client_budget_changelog" on public.client_budget_changelog
  for all to authenticated using (
    exists (
      select 1 from public.clients c
      join public.profiles p on p.flavor_id = c.flavor_id
      where c.id = client_budget_changelog.client_id and p.id = auth.uid()
    )
  );
