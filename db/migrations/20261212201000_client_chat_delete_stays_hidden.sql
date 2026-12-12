-- Deleting a client chat removes its messages, but the client itself stays.
-- Without a marker, the sidebar would show that client as an empty channel again.

alter table public.chat_channels
  add column if not exists deleted_at timestamptz;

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
      if existing.deleted_at is not null then
        update public.chat_channels
        set deleted_at = null,
            archived_at = null,
            name = coalesce(clean_name, existing.name)
        where id = existing.id
        returning * into existing;
      end if;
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
  select p.flavor_id into flavor from public.profiles p where p.id = (select auth.uid());
  select * into existing from public.chat_channels where id = p_channel_id;
  if not found or existing.flavor_id is distinct from flavor or existing.kind <> 'client' then
    raise exception 'Ese chat no se puede eliminar';
  end if;
  delete from public.team_messages
  where channel_id = p_channel_id::text and flavor_id = flavor;
  update public.chat_channels
  set deleted_at = now(), archived_at = null
  where id = p_channel_id;
end;
$$;
