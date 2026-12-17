-- ============================================================================
-- companion_gest — Destrabar creación de perfiles y sincronizar auth.users
-- ============================================================================

-- 1. Asegurar que exista también el flavor base 'companion'
insert into public.flavors (id, name, tagline, services)
values (
  'companion',
  'Companion Base',
  'Espacio de trabajo general',
  '["Gestión de Proyectos","Diseño","Desarrollo","Contenido"]'::jsonb
)
on conflict (id) do nothing;

-- 2. Quitar la restricción UNIQUE(flavor_id, profile_icon) que bloqueaba
--    silenciosamente el alta en public.profiles cuando dos usuarios elegían
--    el mismo icono por defecto antes de sincronizar.
alter table public.profiles
  drop constraint if exists profiles_flavor_id_profile_icon_key;

-- 3. Backfill: crear fila en public.profiles para cualquier usuario ya
--    registrado en auth.users que no la tenga (ej. Jazmín).
insert into public.profiles (
  id,
  flavor_id,
  display_name,
  email,
  role,
  profile_icon,
  profile_color,
  anydesk_id,
  status
)
select
  u.id,
  coalesce(nullif(u.raw_user_meta_data->>'flavor_id', ''), 'palo-alto'),
  coalesce(nullif(u.raw_user_meta_data->>'display_name', ''), split_part(u.email, '@', 1)),
  coalesce(u.email, ''),
  coalesce(nullif(u.raw_user_meta_data->>'role', ''), 'Colaborador'),
  case
    when (u.raw_user_meta_data->>'profile_icon') in ('sparkles', 'compass', 'flame', 'zap')
      then u.raw_user_meta_data->>'profile_icon'
    else 'sparkles'
  end,
  coalesce(nullif(u.raw_user_meta_data->>'profile_color', ''), '#D9A7A8'),
  coalesce(u.raw_user_meta_data->>'anydesk_id', ''),
  'online'
from auth.users u
where not exists (
  select 1 from public.profiles p where p.id = u.id
);
