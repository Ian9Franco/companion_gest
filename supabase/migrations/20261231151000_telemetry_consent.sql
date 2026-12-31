-- ============================================================================
-- Migration: Consentimiento único de telemetría de uso en `public.profiles`
-- Fuente de verdad en DB (cacheado además en localStorage del navegador).
-- `telemetry_opt_in = null` significa que aún no respondió.
-- Seguro de re-ejecutar (idempotente).
-- ============================================================================

alter table public.profiles
  add column if not exists telemetry_opt_in boolean,
  add column if not exists telemetry_consent_at timestamptz,
  add column if not exists telemetry_consent_version text;
