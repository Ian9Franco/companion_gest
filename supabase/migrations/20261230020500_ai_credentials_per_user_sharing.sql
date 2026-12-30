-- Permite que cualquier miembro cargue su propia API key ligada a su usuario
-- y elija opcionalmente si compartirla con el resto del equipo del flavor.
alter table public.flavor_ai_credentials
  add column if not exists owner_user_id uuid references auth.users(id) on delete cascade,
  add column if not exists owner_name text,
  add column if not exists is_shared boolean not null default false;

-- Eliminar la restricción única antigua (flavor_id, provider) si existe
alter table public.flavor_ai_credentials
  drop constraint if exists flavor_ai_credentials_flavor_id_provider_key;

-- Cada usuario puede tener 1 key por proveedor dentro de cada flavor
create unique index if not exists flavor_ai_credentials_flavor_owner_provider_idx
  on public.flavor_ai_credentials (flavor_id, owner_user_id, provider)
  where owner_user_id is not null;

-- Compatibilidad para credenciales legacy sin dueño asignado
create unique index if not exists flavor_ai_credentials_flavor_legacy_provider_idx
  on public.flavor_ai_credentials (flavor_id, provider)
  where owner_user_id is null;

create index if not exists flavor_ai_credentials_flavor_shared_idx
  on public.flavor_ai_credentials (flavor_id, is_shared, enabled);
