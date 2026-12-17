-- ============================================================================
-- companion_gest — Fix RLS recursivo en profiles + Sync compartido de workspace
-- ============================================================================

-- 1. Función SECURITY DEFINER para consultar flavor_id sin recursión RLS
create or replace function public.current_user_flavor()
returns text
language sql
security definer
set search_path = public
stable
as $$
  select flavor_id from public.profiles where id = auth.uid() limit 1;
$$;

-- 2. Reemplazar política recursiva en public.profiles
drop policy if exists "Same flavor read profiles" on public.profiles;
create policy "Same flavor read profiles" on public.profiles
  for select to authenticated using (
    id = auth.uid() or flavor_id = public.current_user_flavor()
  );

-- 3. Tabla compartida por flavor para sincronizar clientes, tareas, recursos,
--    mensajes del equipo e historial entre todos los integrantes en tiempo real.
create table if not exists public.workspace_snapshots (
  flavor_id text primary key references public.flavors(id) on delete cascade,
  clients jsonb not null default '[]'::jsonb,
  tasks jsonb not null default '[]'::jsonb,
  resources jsonb not null default '[]'::jsonb,
  messages jsonb not null default '[]'::jsonb,
  audit_log jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.workspace_snapshots enable row level security;

drop policy if exists "Same flavor access workspace_snapshots" on public.workspace_snapshots;
create policy "Same flavor access workspace_snapshots" on public.workspace_snapshots
  for all to authenticated
  using (flavor_id = public.current_user_flavor())
  with check (flavor_id = public.current_user_flavor());

-- 4. Habilitar Realtime para perfiles y workspace_snapshots
do $$
begin
  alter publication supabase_realtime add table public.profiles;
exception
  when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.workspace_snapshots;
exception
  when duplicate_object then null;
end $$;
