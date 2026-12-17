-- ============================================================================
-- companion_gest (Flavor: Palo Alto) — Esquema Normalizado y Escalable v2
-- Separa contactos, locales, solapas personalizadas, Ads y changelog web
-- en tablas relacionales independientes para escalar por cliente y rubro.
-- ============================================================================

-- 1. Ampliar clientes con rubro normalizado y campos de estrategia
alter table public.clients
  add column if not exists industry_category text not null default 'Otros',
  add column if not exists response_protocol text not null default '',
  add column if not exists brief text not null default '',
  add column if not exists communication_strategy text not null default '',
  add column if not exists active_promos text not null default '',
  add column if not exists marketing_budget text not null default '';

create index if not exists idx_clients_flavor_category
  on public.clients (flavor_id, industry_category);

-- 2. Contactos por cliente (múltiples teléfonos / emails)
create table if not exists public.client_contacts (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  label text not null,
  phone text not null,
  email text,
  created_at timestamptz not null default now()
);

-- 3. Locales / Sucursales por cliente
create table if not exists public.client_locations (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  address text not null,
  notes text default '',
  created_at timestamptz not null default now()
);

-- 4. Solapas personalizadas en la vista 360° del cliente
create table if not exists public.client_custom_tabs (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  title text not null,
  content text not null default '',
  sort_order int not null default 0,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 5. Seguimiento de campañas (Meta Ads, Google Ads, Mailing, YouTube, TikTok)
create table if not exists public.client_ads_tracking (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  channel text not null check (channel in ('Meta Ads', 'Google Ads', 'Mailing', 'YouTube', 'TikTok Ads')),
  period text not null,
  spend text not null default '',
  notes text not null default '',
  created_at timestamptz not null default now()
);

-- 6. Changelog del sitio web / landing / e-commerce del cliente
create table if not exists public.client_web_changelog (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  deploy_date date not null default current_date,
  version text not null,
  summary text not null,
  author_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

-- 7. Asignaciones múltiples por tarea (N:M entre tasks y profiles)
create table if not exists public.task_assignees (
  task_id uuid not null references public.tasks(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  assigned_at timestamptz not null default now(),
  primary key (task_id, profile_id)
);

-- 8. Subtareas normalizadas
create table if not exists public.task_subtasks (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  title text not null,
  done boolean not null default false,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

-- RLS para las nuevas tablas (acceso por flavor del usuario autenticado)
alter table public.client_contacts enable row level security;
alter table public.client_locations enable row level security;
alter table public.client_custom_tabs enable row level security;
alter table public.client_ads_tracking enable row level security;
alter table public.client_web_changelog enable row level security;
alter table public.task_assignees enable row level security;
alter table public.task_subtasks enable row level security;

create policy "Same flavor client_contacts" on public.client_contacts
  for all to authenticated using (
    exists (
      select 1 from public.clients c
      join public.profiles p on p.flavor_id = c.flavor_id
      where c.id = client_contacts.client_id and p.id = auth.uid()
    )
  );

create policy "Same flavor client_locations" on public.client_locations
  for all to authenticated using (
    exists (
      select 1 from public.clients c
      join public.profiles p on p.flavor_id = c.flavor_id
      where c.id = client_locations.client_id and p.id = auth.uid()
    )
  );

create policy "Same flavor client_custom_tabs" on public.client_custom_tabs
  for all to authenticated using (
    exists (
      select 1 from public.clients c
      join public.profiles p on p.flavor_id = c.flavor_id
      where c.id = client_custom_tabs.client_id and p.id = auth.uid()
    )
  );

create policy "Same flavor client_ads_tracking" on public.client_ads_tracking
  for all to authenticated using (
    exists (
      select 1 from public.clients c
      join public.profiles p on p.flavor_id = c.flavor_id
      where c.id = client_ads_tracking.client_id and p.id = auth.uid()
    )
  );

create policy "Same flavor client_web_changelog" on public.client_web_changelog
  for all to authenticated using (
    exists (
      select 1 from public.clients c
      join public.profiles p on p.flavor_id = c.flavor_id
      where c.id = client_web_changelog.client_id and p.id = auth.uid()
    )
  );

create policy "Same flavor task_assignees" on public.task_assignees
  for all to authenticated using (
    exists (
      select 1 from public.tasks t
      join public.profiles p on p.flavor_id = t.flavor_id
      where t.id = task_assignees.task_id and p.id = auth.uid()
    )
  );

create policy "Same flavor task_subtasks" on public.task_subtasks
  for all to authenticated using (
    exists (
      select 1 from public.tasks t
      join public.profiles p on p.flavor_id = t.flavor_id
      where t.id = task_subtasks.task_id and p.id = auth.uid()
    )
  );
