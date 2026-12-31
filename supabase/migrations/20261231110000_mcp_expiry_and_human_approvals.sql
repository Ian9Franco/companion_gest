begin;

-- 1) Expiración automática para tokens MCP (`agent_api_keys`).
alter table public.agent_api_keys
  add column if not exists expires_at timestamptz default (now() + interval '30 days');

-- Dar 30 días de gracia a tokens activos existentes sin fecha de expiración.
update public.agent_api_keys
set expires_at = now() + interval '30 days'
where expires_at is null
  and enabled = true
  and revoked_at is null;

create index if not exists agent_api_keys_active_expiry_idx
  on public.agent_api_keys (expires_at)
  where enabled = true and revoked_at is null;

-- 2) Cola de aprobación humana (Human-in-the-Loop) para acciones críticas MCP.
create table if not exists public.mcp_pending_actions (
  id uuid primary key default gen_random_uuid(),
  flavor_id text not null references public.flavors(id) on delete cascade,
  key_id uuid not null references public.agent_api_keys(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  agent_label text not null default '',
  author_badge text not null default '',
  tool_name text not null,
  args jsonb not null default '{}'::jsonb,
  summary text not null default '',
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'expired')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '24 hours'),
  decided_by uuid references auth.users(id) on delete set null,
  decided_at timestamptz,
  result jsonb
);

create index if not exists mcp_pending_actions_flavor_status_idx
  on public.mcp_pending_actions (flavor_id, status, created_at desc);

alter table public.mcp_pending_actions enable row level security;
revoke all on public.mcp_pending_actions from public, anon, authenticated;
grant all on public.mcp_pending_actions to service_role;

commit;
