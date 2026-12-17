-- ============================================================================
-- companion_gest (Flavor: Palo Alto) — Planificador por Cliente v3
-- Agrega tipo de contenido (facturación diferenciada), plataformas de publicación,
-- notas públicas/internas y fecha mensual/anual para informes PDF.
-- ============================================================================

alter table public.tasks
  add column if not exists content_type text not null default 'Diseño'
    check (content_type in ('Video', 'Flyer', 'Diseño', 'Carrusel', 'Mailing', 'Web', 'Otro')),
  add column if not exists platforms text[] not null default '{}',
  add column if not exists notes text not null default '',
  add column if not exists internal_notes text not null default '',
  add column if not exists plan_year int not null default 2026,
  add column if not exists plan_month int not null default 11 check (plan_month between 0 and 11),
  add column if not exists plan_day int not null default 11 check (plan_day between 1 and 31);

create index if not exists idx_tasks_client_period
  on public.tasks (client_id, plan_year, plan_month, plan_day);
