begin;

-- Fix: flavor_categories RLS policies call client_access.eligible(uuid, text),
-- which lacked EXECUTE permission for the authenticated role.
revoke all on function client_access.eligible(uuid, text) from public, anon;
grant execute on function client_access.eligible(uuid, text) to authenticated, service_role;

commit;
