begin;

-- Real Meta event time (Graph event_time), distinct from sync batch arrival (synced_at).
alter table public.client_ad_structure_changes
  add column if not exists occurred_at timestamptz,
  add column if not exists ad_account_id text;

update public.client_ad_structure_changes
set occurred_at = synced_at
where occurred_at is null;

update public.client_ad_structure_changes c
set ad_account_id = l.external_account_id
from public.client_ad_account_links l
where c.ad_account_id is null
  and c.account_link_id = l.id;

alter table public.client_ad_structure_changes
  alter column occurred_at set not null,
  alter column occurred_at set default now();

create index if not exists client_ad_structure_changes_occurred_idx
  on public.client_ad_structure_changes (source, sync_date desc, occurred_at desc);

commit;