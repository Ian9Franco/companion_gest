-- ============================================================================
-- companion_gest (Flavor: Palo Alto) — Políticas INSERT y campos en profiles v6
-- ============================================================================

alter table public.profiles
  add column if not exists email text not null default '',
  add column if not exists anydesk_id text not null default '';

drop policy if exists "Own profile insert" on public.profiles;
create policy "Own profile insert" on public.profiles
  for insert to authenticated
  with check (id = auth.uid());
