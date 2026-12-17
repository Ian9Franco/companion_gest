-- Filtered realtime deletes only include the primary key unless the replica
-- identity is full, so a subscriber filtering on flavor_id never sees them.
-- Inserts already carry the full row; this makes updates and deletes match too.

alter table public.team_messages replica identity full;
alter table public.profiles replica identity full;
alter table public.clients replica identity full;
alter table public.tasks replica identity full;
alter table public.resources replica identity full;
alter table public.notifications replica identity full;
alter table public.audit_log replica identity full;
alter table public.workspace_snapshots replica identity full;
