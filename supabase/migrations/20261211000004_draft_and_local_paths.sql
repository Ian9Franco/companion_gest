-- ============================================================================
-- companion_gest (Flavor: Palo Alto) — Borradores y Rutas Locales v4
-- Agrega estado 'borrador' y soporte de rutas locales (local_paths) por tarea.
-- ============================================================================

alter table public.tasks
  drop constraint if exists tasks_status_check;

alter table public.tasks
  add constraint tasks_status_check check (
    status in (
      'borrador',
      'a_planificar',
      'planificada',
      'en_progreso',
      'en_revision',
      'completada',
      'descartada'
    )
  );

alter table public.tasks
  add column if not exists local_paths text[] not null default '{}';
