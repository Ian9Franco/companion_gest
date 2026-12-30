-- Etapa 2A: Credenciales BYOK de IA cifradas por flavor + historial auditable de ejecuciones
create table if not exists public.flavor_ai_credentials (
  id uuid primary key default gen_random_uuid(),
  flavor_id text not null,
  provider text not null check (provider in ('gemini', 'openrouter')),
  model_id text not null,
  encrypted_api_key text not null,
  key_fingerprint text not null,
  key_last4 text not null,
  enabled boolean not null default true,
  daily_request_limit integer not null default 100 check (daily_request_limit > 0 and daily_request_limit <= 5000),
  last_tested_at timestamptz,
  last_error text,
  updated_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (flavor_id, provider)
);

alter table public.flavor_ai_credentials enable row level security;

comment on table public.flavor_ai_credentials is
  'API keys BYOK de IA (Gemini / OpenRouter) cifradas con AES-256-GCM y AAD ligado a flavor_id. Acceso exclusivo server-side.';

create table if not exists public.client_ai_runs (
  id uuid primary key default gen_random_uuid(),
  flavor_id text not null,
  client_id text,
  preset text not null,
  window_days integer not null default 7,
  provider text not null check (provider in ('gemini', 'openrouter')),
  model_id text not null,
  output_format text not null default 'markdown' check (output_format in ('markdown', 'json')),
  output_text text,
  output_json jsonb,
  prompt_tokens integer,
  completion_tokens integer,
  latency_ms integer,
  triggered_by text not null default 'manual' check (triggered_by in ('manual', 'cron')),
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

create index if not exists client_ai_runs_flavor_day_idx
  on public.client_ai_runs (flavor_id, created_at desc);

create index if not exists client_ai_runs_client_recent_idx
  on public.client_ai_runs (flavor_id, client_id, created_at desc);

alter table public.client_ai_runs enable row level security;

comment on table public.client_ai_runs is
  'Historial auditable de ejecuciones de IA in-app (trazabilidad Etapa 2 y memoria histórica Etapa 3).';
