-- ============================================================================
-- companion_gest (Flavor inicial: Palo Alto) — Esquema PostgreSQL / Supabase
-- Alineado con docs/MVP-TAREAS-OFFLINE.md + gestión integral de agencia
-- ============================================================================

create extension if not exists "pgcrypto";

-- 1. Flavors / Agencias (Multi-tenant / Marca blanca)
create table if not exists public.flavors (
  id text primary key,
  name text not null,
  tagline text not null,
  services jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

insert into public.flavors (id, name, tagline, services)
values (
  'palo-alto',
  'Palo Alto',
  'Agencia Creativa, Marketing & Desarrollo Web',
  '["Diseño de Flyers y Videos","Diseño de Marca","Gestión de Redes","Meta & Google Ads","Desarrollo Web & Landing","E-Commerce & Mantenimiento"]'::jsonb
)
on conflict (id) do nothing;

-- 2. Perfiles del equipo (con icono único por flavor y color libre)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  flavor_id text not null references public.flavors(id) default 'palo-alto',
  display_name text not null,
  role text not null default 'Colaborador',
  -- 4 iconos iniciales: 'sparkles' | 'compass' | 'flame' | 'zap'
  profile_icon text not null check (profile_icon in ('sparkles', 'compass', 'flame', 'zap')),
  profile_color text not null default '#F6C8E4',
  status text not null default 'online' check (status in ('online', 'focus', 'meeting')),
  created_at timestamptz not null default now(),
  -- Regla de negocio: dos usuarios del mismo flavor no pueden repetir icono
  unique (flavor_id, profile_icon)
);

-- 3. Clientes + Dossier 360° (contactos, locales, protocolo, brief, ads, changelog web)
create table if not exists public.clients (
  id uuid primary key default gen_random_uuid(),
  flavor_id text not null references public.flavors(id) default 'palo-alto',
  name text not null,
  industry text not null default '',
  palette text not null default 'rose',
  next_milestone text not null default '',
  description text not null default '',
  -- Dossier operativo completo en JSONB estructurado
  dossier jsonb not null default '{
    "contacts": [],
    "locations": [],
    "responseProtocol": "",
    "brief": "",
    "communicationStrategy": "",
    "activePromos": "",
    "marketingBudget": "",
    "adsTracking": [],
    "webChangelog": []
  }'::jsonb,
  version bigint not null default 1,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 4. Tareas (con estados de agencia / publicación y asignación entre miembros)
create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  flavor_id text not null references public.flavors(id) default 'palo-alto',
  client_id uuid not null references public.clients(id) on delete cascade,
  title text not null,
  description text not null default '',
  status text not null default 'a_planificar' check (
    status in (
      'a_planificar',
      'planificada',
      'en_progreso',
      'en_revision',
      'completada',
      'descartada'
    )
  ),
  priority text not null default 'media' check (priority in ('alta', 'media', 'normal')),
  service_type text not null default 'Redes',
  day_index int not null default 0 check (day_index between 0 and 6),
  duration_days int not null default 1 check (duration_days between 1 and 7),
  start_time text not null default '10:00',
  end_time text not null default '11:30',
  due_date date,
  assigned_to uuid references public.profiles(id) on delete set null,
  created_by uuid references public.profiles(id) on delete set null,
  subtasks jsonb not null default '[]'::jsonb,
  tags text[] not null default '{}',
  has_meeting boolean not null default false,
  version bigint not null default 1,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 5. Recursos compartidos (links, herramientas, foros, docs, reportes)
create table if not exists public.resources (
  id uuid primary key default gen_random_uuid(),
  flavor_id text not null references public.flavors(id) default 'palo-alto',
  client_id uuid references public.clients(id) on delete set null,
  task_id uuid references public.tasks(id) on delete set null,
  title text not null,
  description text not null default '',
  kind text not null check (kind in ('tool', 'doc', 'forum', 'report', 'figma', 'meet', 'drive', 'github')),
  url text not null,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

-- 6. Comunicación interna de equipo
create table if not exists public.team_messages (
  id uuid primary key default gen_random_uuid(),
  flavor_id text not null references public.flavors(id) default 'palo-alto',
  channel_id text not null default 'general',
  author_id uuid references public.profiles(id) on delete set null,
  content text not null,
  linked_task_id uuid references public.tasks(id) on delete set null,
  is_meeting_invite boolean not null default false,
  created_at timestamptz not null default now()
);

-- 7. Centro de notificaciones (asignaciones, menciones, mensajes)
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  flavor_id text not null references public.flavors(id) default 'palo-alto',
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  kind text not null check (kind in ('task_assigned', 'team_message', 'status_change')),
  title text not null,
  body text not null,
  link_href text not null default '/',
  read_at timestamptz,
  created_at timestamptz not null default now()
);

-- 8. Tablas base de sincronización offline-first (MVP-TAREAS-OFFLINE.md)
create table if not exists public.sync_cursors (
  flavor_id text primary key references public.flavors(id) on delete cascade,
  last_cursor bigint not null default 0
);

insert into public.sync_cursors (flavor_id, last_cursor)
values ('palo-alto', 0)
on conflict (flavor_id) do nothing;

create table if not exists public.sync_changes (
  flavor_id text not null references public.flavors(id) on delete cascade,
  cursor bigint not null,
  entity text not null,
  entity_id uuid not null,
  version bigint not null,
  payload jsonb not null,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (flavor_id, cursor)
);

create table if not exists public.sync_receipts (
  flavor_id text not null references public.flavors(id) on delete cascade,
  mutation_id uuid not null,
  payload_hash text not null,
  result jsonb not null,
  created_at timestamptz not null default now(),
  primary key (flavor_id, mutation_id)
);

-- ============================================================================
-- Row Level Security (RLS) básica por usuario autenticado y flavor
-- ============================================================================
alter table public.flavors enable row level security;
alter table public.profiles enable row level security;
alter table public.clients enable row level security;
alter table public.tasks enable row level security;
alter table public.resources enable row level security;
alter table public.team_messages enable row level security;
alter table public.notifications enable row level security;

create policy "Authenticated read flavors" on public.flavors
  for select to authenticated using (true);

create policy "Same flavor read profiles" on public.profiles
  for select to authenticated using (
    flavor_id = (select flavor_id from public.profiles where id = auth.uid())
  );

create policy "Own profile update" on public.profiles
  for update to authenticated using (id = auth.uid());

create policy "Same flavor access clients" on public.clients
  for all to authenticated using (
    flavor_id = (select flavor_id from public.profiles where id = auth.uid())
  );

create policy "Same flavor access tasks" on public.tasks
  for all to authenticated using (
    flavor_id = (select flavor_id from public.profiles where id = auth.uid())
  );

create policy "Same flavor access resources" on public.resources
  for all to authenticated using (
    flavor_id = (select flavor_id from public.profiles where id = auth.uid())
  );

create policy "Same flavor access messages" on public.team_messages
  for all to authenticated using (
    flavor_id = (select flavor_id from public.profiles where id = auth.uid())
  );

create policy "Own notifications access" on public.notifications
  for all to authenticated using (recipient_id = auth.uid());
