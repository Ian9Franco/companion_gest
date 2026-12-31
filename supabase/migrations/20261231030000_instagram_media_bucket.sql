-- ============================================================================
-- Migration: Bucket público `instagram-media-cache` para miniaturas de IG
-- Evita que las URLs firmadas del CDN de Instagram expiren en banners,
-- tarjetas de competencia, celular de inicio y collages PNG.
-- Las subidas se realizan exclusivamente server-side con service_role.
-- Seguro de re-ejecutar (idempotente).
-- ============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'instagram-media-cache',
  'instagram-media-cache',
  true,
  8388608,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "instagram_media_cache_public_read" ON storage.objects;
CREATE POLICY "instagram_media_cache_public_read"
  ON storage.objects FOR SELECT
  TO public
  USING (bucket_id = 'instagram-media-cache');
