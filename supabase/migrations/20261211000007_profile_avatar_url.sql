-- ============================================================================
-- companion_gest (Flavor: Palo Alto) — Avatar comprimido en profiles v7
-- ============================================================================

alter table public.profiles
  add column if not exists avatar_url text not null default '';
