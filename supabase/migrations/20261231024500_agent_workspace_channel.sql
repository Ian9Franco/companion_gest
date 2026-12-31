-- Canal limpio de coordinación entre agentes MCP (invisible en la vista humana principal, auditable bajo demanda).

create table if not exists public.agent_workspace_messages (
  id uuid primary key default gen_random_uuid(),
  flavor_id text not null references public.flavors(id) on delete cascade,
  client_id uuid references public.clients(id) on delete set null,
  from_user_id uuid not null references auth.users(id) on delete cascade,
  from_agent_badge text not null,
  to_agent_label text,
  kind text not null default 'chat' check (kind in ('chat', 'handoff', 'status')),
  status text not null default 'open' check (status in ('open', 'done')),
  body text not null check (char_length(trim(body)) between 1 and 4000),
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create index if not exists agent_workspace_flavor_created_idx
  on public.agent_workspace_messages (flavor_id, created_at desc);

create index if not exists agent_workspace_open_handoffs_idx
  on public.agent_workspace_messages (flavor_id, status, kind)
  where status = 'open';

alter table public.agent_workspace_messages enable row level security;

comment on table public.agent_workspace_messages is
  'Canal de coordinación y handoffs entre agentes MCP por agencia. Acceso server-side vía service role.';
