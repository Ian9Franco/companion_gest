-- Companion workspace bot (profile companion): hide contact surfacing via is_agent,
-- and set the displayed team role (profiles.role) without changing admin permissions
-- in public.user_flavors (app_role / membership role stay as-is).

UPDATE public.profiles
SET
  is_agent = true,
  role = 'Asistente IA'
WHERE id = 'e66455f2-7e40-4d32-9021-435ea52cc13d';