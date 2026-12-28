begin;

-- Explicit action breakdown columns on account-level daily metrics (no mixed conversions / shifting results)
alter table public.client_ad_metrics_daily
  add column if not exists purchases numeric(14, 4) not null default 0,
  add column if not exists leads numeric(14, 4) not null default 0,
  add column if not exists messages numeric(14, 4) not null default 0,
  add column if not exists link_clicks bigint not null default 0,
  add column if not exists landing_page_views bigint not null default 0;

-- Campaign linkage and explicit traffic actions on entity-level daily metrics
alter table public.client_ad_entity_metrics_daily
  add column if not exists campaign_id text,
  add column if not exists link_clicks bigint not null default 0,
  add column if not exists landing_page_views bigint not null default 0;

create index if not exists client_ad_entity_metrics_daily_campaign_idx
  on public.client_ad_entity_metrics_daily (account_link_id, campaign_id, metric_date desc);

commit;
