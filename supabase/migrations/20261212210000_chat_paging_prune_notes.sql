-- Paging, pruning, and notes saved from chat.
-- #General is not pruned. Saved notes live in their own table, so pruning
-- a DM or a client chat does not remove them.

create index if not exists team_messages_flavor_channel_created_idx
  on public.team_messages (flavor_id, channel_id, created_at desc);

create table if not exists public.client_saved_messages (
  id uuid primary key default gen_random_uuid(),
  flavor_id text not null references public.flavors (id),
  client_id uuid not null references public.clients (id) on delete cascade,
  source_channel_id text not null default '',
  source_message_id text,
  author_id uuid,
  author_name text not null default '',
  body text not null,
  original_at timestamptz not null default now(),
  saved_by uuid,
  created_at timestamptz not null default now()
);

create index if not exists client_saved_messages_client_created_idx
  on public.client_saved_messages (client_id, created_at desc);

alter table public.client_saved_messages enable row level security;

grant select, insert, update, delete on table public.client_saved_messages to authenticated;

alter table public.client_saved_messages replica identity full;

drop policy if exists "Same flavor saved messages" on public.client_saved_messages;
create policy "Same flavor saved messages"
  on public.client_saved_messages
  for all
  to authenticated
  using (flavor_id = (select public.current_user_flavor()))
  with check (
    flavor_id = (select public.current_user_flavor())
    and saved_by = (select auth.uid())
  );

-- Updates and deletes of a note are limited to the flavor. The WITH CHECK
-- above would block a teammate from deleting someone else's note because
-- saved_by would have to equal them. Split delete/update so any teammate
-- can remove a note, while inserts stay attributed to the saver.
drop policy if exists "Same flavor saved messages" on public.client_saved_messages;

create policy "Read saved messages"
  on public.client_saved_messages
  for select
  to authenticated
  using (flavor_id = (select public.current_user_flavor()));

create policy "Insert saved messages"
  on public.client_saved_messages
  for insert
  to authenticated
  with check (
    flavor_id = (select public.current_user_flavor())
    and saved_by = (select auth.uid())
  );

create policy "Delete saved messages"
  on public.client_saved_messages
  for delete
  to authenticated
  using (flavor_id = (select public.current_user_flavor()));

create or replace function public.prune_channel_messages()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  keep_n int;
  channel_kind text;
begin
  if NEW.channel_id = 'general' then
    return NEW;
  end if;

  select c.kind into channel_kind
  from public.chat_channels c
  where c.id::text = NEW.channel_id
    and c.deleted_at is null;

  if channel_kind = 'dm' then
    keep_n := 100;
  elsif channel_kind = 'client' or exists (
    select 1 from public.clients client
    where client.id::text = NEW.channel_id
      and client.flavor_id = NEW.flavor_id
  ) then
    keep_n := 500;
  else
    return NEW;
  end if;

  delete from public.team_messages
  where id in (
    select id
    from public.team_messages
    where flavor_id = NEW.flavor_id
      and channel_id = NEW.channel_id
    order by created_at desc
    offset keep_n
  );

  return NEW;
end;
$$;

drop trigger if exists team_messages_prune on public.team_messages;
create trigger team_messages_prune
  after insert on public.team_messages
  for each row
  execute function public.prune_channel_messages();

revoke all on function public.prune_channel_messages() from public, anon;
grant execute on function public.prune_channel_messages() to authenticated;

-- A name-only chat (client_id is null) is attached when a client with the
-- exact same name is created or renamed. Messages stay on the chat id.
create or replace function public.link_client_chat_by_name()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  match_id uuid;
begin
  if NEW.deleted_at is not null or NEW.name is null or btrim(NEW.name) = '' then
    return NEW;
  end if;
  if exists (
    select 1 from public.chat_channels existing
    where existing.flavor_id = NEW.flavor_id
      and existing.kind = 'client'
      and existing.client_id = NEW.id
      and existing.deleted_at is null
  ) then
    return NEW;
  end if;

  select channel.id into match_id
  from public.chat_channels channel
  where channel.flavor_id = NEW.flavor_id
    and channel.kind = 'client'
    and channel.client_id is null
    and channel.deleted_at is null
    and lower(btrim(channel.name)) = lower(btrim(NEW.name))
  order by channel.created_at
  limit 1;

  if match_id is not null then
    update public.chat_channels
    set client_id = NEW.id
    where id = match_id;
  end if;
  return NEW;
end;
$$;

drop trigger if exists clients_link_chat_by_name on public.clients;
create trigger clients_link_chat_by_name
  after insert or update of name, deleted_at on public.clients
  for each row
  execute function public.link_client_chat_by_name();

revoke all on function public.link_client_chat_by_name() from public, anon;
grant execute on function public.link_client_chat_by_name() to authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'client_saved_messages'
     ) then
    alter publication supabase_realtime add table public.client_saved_messages;
  end if;
end $$;
