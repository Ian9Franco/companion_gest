begin;

-- Team-wide Meta manual sync progress (one row per flavor).
create table if not exists public.meta_sync_status (
  flavor_id text primary key references public.flavors (id) on delete cascade,
  status text not null default 'idle' check (status in ('idle', 'running')),
  mode text check (mode is null or mode in ('batch10', 'all', 'client', 'cron')),
  started_by_user_id uuid references public.profiles (id) on delete set null,
  started_by_name text,
  started_at timestamptz,
  completed_count int not null default 0,
  total_count int not null default 0,
  current_client_name text,
  last_synced_at timestamptz,
  last_synced_by_name text,
  last_summary text,
  updated_at timestamptz not null default now()
);

alter table public.meta_sync_status enable row level security;

grant select on public.meta_sync_status to authenticated;
grant all on public.meta_sync_status to service_role;

create or replace function public.is_flavor_member(p_flavor text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.profiles p
    join public.user_flavors uf on uf.user_id = p.id and uf.flavor_id = p_flavor
    where p.id = auth.uid()
      and p.approval_status = 'approved'
  );
$$;

revoke all on function public.is_flavor_member(text) from public, anon;
grant execute on function public.is_flavor_member(text) to authenticated;

drop policy if exists "Flavor members read meta sync status" on public.meta_sync_status;
create policy "Flavor members read meta sync status"
  on public.meta_sync_status
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.user_flavors uf
      join public.profiles p on p.id = uf.user_id
      where uf.user_id = (select auth.uid())
        and uf.flavor_id = meta_sync_status.flavor_id
        and p.approval_status = 'approved'
    )
  );

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'meta_sync_status'
    ) then
      alter publication supabase_realtime add table public.meta_sync_status;
    end if;
  end if;
end $$;

commit;