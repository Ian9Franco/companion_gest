begin;

alter table public.client_ad_account_links
  add column if not exists account_health jsonb not null default '{}'::jsonb,
  add column if not exists meta_alerts jsonb not null default '[]'::jsonb,
  add column if not exists placement_insights jsonb not null default '[]'::jsonb,
  add column if not exists placement_synced_at timestamptz;

alter table public.client_ad_metrics_daily
  add column if not exists frequency numeric(10, 4),
  add column if not exists roas numeric(14, 6),
  add column if not exists purchase_value numeric(14, 4);

alter table public.client_ad_entity_metrics_daily
  add column if not exists frequency numeric(10, 4),
  add column if not exists results numeric(14, 4) not null default 0;

commit;