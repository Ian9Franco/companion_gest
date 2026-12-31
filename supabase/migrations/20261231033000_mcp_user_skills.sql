-- ============================================================================
-- Migration: Skills personalizadas (privadas o compartidas en el equipo) MCP
-- Cada usuario edita y elimina únicamente sus propias skills.
-- Si `shared = true`, otros usuarios del mismo flavor pueden verlas, usarlas
-- vía MCP y clonar una copia propia.
-- Seguro de re-ejecutar (idempotente).
-- ============================================================================

create table if not exists public.mcp_user_skills (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  flavor_id text not null references public.flavors (id) on delete cascade,
  owner_name text not null default '',
  slug text not null check (slug ~ '^[a-z0-9][a-z0-9_-]{1,62}$'),
  name text not null,
  description text not null default '',
  category text not null default 'custom'
    check (category in ('performance', 'operations', 'growth', 'custom')),
  body text not null,
  tools text[] not null default '{}',
  arguments jsonb not null default '[]'::jsonb,
  shared boolean not null default false,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, flavor_id, slug)
);

-- Compatibilidad si la tabla ya existía antes de agregar shared/owner_name.
alter table public.mcp_user_skills
  add column if not exists owner_name text not null default '',
  add column if not exists shared boolean not null default false;

create index if not exists mcp_user_skills_owner_flavor_idx
  on public.mcp_user_skills (user_id, flavor_id, active);

create index if not exists mcp_user_skills_shared_flavor_idx
  on public.mcp_user_skills (flavor_id, shared, active)
  where shared = true;

alter table public.mcp_user_skills enable row level security;

grant select, insert, update, delete on public.mcp_user_skills to authenticated;
grant all on public.mcp_user_skills to service_role;

drop policy if exists "mcp_user_skills_select_own" on public.mcp_user_skills;
create policy "mcp_user_skills_select_own"
  on public.mcp_user_skills
  for select
  to authenticated
  using (
    auth.uid() = user_id
    or (
      shared = true
      and active = true
      and exists (
        select 1
        from public.user_flavors uf
        where uf.user_id = auth.uid()
          and uf.flavor_id = mcp_user_skills.flavor_id
      )
    )
  );

drop policy if exists "mcp_user_skills_insert_own" on public.mcp_user_skills;
create policy "mcp_user_skills_insert_own"
  on public.mcp_user_skills
  for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "mcp_user_skills_update_own" on public.mcp_user_skills;
create policy "mcp_user_skills_update_own"
  on public.mcp_user_skills
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "mcp_user_skills_delete_own" on public.mcp_user_skills;
create policy "mcp_user_skills_delete_own"
  on public.mcp_user_skills
  for delete
  to authenticated
  using (auth.uid() = user_id);
