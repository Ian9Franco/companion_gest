-- MCP Fase 1: API keys por usuario y por agente para conectar modelos externos (Antigravity, Cursor, Claude, Grok).
-- Las claves se guardan exclusivamente como hash SHA-256; el token crudo solo se muestra al crearlo.

create table if not exists public.agent_api_keys (
  id uuid primary key default gen_random_uuid(),
  flavor_id text not null references public.flavors(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  owner_name text not null default '',
  agent_label text not null check (char_length(trim(agent_label)) between 1 and 60),
  token_hash text not null unique,
  token_prefix text not null,
  scopes text[] not null default array[
    'clients:read',
    'clients:write',
    'tasks:read',
    'tasks:write',
    'resources:read',
    'resources:write'
  ]::text[],
  enabled boolean not null default true,
  last_used_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists agent_api_keys_user_flavor_idx
  on public.agent_api_keys (user_id, flavor_id, created_at desc);

create index if not exists agent_api_keys_active_hash_idx
  on public.agent_api_keys (token_hash)
  where enabled = true and revoked_at is null;

alter table public.agent_api_keys enable row level security;

comment on table public.agent_api_keys is
  'Tokens MCP por usuario y agencia (hash SHA-256). Acceso exclusivo server-side vía service role.';
