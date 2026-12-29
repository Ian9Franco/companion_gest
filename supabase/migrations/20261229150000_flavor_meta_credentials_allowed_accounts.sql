begin;

-- Allow per-token allowlist of Meta ad account IDs (e.g. `act_123456`).
-- NULL means all accounts visible to the token are enabled (backward compatible).
-- A non-null array restricts listing/syncing for that token within the flavor.
alter table public.flavor_meta_credentials
  add column if not exists allowed_account_ids text[];

commit;
