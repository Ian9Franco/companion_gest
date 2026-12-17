-- ============================================================================
-- Migration: Bucket público `chat-media` para adjuntos de imagen en el chat
-- Seguro de re-ejecutar (idempotente).
-- ============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'chat-media',
  'chat-media',
  true,
  5242880,
  ARRAY['image/webp', 'image/jpeg', 'image/png', 'image/gif']
)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "chat_media_public_read" ON storage.objects;
CREATE POLICY "chat_media_public_read"
  ON storage.objects FOR SELECT
  TO public
  USING (bucket_id = 'chat-media');

DROP POLICY IF EXISTS "chat_media_authenticated_upload" ON storage.objects;
CREATE POLICY "chat_media_authenticated_upload"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'chat-media');
