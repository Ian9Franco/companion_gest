-- ============================================================================
-- Migration: Permitir a todos los miembros del flavor leer el historial (`audit_log`)
-- En `20261215170000_client_access.sql` la policy quedó restringida solo a
-- `section = 'team' and action in ('se unió', 'actualizó')`, ocultando todos
-- los registros de Recursos, Clientes, Tareas y Planificador.
--
-- Esta migración habilita la lectura del historial completo dentro del propio
-- flavor (mantiene el aislamiento estricto por `flavor_id`).
-- Seguro de re-ejecutar (idempotente).
-- ============================================================================

alter policy "Same flavor read audit" on public.audit_log
  using (flavor_id = (select public.current_user_flavor()));
