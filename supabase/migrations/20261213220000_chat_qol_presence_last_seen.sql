-- Chat QoL (reply_to_id + channel_reads read receipts) and member last_seen_at.

alter table public.team_messages
  add column if not exists reply_to_id uuid references public.team_messages (id) on delete set null;

create index if not exists team_messages_reply_to_idx
  on public.team_messages (reply_to_id)
  where reply_to_id is not null;

alter table public.profiles
  add column if not exists last_seen_at timestamptz;

create table if not exists public.channel_reads (
  channel_id text not null,
  user_id uuid not null references public.profiles (id) on delete cascade,
  flavor_id text not null references public.flavors (id),
  last_read_at timestamptz not null default now(),
  primary key (channel_id, user_id)
);

alter table public.channel_reads enable row level security;
alter table public.channel_reads replica identity full;
grant select, insert, update, delete on table public.channel_reads to authenticated;
revoke truncate on table public.channel_reads from anon, authenticated;

create index if not exists channel_reads_flavor_channel_idx
  on public.channel_reads (flavor_id, channel_id);

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'channel_reads' and policyname = 'Read flavor channel_reads') then
    create policy "Read flavor channel_reads"
      on public.channel_reads for select to authenticated
      using (flavor_id = (select public.current_user_flavor()));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'channel_reads' and policyname = 'Insert own channel_reads') then
    create policy "Insert own channel_reads"
      on public.channel_reads for insert to authenticated
      with check (user_id = (select auth.uid()) and flavor_id = (select public.current_user_flavor()));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'channel_reads' and policyname = 'Update own channel_reads') then
    create policy "Update own channel_reads"
      on public.channel_reads for update to authenticated
      using (user_id = (select auth.uid()) and flavor_id = (select public.current_user_flavor()))
      with check (user_id = (select auth.uid()) and flavor_id = (select public.current_user_flavor()));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'channel_reads' and policyname = 'Delete own channel_reads') then
    create policy "Delete own channel_reads"
      on public.channel_reads for delete to authenticated
      using (user_id = (select auth.uid()) and flavor_id = (select public.current_user_flavor()));
  end if;
end $$;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'channel_reads'
     ) then
    alter publication supabase_realtime add table public.channel_reads;
  end if;
end $$;
