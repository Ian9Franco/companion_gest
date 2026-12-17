-- Standardize task priority values to ('alta', 'media', 'baja') with default 'media'.
ALTER TABLE public.tasks
  DROP CONSTRAINT IF EXISTS tasks_priority_check;

UPDATE public.tasks
SET priority = 'baja'
WHERE priority = 'normal';

UPDATE public.tasks
SET priority = 'media'
WHERE priority IS NULL OR priority NOT IN ('alta', 'media', 'baja');

ALTER TABLE public.tasks
  ALTER COLUMN priority SET DEFAULT 'media';

ALTER TABLE public.tasks
  ADD CONSTRAINT tasks_priority_check
  CHECK (priority IN ('alta', 'media', 'baja'));
