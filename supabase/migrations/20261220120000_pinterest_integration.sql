-- Integración nativa de Pinterest API v5 en Recursos (solo lectura).
-- Convención Companion: workspace = flavor_id (verificado vía public.user_flavors).
-- SEGURIDAD: pinterest_connections NO tiene políticas SELECT para authenticated;
-- solo service_role lee/escribe tokens cifrados (AES-256-GCM en backend).

create table if not exists public.pinterest_connections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  flavor_id text not null,
  pinterest_user_id text,
  pinterest_username text not null default '',
  pinterest_avatar_url text,
  access_token_encrypted text not null,
  refresh_token_encrypted text,
  token_expires_at timestamptz,
  scopes text not null default '',
  status text not null default 'active'
    check (status in ('active', 'expired', 'error', 'disconnected')),
  last_synced_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (flavor_id, user_id)
);

create index if not exists pinterest_connections_flavor_idx
  on public.pinterest_connections (flavor_id, status);

create table if not exists public.pinterest_boards (
  id uuid primary key default gen_random_uuid(),
  connection_id uuid not null references public.pinterest_connections (id) on delete cascade,
  flavor_id text not null,
  pinterest_board_id text not null,
  name text not null,
  description text,
  cover_image_url text,
  board_url text,
  owner_username text,
  pin_count integer,
  next_bookmark text,
  synced_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (connection_id, pinterest_board_id)
);

create index if not exists pinterest_boards_flavor_idx
  on public.pinterest_boards (flavor_id, connection_id);

create table if not exists public.pinterest_pins (
  id uuid primary key default gen_random_uuid(),
  pinterest_pin_id text not null,
  board_id uuid references public.pinterest_boards (id) on delete cascade,
  connection_id uuid not null references public.pinterest_connections (id) on delete cascade,
  flavor_id text not null,
  title text,
  description text,
  image_url text,
  destination_url text,
  pinterest_url text,
  media_type text,
  pin_created_at timestamptz,
  synced_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (connection_id, pinterest_pin_id)
);

create index if not exists pinterest_pins_flavor_created_idx
  on public.pinterest_pins (flavor_id, pin_created_at desc nulls last, synced_at desc);

create index if not exists pinterest_pins_board_idx
  on public.pinterest_pins (board_id);

create table if not exists public.pinterest_favorites (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  flavor_id text not null,
  pin_id uuid not null references public.pinterest_pins (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (user_id, flavor_id, pin_id)
);

create index if not exists pinterest_favorites_user_flavor_idx
  on public.pinterest_favorites (user_id, flavor_id);

-- RLS
alter table public.pinterest_connections enable row level security;
alter table public.pinterest_boards enable row level security;
alter table public.pinterest_pins enable row level security;
alter table public.pinterest_favorites enable row level security;

-- pinterest_connections: SIN acceso directo desde cliente (tokens protegidos en backend).
drop policy if exists "pinterest_connections_service_only" on public.pinterest_connections;

-- pinterest_boards: lectura para miembros del mismo flavor.
drop policy if exists "pinterest_boards_select_flavor" on public.pinterest_boards;
create policy "pinterest_boards_select_flavor"
  on public.pinterest_boards
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.user_flavors uf
      where uf.user_id = auth.uid()
        and uf.flavor_id = pinterest_boards.flavor_id
    )
  );

-- pinterest_pins: lectura para miembros del mismo flavor.
drop policy if exists "pinterest_pins_select_flavor" on public.pinterest_pins;
create policy "pinterest_pins_select_flavor"
  on public.pinterest_pins
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.user_flavors uf
      where uf.user_id = auth.uid()
        and uf.flavor_id = pinterest_pins.flavor_id
    )
  );

-- pinterest_favorites: cada usuario gestiona sus propios favoritos dentro de su flavor.
drop policy if exists "pinterest_favorites_select_own" on public.pinterest_favorites;
create policy "pinterest_favorites_select_own"
  on public.pinterest_favorites
  for select
  to authenticated
  using (
    user_id = auth.uid()
    and exists (
      select 1
      from public.user_flavors uf
      where uf.user_id = auth.uid()
        and uf.flavor_id = pinterest_favorites.flavor_id
    )
  );

drop policy if exists "pinterest_favorites_insert_own" on public.pinterest_favorites;
create policy "pinterest_favorites_insert_own"
  on public.pinterest_favorites
  for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and exists (
      select 1
      from public.user_flavors uf
      where uf.user_id = auth.uid()
        and uf.flavor_id = pinterest_favorites.flavor_id
    )
  );

drop policy if exists "pinterest_favorites_delete_own" on public.pinterest_favorites;
create policy "pinterest_favorites_delete_own"
  on public.pinterest_favorites
  for delete
  to authenticated
  using (user_id = auth.uid());

-- Grants explícitos mínimos
revoke all on public.pinterest_connections from anon, authenticated;
grant select on public.pinterest_boards to authenticated;
grant select on public.pinterest_pins to authenticated;
grant select, insert, delete on public.pinterest_favorites to authenticated;
grant all on public.pinterest_connections, public.pinterest_boards, public.pinterest_pins, public.pinterest_favorites to service_role;
