-- The signed-in role could not read or write workspace_snapshots, so the
-- shared snapshot mirror failed silently. Same-flavor policies already exist.
-- Anonymous users stay without access.

grant select, insert, update, delete on table public.workspace_snapshots to authenticated;
