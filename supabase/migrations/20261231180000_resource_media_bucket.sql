-- ============================================================================
-- Migration: Bucket público `resource-media` para imágenes embebidas en SOPs/Recursos
-- Las subidas se realizan exclusivamente server-side con service_role (MCP / API)
-- y se prefijan por `flavor_id/` para mantener aislamiento entre agencias.
-- Seguro de re-ejecutar (idempotente).
-- ============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'resource-media',
  'resource-media',
  true,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "resource_media_public_read" ON storage.objects;
CREATE POLICY "resource_media_public_read"
  ON storage.objects FOR SELECT
  TO public
  USING (bucket_id = 'resource-media');
