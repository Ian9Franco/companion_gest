-- Direct messages and manageable client chats.
-- #General stays the channel id "general" and is not a row here.
-- Existing client threads keep using the client id as channel_id.

create table if not exists public.chat_channels (
  id uuid primary key default gen_random_uuid(),
  flavor_id text not null references public.flavors (id),
  kind text not null check (kind in ('client', 'dm')),
  name text not null default '',
  client_id uuid references public.clients (id) on delete set null,
  participant_low uuid references public.profiles (id),
  participant_high uuid references public.profiles (id),
  archived_at timestamptz,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  constraint chat_channels_kind_shape check (
    (
      kind = 'client'
      and participant_low is null
      and participant_high is null
    )
    or (
      kind = 'dm'
      and participant_low is not null
      and participant_high is not null
      and participant_low < participant_high
      and client_id is null
      and archived_at is null
    )
  )
);

create unique index if not exists chat_channels_client_idx
  on public.chat_channels (flavor_id, client_id)
  where kind = 'client' and client_id is not null;

create unique index if not exists chat_channels_dm_pair_idx
  on public.chat_channels (flavor_id, participant_low, participant_high)
  where kind = 'dm';

create index if not exists chat_channels_flavor_idx
  on public.chat_channels (flavor_id);

alter table public.chat_channels enable row level security;

grant select, insert, update, delete on table public.chat_channels to authenticated;

alter table public.chat_channels replica identity full;

-- Who may see a channel id stored on team_messages.
create or replace function public.can_read_team_channel(p_channel text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    (select auth.uid()) is not null
    and (
      (
        p_channel = 'general'
        and public.current_user_flavor() is not null
      )
      or exists (
        select 1
        from public.chat_channels channel
        where channel.id::text = p_channel
          and channel.flavor_id = public.current_user_flavor()
          and (
            channel.kind = 'client'
            or channel.participant_low = (select auth.uid())
            or channel.participant_high = (select auth.uid())
          )
      )
      or exists (
        select 1
        from public.clients client
        where client.id::text = p_channel
          and client.flavor_id = public.current_user_flavor()
          and client.deleted_at is null
      )
    );
$$;

revoke all on function public.can_read_team_channel(text) from public, anon;
grant execute on function public.can_read_team_channel(text) to authenticated;

drop policy if exists "Read team messages" on public.team_messages;
create policy "Read team messages"
  on public.team_messages
  for select
  to authenticated
  using (
    flavor_id = (select public.current_user_flavor())
    and public.can_read_team_channel(channel_id)
  );

drop policy if exists "Send team messages" on public.team_messages;
create policy "Send team messages"
  on public.team_messages
  for insert
  to authenticated
  with check (
    flavor_id = (select public.current_user_flavor())
    and author_id = (select auth.uid())
    and public.can_read_team_channel(channel_id)
  );

drop policy if exists "Read chat channels" on public.chat_channels;
create policy "Read chat channels"
  on public.chat_channels
  for select
  to authenticated
  using (
    flavor_id = (select public.current_user_flavor())
    and (
      kind = 'client'
      or participant_low = (select auth.uid())
      or participant_high = (select auth.uid())
    )
  );

drop policy if exists "Insert client chats" on public.chat_channels;
create policy "Insert client chats"
  on public.chat_channels
  for insert
  to authenticated
  with check (
    kind = 'client'
    and flavor_id = (select public.current_user_flavor())
    and created_by = (select auth.uid())
    and participant_low is null
    and participant_high is null
  );

drop policy if exists "Update client chats" on public.chat_channels;
create policy "Update client chats"
  on public.chat_channels
  for update
  to authenticated
  using (
    kind = 'client'
    and flavor_id = (select public.current_user_flavor())
  )
  with check (
    kind = 'client'
    and flavor_id = (select public.current_user_flavor())
  );

create or replace function public.open_direct_message(other_id uuid)
returns public.chat_channels
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := (select auth.uid());
  flavor text;
  low_id uuid;
  high_id uuid;
  existing public.chat_channels;
begin
  if me is null then
    raise exception 'Tenés que iniciar sesión';
  end if;
  if other_id is null or other_id = me then
    raise exception 'Elegí a otro integrante';
  end if;
  select p.flavor_id into flavor from public.profiles p where p.id = me;
  if flavor is null or not exists (
    select 1 from public.profiles p where p.id = other_id and p.flavor_id = flavor
  ) then
    raise exception 'Esa persona no está en tu equipo';
  end if;
  if me < other_id then
    low_id := me;
    high_id := other_id;
  else
    low_id := other_id;
    high_id := me;
  end if;
  select * into existing
  from public.chat_channels
  where flavor_id = flavor
    and kind = 'dm'
    and participant_low = low_id
    and participant_high = high_id;
  if found then
    return existing;
  end if;
  insert into public.chat_channels (
    flavor_id, kind, name, participant_low, participant_high, created_by
  )
  values (flavor, 'dm', '', low_id, high_id, me)
  returning * into existing;
  return existing;
end;
$$;

revoke all on function public.open_direct_message(uuid) from public, anon;
grant execute on function public.open_direct_message(uuid) to authenticated;

create or replace function public.create_client_chat(p_client_id uuid, p_name text)
returns public.chat_channels
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := (select auth.uid());
  flavor text;
  existing public.chat_channels;
  clean_name text := nullif(btrim(coalesce(p_name, '')), '');
begin
  if me is null then
    raise exception 'Tenés que iniciar sesión';
  end if;
  select p.flavor_id into flavor from public.profiles p where p.id = me;
  if flavor is null then
    raise exception 'No tenés un equipo';
  end if;
  if p_client_id is not null then
    if not exists (
      select 1 from public.clients c
      where c.id = p_client_id and c.flavor_id = flavor and c.deleted_at is null
    ) then
      raise exception 'Ese cliente no está en tu equipo';
    end if;
    select * into existing
    from public.chat_channels
    where id = p_client_id or (flavor_id = flavor and client_id = p_client_id and kind = 'client');
    if found then
      return existing;
    end if;
    insert into public.chat_channels (id, flavor_id, kind, name, client_id, created_by)
    values (
      p_client_id,
      flavor,
      'client',
      coalesce(clean_name, (select c.name from public.clients c where c.id = p_client_id)),
      p_client_id,
      me
    )
    returning * into existing;
    return existing;
  end if;
  if clean_name is null then
    raise exception 'Poné un nombre para el chat';
  end if;
  insert into public.chat_channels (flavor_id, kind, name, created_by)
  values (flavor, 'client', clean_name, me)
  returning * into existing;
  return existing;
end;
$$;

revoke all on function public.create_client_chat(uuid, text) from public, anon;
grant execute on function public.create_client_chat(uuid, text) to authenticated;

create or replace function public.set_chat_archived(p_channel_id uuid, p_archived boolean)
returns public.chat_channels
language plpgsql
security definer
set search_path = public
as $$
declare
  flavor text;
  existing public.chat_channels;
begin
  if (select auth.uid()) is null then
    raise exception 'Tenés que iniciar sesión';
  end if;
  select p.flavor_id into flavor from public.profiles p where p.id = (select auth.uid());
  select * into existing from public.chat_channels where id = p_channel_id;
  if not found or existing.flavor_id is distinct from flavor or existing.kind <> 'client' then
    raise exception 'Ese chat no se puede archivar';
  end if;
  update public.chat_channels
  set archived_at = case when p_archived then now() else null end
  where id = p_channel_id
  returning * into existing;
  return existing;
end;
$$;

revoke all on function public.set_chat_archived(uuid, boolean) from public, anon;
grant execute on function public.set_chat_archived(uuid, boolean) to authenticated;

create or replace function public.delete_client_chat(p_channel_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  flavor text;
  existing public.chat_channels;
begin
  if (select auth.uid()) is null then
    raise exception 'Tenés que iniciar sesión';
  end if;
  if p_channel_id::text = 'general' then
    raise exception 'El chat general no se puede eliminar';
  end if;
  select p.flavor_id into flavor from public.profiles p where p.id = (select auth.uid());
  select * into existing from public.chat_channels where id = p_channel_id;
  if not found or existing.flavor_id is distinct from flavor or existing.kind <> 'client' then
    raise exception 'Ese chat no se puede eliminar';
  end if;
  delete from public.team_messages where channel_id = p_channel_id::text and flavor_id = flavor;
  delete from public.chat_channels where id = p_channel_id;
end;
$$;

revoke all on function public.delete_client_chat(uuid) from public, anon;
grant execute on function public.delete_client_chat(uuid) to authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'chat_channels'
     ) then
    alter publication supabase_realtime add table public.chat_channels;
  end if;
end $$;
