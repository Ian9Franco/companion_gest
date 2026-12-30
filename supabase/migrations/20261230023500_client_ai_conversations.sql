-- Historial persistente de chats agénticos de IA por usuario y flavor
create table if not exists public.client_ai_conversations (
  id uuid primary key default gen_random_uuid(),
  flavor_id text not null,
  owner_user_id uuid not null references auth.users(id) on delete cascade,
  client_id text not null,
  client_name text not null,
  preset text not null default 'custom',
  preset_label text not null default 'Análisis',
  provider text not null,
  model_id text not null,
  title text not null,
  messages jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists client_ai_conversations_owner_recent_idx
  on public.client_ai_conversations (flavor_id, owner_user_id, updated_at desc);

alter table public.client_ai_conversations enable row level security;

comment on table public.client_ai_conversations is
  'Conversaciones multi-turno del sidebar agéntico de IA. Acceso exclusivo server-side.';
