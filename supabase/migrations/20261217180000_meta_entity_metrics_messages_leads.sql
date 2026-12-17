begin;

alter table public.client_ad_entity_metrics_daily
  add column if not exists messages numeric(14, 4) not null default 0,
  add column if not exists leads numeric(14, 4) not null default 0;

commit;