-- Web push, client membership, task assignees, finalizada, archive, and hard delete.
-- Existing clients are assigned to every current member of their flavor so
-- nothing disappears. Existing tasks keep their assignee list, or fall back
-- to assigned_to / created_by.

alter table public.tasks
  add column if not exists updated_by uuid references public.profiles (id);

alter table public.tasks drop constraint if exists tasks_status_check;
alter table public.tasks add constraint tasks_status_check check (
  status = any (array[
    'borrador', 'a_planificar', 'planificada', 'en_progreso', 'en_revision',
    'completada', 'descartada', 'finalizada'
  ]::text[])
);

update public.clients c
set member_ids = (
  select coalesce(array_agg(p.id::text), '{}')
  from public.profiles p
  where p.flavor_id = c.flavor_id
)
where c.member_ids is null or cardinality(c.member_ids) = 0;

alter table public.clients
  add column if not exists archived_at timestamptz;

alter table public.chat_channels
  add column if not exists archived_with_client boolean not null default false;

update public.tasks
set assignee_ids = case
  when assignee_ids is null or cardinality(assignee_ids) = 0 then
    case
      when assigned_to is not null then array[assigned_to::text]
      when created_by is not null then array[created_by::text]
      else '{}'::text[]
    end
  else assignee_ids
end;

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  endpoint text not null,
  p256dh text not null,
  auth text not null,
  user_agent text not null default '',
  created_at timestamptz not null default now(),
  unique (user_id, endpoint)
);

alter table public.push_subscriptions enable row level security;

grant select, insert, update, delete on table public.push_subscriptions to authenticated;

drop policy if exists "Own push subscriptions" on public.push_subscriptions;
create policy "Own push subscriptions"
  on public.push_subscriptions
  for all
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create table if not exists public.push_dispatches (
  dedupe_key text primary key,
  created_at timestamptz not null default now()
);

alter table public.push_dispatches enable row level security;

create table if not exists public.client_deletions (
  id uuid primary key,
  flavor_id text not null,
  name text not null,
  deleted_at timestamptz not null default now()
);

alter table public.client_deletions enable row level security;

grant select on table public.client_deletions to authenticated;

drop policy if exists "Read flavor client deletions" on public.client_deletions;
create policy "Read flavor client deletions"
  on public.client_deletions
  for select
  to authenticated
  using (flavor_id = (select public.current_user_flavor()));

create or replace function public.client_visible(p_client_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.clients c
    where c.id = p_client_id
      and c.flavor_id = public.current_user_flavor()
      and (select auth.uid())::text = any (c.member_ids)
  );
$$;

revoke all on function public.client_visible(uuid) from public, anon;
grant execute on function public.client_visible(uuid) to authenticated;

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
          and channel.deleted_at is null
          and (
            (
              channel.kind = 'dm'
              and (
                channel.participant_low = (select auth.uid())
                or channel.participant_high = (select auth.uid())
              )
            )
            or (
              channel.kind = 'client'
              and channel.client_id is null
            )
            or (
              channel.kind = 'client'
              and channel.client_id is not null
              and public.client_visible(channel.client_id)
            )
          )
      )
      or public.client_visible(case when p_channel ~* '^[0-9a-f-]{36}$' then p_channel::uuid else null end)
    );
$$;

revoke all on function public.can_read_team_channel(text) from public, anon;
grant execute on function public.can_read_team_channel(text) to authenticated;

drop policy if exists "Same flavor access clients" on public.clients;
drop policy if exists "Assigned members access clients" on public.clients;
create policy "Assigned members access clients"
  on public.clients
  for all
  to authenticated
  using (public.client_visible(id))
  with check (
    flavor_id = (select public.current_user_flavor())
    and (select auth.uid())::text = any (member_ids)
  );

drop policy if exists "Same flavor access tasks" on public.tasks;
drop policy if exists "Client members access tasks" on public.tasks;
create policy "Client members access tasks"
  on public.tasks
  for all
  to authenticated
  using (
    flavor_id = (select public.current_user_flavor())
    and (
      (client_id is not null and public.client_visible(client_id))
      or (
        client_id is null
        and (
          (select auth.uid())::text = any (assignee_ids)
          or created_by = (select auth.uid())
        )
      )
    )
  )
  with check (
    flavor_id = (select public.current_user_flavor())
    and (
      client_id is null
      or public.client_visible(client_id)
    )
  );

drop policy if exists "Read chat channels" on public.chat_channels;
create policy "Read chat channels"
  on public.chat_channels
  for select
  to authenticated
  using (
    flavor_id = (select public.current_user_flavor())
    and (
      (kind = 'dm' and (
        participant_low = (select auth.uid())
        or participant_high = (select auth.uid())
      ))
      or (kind = 'client' and client_id is null)
      or (kind = 'client' and client_id is not null and public.client_visible(client_id))
    )
  );

drop policy if exists "Read saved messages" on public.client_saved_messages;
create policy "Read saved messages"
  on public.client_saved_messages
  for select
  to authenticated
  using (
    flavor_id = (select public.current_user_flavor())
    and public.client_visible(client_id)
  );

drop policy if exists "Delete saved messages" on public.client_saved_messages;
create policy "Delete saved messages"
  on public.client_saved_messages
  for delete
  to authenticated
  using (
    flavor_id = (select public.current_user_flavor())
    and public.client_visible(client_id)
  );

create or replace function public.push_runtime_config()
returns jsonb
language sql
security definer
set search_path = public, vault
as $$
  select jsonb_build_object(
    'webhook_secret', (select decrypted_secret from vault.decrypted_secrets where name = 'push_webhook_secret' limit 1),
    'vapid_public', (select decrypted_secret from vault.decrypted_secrets where name = 'vapid_public_key' limit 1),
    'vapid_private', (select decrypted_secret from vault.decrypted_secrets where name = 'vapid_private_key' limit 1)
  );
$$;

revoke all on function public.push_runtime_config() from public, anon, authenticated;
grant execute on function public.push_runtime_config() to service_role;

create extension if not exists pg_net with schema extensions;

create or replace function public.enqueue_task_push()
returns trigger
language plpgsql
security definer
set search_path = public, extensions, vault
as $$
declare
  secret text;
  actor uuid;
  dedupe text;
begin
  if tg_op = 'UPDATE' and new.status is not distinct from old.status then
    return new;
  end if;
  if new.client_id is not null and exists (
    select 1 from public.clients c
    where c.id = new.client_id and c.archived_at is not null
  ) then
    return new;
  end if;
  actor := case
    when tg_op = 'INSERT' then new.created_by
    else coalesce(new.updated_by, new.created_by)
  end;
  dedupe := new.id::text || ':' || new.status || ':' || floor(extract(epoch from clock_timestamp()) / 20)::text;
  insert into public.push_dispatches (dedupe_key) values (dedupe) on conflict do nothing;
  if not found then
    return new;
  end if;
  begin
    select decrypted_secret into secret
    from vault.decrypted_secrets
    where name = 'push_webhook_secret'
    limit 1;
  exception when others then
    return new;
  end;
  if secret is null then
    return new;
  end if;
  perform net.http_post(
    url := 'https://ealoanvogcbyrgdoimje.supabase.co/functions/v1/task-push',
    body := jsonb_build_object(
      'kind', 'task',
      'op', tg_op,
      'task_id', new.id,
      'flavor_id', new.flavor_id,
      'title', new.title,
      'status', new.status,
      'client_id', new.client_id,
      'actor_id', actor
    ),
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-push-secret', secret
    )
  );
  return new;
end;
$$;

drop trigger if exists tasks_enqueue_push on public.tasks;
create trigger tasks_enqueue_push
  after insert or update of status on public.tasks
  for each row
  execute function public.enqueue_task_push();

create or replace function public.enqueue_message_push()
returns trigger
language plpgsql
security definer
set search_path = public, extensions, vault
as $$
declare
  secret text;
begin
  if exists (
    select 1
    from public.clients c
    where c.archived_at is not null
      and c.flavor_id = new.flavor_id
      and (
        c.id::text = new.channel_id
        or exists (
          select 1 from public.chat_channels ch
          where ch.id::text = new.channel_id and ch.client_id = c.id
        )
      )
  ) then
    return new;
  end if;
  insert into public.push_dispatches (dedupe_key)
  values ('message:' || new.id::text)
  on conflict do nothing;
  if not found then
    return new;
  end if;
  begin
    select decrypted_secret into secret
    from vault.decrypted_secrets
    where name = 'push_webhook_secret'
    limit 1;
  exception when others then
    return new;
  end;
  if secret is null then
    return new;
  end if;
  perform net.http_post(
    url := 'https://ealoanvogcbyrgdoimje.supabase.co/functions/v1/task-push',
    body := jsonb_build_object(
      'kind', 'message',
      'message_id', new.id,
      'flavor_id', new.flavor_id,
      'channel_id', new.channel_id,
      'content', new.content,
      'author_id', new.author_id
    ),
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-push-secret', secret
    )
  );
  return new;
end;
$$;

drop trigger if exists messages_enqueue_push on public.team_messages;
create trigger messages_enqueue_push
  after insert on public.team_messages
  for each row
  execute function public.enqueue_message_push();

revoke all on function public.enqueue_task_push() from public, anon, authenticated;
revoke all on function public.enqueue_message_push() from public, anon, authenticated;

create or replace function public.client_delete_preview(p_client_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  flavor text;
  members text[];
  chat_ids text[];
begin
  if (select auth.uid()) is null then
    raise exception 'Tenés que iniciar sesión';
  end if;
  select c.flavor_id, c.member_ids into flavor, members
  from public.clients c
  where c.id = p_client_id;
  if flavor is null or flavor is distinct from public.current_user_flavor() then
    raise exception 'Ese cliente no está en tu equipo';
  end if;
  if not ((select auth.uid())::text = any (coalesce(members, '{}'))) then
    raise exception 'Solo los integrantes asignados pueden ver este resumen';
  end if;
  select coalesce(array_agg(distinct id), '{}')
  into chat_ids
  from (
    select ch.id::text as id
    from public.chat_channels ch
    where ch.client_id = p_client_id or ch.id = p_client_id
    union
    select p_client_id::text
  ) s;
  return jsonb_build_object(
    'chats', (select count(*) from public.chat_channels ch where ch.client_id = p_client_id or ch.id = p_client_id),
    'messages', (select count(*) from public.team_messages m where m.channel_id = any (chat_ids)),
    'tasks', (select count(*) from public.tasks t where t.client_id = p_client_id),
    'notes', (select count(*) from public.client_saved_messages n where n.client_id = p_client_id),
    'resources', (select count(*) from public.resources r where r.client_id = p_client_id)
  );
end;
$$;

revoke all on function public.client_delete_preview(uuid) from public, anon;
grant execute on function public.client_delete_preview(uuid) to authenticated;

create or replace function public.delete_client(p_client_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  flavor text;
  client_name text;
  members text[];
  chat_ids text[];
begin
  if (select auth.uid()) is null then
    raise exception 'Tenés que iniciar sesión';
  end if;
  select c.flavor_id, c.name, c.member_ids
  into flavor, client_name, members
  from public.clients c
  where c.id = p_client_id;
  if flavor is null or flavor is distinct from public.current_user_flavor() then
    raise exception 'Ese cliente no está en tu equipo';
  end if;
  if not ((select auth.uid())::text = any (coalesce(members, '{}'))) then
    raise exception 'Solo los integrantes asignados pueden eliminar el cliente';
  end if;

  select coalesce(array_agg(distinct id), '{}')
  into chat_ids
  from (
    select ch.id::text as id
    from public.chat_channels ch
    where ch.client_id = p_client_id or ch.id = p_client_id
    union
    select p_client_id::text
  ) s;

  delete from public.team_messages
  where flavor_id = flavor and channel_id = any (chat_ids);

  delete from public.chat_channels
  where client_id = p_client_id or id = p_client_id;

  delete from public.resources where client_id = p_client_id;

  update public.workspace_snapshots
  set
    clients = coalesce((
      select jsonb_agg(elem)
      from jsonb_array_elements(coalesce(clients, '[]'::jsonb)) elem
      where elem->>'id' is distinct from p_client_id::text
    ), '[]'::jsonb),
    tasks = coalesce((
      select jsonb_agg(elem)
      from jsonb_array_elements(coalesce(tasks, '[]'::jsonb)) elem
      where coalesce(elem->>'clientId', elem->>'client_id') is distinct from p_client_id::text
    ), '[]'::jsonb),
    resources = coalesce((
      select jsonb_agg(elem)
      from jsonb_array_elements(coalesce(resources, '[]'::jsonb)) elem
      where coalesce(elem->>'clientId', elem->>'client_id') is distinct from p_client_id::text
    ), '[]'::jsonb),
    messages = coalesce((
      select jsonb_agg(elem)
      from jsonb_array_elements(coalesce(messages, '[]'::jsonb)) elem
      where not (coalesce(elem->>'channelId', elem->>'channel_id') = any (chat_ids))
    ), '[]'::jsonb),
    updated_at = now()
  where flavor_id = flavor;

  insert into public.client_deletions (id, flavor_id, name)
  values (p_client_id, flavor, client_name)
  on conflict (id) do update set name = excluded.name, deleted_at = now();

  delete from public.clients where id = p_client_id;
end;
$$;

revoke all on function public.delete_client(uuid) from public, anon;
grant execute on function public.delete_client(uuid) to authenticated;

create or replace function public.set_client_archived(p_client_id uuid, p_archived boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  flavor text;
  members text[];
begin
  if (select auth.uid()) is null then
    raise exception 'Tenés que iniciar sesión';
  end if;
  select c.flavor_id, c.member_ids into flavor, members
  from public.clients c
  where c.id = p_client_id and c.deleted_at is null;
  if flavor is null or flavor is distinct from public.current_user_flavor() then
    raise exception 'Ese cliente no está en tu equipo';
  end if;
  if not ((select auth.uid())::text = any (coalesce(members, '{}'))) then
    raise exception 'Solo los integrantes asignados pueden archivar el cliente';
  end if;

  if p_archived then
    update public.clients set archived_at = now() where id = p_client_id;
    update public.chat_channels
    set archived_at = now(), archived_with_client = true
    where (client_id = p_client_id or id = p_client_id)
      and deleted_at is null
      and archived_at is null;
  else
    update public.clients set archived_at = null where id = p_client_id;
    update public.chat_channels
    set archived_at = null, archived_with_client = false
    where (client_id = p_client_id or id = p_client_id)
      and archived_with_client = true;
  end if;
end;
$$;

revoke all on function public.set_client_archived(uuid, boolean) from public, anon;
grant execute on function public.set_client_archived(uuid, boolean) to authenticated;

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
      where c.id = p_client_id
        and c.flavor_id = flavor
        and c.deleted_at is null
        and c.archived_at is null
        and me::text = any (c.member_ids)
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
            archived_with_client = false,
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

revoke all on function public.create_client_chat(uuid, text) from public, anon;
grant execute on function public.create_client_chat(uuid, text) to authenticated;
