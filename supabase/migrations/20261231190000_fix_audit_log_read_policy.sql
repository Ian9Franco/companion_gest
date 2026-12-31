-- ============================================================================
-- Migration: Permitir a admins del flavor leer todo el historial (`audit_log`)
-- En `20261215170000_client_access.sql` la policy quedó restringida solo a
-- `section = 'team' and action in ('se unió', 'actualizó')` incluso para admins,
-- ocultando todos los registros de Recursos, Clientes, Tareas y Planificador.
--
-- Los miembros NO admin mantienen la restricción previa para evitar filtrar
-- títulos o comentarios privados de clientes a los que no tienen acceso.
-- Seguro de re-ejecutar (idempotente).
-- ============================================================================

alter policy "Same flavor read audit" on public.audit_log
  using (
    flavor_id = (select public.current_user_flavor())
    and (
      (select public.is_flavor_admin((select public.current_user_flavor())))
      or (section = 'team' and action in ('se unió', 'actualizó'))
    )
  );
