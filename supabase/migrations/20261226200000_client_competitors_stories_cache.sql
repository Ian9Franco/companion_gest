begin;

-- Caché de historias activas (24 h) por competidor, consultadas bajo demanda vía InstaGapi.
alter table public.client_competitors
  add column if not exists stories jsonb not null default '[]'::jsonb,
  add column if not exists stories_note text,
  add column if not exists stories_synced_at timestamptz;

commit;