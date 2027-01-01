-- ============================================================================
-- Migration: Etapa 1 — Vínculos bidireccionales en `tasks`, ampliación de
-- `task_comments` (actividad/revisiones estructuradas) y bucket `task-media`.
-- Nota: `task_reads` ya existe (task_id, user_id, flavor_id, read_at).
-- Seguro de re-ejecutar (idempotente).
-- ============================================================================

-- 1) Vínculos bidireccionales en tasks (tareas y publicaciones comparten tabla)
ALTER TABLE public.tasks
  ADD COLUMN IF NOT EXISTS source_task_id uuid REFERENCES public.tasks(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS source_chat_message_id uuid,
  ADD COLUMN IF NOT EXISTS source_chat_channel_id uuid;

CREATE INDEX IF NOT EXISTS idx_tasks_source_task_id
  ON public.tasks (source_task_id)
  WHERE source_task_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_tasks_source_chat_message_id
  ON public.tasks (source_chat_message_id)
  WHERE source_chat_message_id IS NOT NULL;

-- 2) Ampliar task_comments existente (sin tocar filas actuales)
ALTER TABLE public.task_comments
  ADD COLUMN IF NOT EXISTS author_name text,
  ADD COLUMN IF NOT EXISTS via_agent boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'comment',
  ADD COLUMN IF NOT EXISTS reply_to_id uuid REFERENCES public.task_comments(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS attachments jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS reactions jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS deleted_at timestamptz;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'task_comments_kind_check'
      AND conrelid = 'public.task_comments'::regclass
  ) THEN
    ALTER TABLE public.task_comments
      ADD CONSTRAINT task_comments_kind_check
      CHECK (kind IN ('comment', 'delivery', 'approval', 'changes_requested', 'status_change', 'assignment', 'subtask'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_task_comments_flavor_task_created
  ON public.task_comments (flavor_id, task_id, created_at ASC)
  WHERE deleted_at IS NULL;

-- 3) Bucket público `task-media` para imágenes comprimidas en WebP (máx. 5 MB)
-- Las subidas se realizan server-side con service_role y prefijo `flavor_id/`.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'task-media',
  'task-media',
  true,
  5242880,
  ARRAY['image/webp', 'image/jpeg', 'image/png', 'image/gif']
)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "task_media_public_read" ON storage.objects;
CREATE POLICY "task_media_public_read"
  ON storage.objects FOR SELECT
  TO public
  USING (bucket_id = 'task-media');
