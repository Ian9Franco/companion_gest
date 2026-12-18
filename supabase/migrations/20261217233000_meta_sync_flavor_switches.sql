begin;

-- Per-flavor switches for the Meta Ads sync.
-- auto_sync_enabled   -> cron / scheduled sync (GET /api/cron/meta-sync)
-- manual_sync_enabled -> user-triggered refresh (POST /api/meta/sync and sync-lock)
-- RLS, Realtime publication and the lock RPCs stay untouched.
alter table public.meta_sync_status
  add column if not exists auto_sync_enabled boolean not null default true,
  add column if not exists manual_sync_enabled boolean not null default true,
  add column if not exists paused_reason text;

-- Initial flow split: Fanger only runs through the daily cron, Palo Alto keeps
-- both automatic and manual refreshes. Upsert only when the flavor exists.
insert into public.meta_sync_status (
  flavor_id,
  auto_sync_enabled,
  manual_sync_enabled,
  updated_at
)
select id, true, false, now()
from public.flavors
where id = 'fanger'
on conflict (flavor_id) do update
set
  auto_sync_enabled = excluded.auto_sync_enabled,
  manual_sync_enabled = excluded.manual_sync_enabled,
  updated_at = now();

insert into public.meta_sync_status (
  flavor_id,
  auto_sync_enabled,
  manual_sync_enabled,
  updated_at
)
select id, true, true, now()
from public.flavors
where id = 'palo-alto'
on conflict (flavor_id) do update
set
  auto_sync_enabled = excluded.auto_sync_enabled,
  manual_sync_enabled = excluded.manual_sync_enabled,
  updated_at = now();

commit;
