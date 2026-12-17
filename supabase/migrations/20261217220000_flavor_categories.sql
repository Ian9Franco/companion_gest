-- Team-managed industry (rubro) and resource category lists per flavor.

begin;

create table if not exists public.flavor_categories (
  id uuid primary key default gen_random_uuid(),
  flavor_id text not null references public.flavors (id) on delete cascade,
  kind text not null check (kind in ('industry', 'resource')),
  name text not null,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create unique index if not exists flavor_categories_flavor_kind_name_uidx
  on public.flavor_categories (flavor_id, kind, lower(btrim(name)));

create index if not exists flavor_categories_flavor_kind_idx
  on public.flavor_categories (flavor_id, kind);

alter table public.flavor_categories enable row level security;

grant select, insert, delete on table public.flavor_categories to authenticated;
revoke truncate on table public.flavor_categories from anon, authenticated;

drop policy if exists "Flavor members read categories" on public.flavor_categories;
create policy "Flavor members read categories"
  on public.flavor_categories
  for select
  to authenticated
  using (
    flavor_id = (select public.current_user_flavor())
    and client_access.eligible((select auth.uid()), flavor_id)
  );

drop policy if exists "Flavor members insert categories" on public.flavor_categories;
create policy "Flavor members insert categories"
  on public.flavor_categories
  for insert
  to authenticated
  with check (
    flavor_id = (select public.current_user_flavor())
    and client_access.eligible((select auth.uid()), flavor_id)
  );

drop policy if exists "Flavor members delete categories" on public.flavor_categories;
create policy "Flavor members delete categories"
  on public.flavor_categories
  for delete
  to authenticated
  using (
    flavor_id = (select public.current_user_flavor())
    and client_access.eligible((select auth.uid()), flavor_id)
  );

-- Seed default rubros and resource categories for every existing flavor.
insert into public.flavor_categories (flavor_id, kind, name)
select f.id, seed.kind, seed.name
from public.flavors f
cross join (
  values
    ('industry', 'Gastronomía'),
    ('industry', 'Indumentaria'),
    ('industry', 'Salud'),
    ('industry', 'Propiedades'),
    ('industry', 'Arquitectura & Diseño'),
    ('industry', 'E-Commerce'),
    ('industry', 'Tecnología & Fintech'),
    ('industry', 'Otros'),
    ('resource', 'Procedimientos'),
    ('resource', 'Soluciones'),
    ('resource', 'IA'),
    ('resource', 'Tips'),
    ('resource', 'Links útiles'),
    ('resource', 'Incidentes frecuentes'),
    ('resource', 'Meta Ads'),
    ('resource', 'Google Ads'),
    ('resource', 'Ecommerce')
) as seed(kind, name)
where not exists (
  select 1
  from public.flavor_categories fc
  where fc.flavor_id = f.id
    and fc.kind = seed.kind
    and lower(btrim(fc.name)) = lower(btrim(seed.name))
);

commit;