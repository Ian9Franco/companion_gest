begin;

-- 1) Soft-archive para recursos (usado por `archive_resource` en MCP).
alter table public.resources
  add column if not exists deleted_at timestamptz;

create index if not exists resources_flavor_active_idx
  on public.resources (flavor_id, pinned desc, updated_at desc)
  where deleted_at is null;

-- 2) Rate limit persistente por token MCP.
create table if not exists public.mcp_rate_limits (
  key_id uuid not null references public.agent_api_keys(id) on delete cascade,
  window_start timestamptz not null,
  request_count integer not null default 0,
  primary key (key_id, window_start)
);

alter table public.mcp_rate_limits enable row level security;
revoke all on public.mcp_rate_limits from public, anon, authenticated;
grant all on public.mcp_rate_limits to service_role;

create or replace function public.check_mcp_rate_limit(
  p_key_id uuid,
  p_window_seconds integer default 60,
  p_max_requests integer default 120
)
returns table(allowed boolean, current_count integer, reset_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_win_secs integer := greatest(10, least(3600, coalesce(p_window_seconds, 60)));
  v_max_req integer := greatest(1, least(10000, coalesce(p_max_requests, 120)));
  v_bucket bigint := floor(extract(epoch from now()) / v_win_secs)::bigint;
  v_window_start timestamptz := to_timestamp(v_bucket * v_win_secs);
  v_reset_at timestamptz := v_window_start + make_interval(secs => v_win_secs);
  v_count integer;
begin
  insert into public.mcp_rate_limits as r (key_id, window_start, request_count)
  values (p_key_id, v_window_start, 1)
  on conflict (key_id, window_start)
  do update set request_count = r.request_count + 1
  returning r.request_count into v_count;

  -- Limpieza oportunista de ventanas antiguas (> 24h).
  delete from public.mcp_rate_limits
  where window_start < now() - interval '24 hours';

  return query select (v_count <= v_max_req), v_count, v_reset_at;
end;
$$;

revoke all on function public.check_mcp_rate_limit(uuid, integer, integer) from public, anon, authenticated;
grant execute on function public.check_mcp_rate_limit(uuid, integer, integer) to service_role;

-- 3) Nuevos scopes de Planificador (`planner:read`, `planner:write`) en `agent_api_keys`.
alter table public.agent_api_keys
  alter column scopes set default array[
    'clients:read',
    'clients:write',
    'tasks:read',
    'tasks:write',
    'planner:read',
    'planner:write',
    'resources:read',
    'resources:write'
  ]::text[];

-- Mapear keys existentes con todos los permisos previos (o vacías) al nuevo set completo.
update public.agent_api_keys
set scopes = array[
  'clients:read',
  'clients:write',
  'tasks:read',
  'tasks:write',
  'planner:read',
  'planner:write',
  'resources:read',
  'resources:write'
]::text[]
where coalesce(cardinality(scopes), 0) = 0
   or (
     scopes @> array[
       'clients:read',
       'clients:write',
       'tasks:read',
       'tasks:write',
       'resources:read',
       'resources:write'
     ]::text[]
   );

commit;
