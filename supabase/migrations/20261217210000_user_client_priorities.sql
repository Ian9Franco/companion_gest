-- Per-user "Priorizar cliente" + push helper for edge/task-push

create table if not exists public.user_client_priorities (
  user_id uuid not null references public.profiles (id) on delete cascade,
  flavor_id text not null references public.flavors (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, flavor_id, client_id)
);

create index if not exists user_client_priorities_flavor_client_idx
  on public.user_client_priorities (flavor_id, client_id);

alter table public.user_client_priorities enable row level security;

grant select, insert, delete on table public.user_client_priorities to authenticated;

drop policy if exists "Own client priorities read" on public.user_client_priorities;
create policy "Own client priorities read"
  on public.user_client_priorities
  for select
  to authenticated
  using (
    user_id = (select auth.uid())
    and exists (
      select 1
      from public.user_flavors uf
      join public.profiles p on p.id = uf.user_id
      where uf.user_id = (select auth.uid())
        and uf.flavor_id = user_client_priorities.flavor_id
        and p.approval_status = 'approved'
    )
  );

drop policy if exists "Own client priorities insert" on public.user_client_priorities;
create policy "Own client priorities insert"
  on public.user_client_priorities
  for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1
      from public.user_flavors uf
      join public.profiles p on p.id = uf.user_id
      where uf.user_id = (select auth.uid())
        and uf.flavor_id = user_client_priorities.flavor_id
        and p.approval_status = 'approved'
    )
    and exists (
      select 1
      from public.clients c
      where c.id = client_id
        and c.flavor_id = user_client_priorities.flavor_id
        and c.deleted_at is null
        and (
          (select auth.uid())::text = any (c.member_ids)
          or exists (
            select 1
            from public.client_assignments a
            where a.client_id = c.id
              and a.user_id = (select auth.uid())
          )
          or exists (
            select 1
            from public.user_flavors uf
            where uf.user_id = (select auth.uid())
              and uf.flavor_id = c.flavor_id
              and uf.role = 'admin'
          )
        )
    )
  );

drop policy if exists "Own client priorities delete" on public.user_client_priorities;
create policy "Own client priorities delete"
  on public.user_client_priorities
  for delete
  to authenticated
  using (user_id = (select auth.uid()));

-- Users who prioritized a client and may receive planner/task pushes (service role).
create or replace function public.client_priority_push_recipients(p_flavor_id text, p_client_id uuid)
returns setof uuid
language sql
stable
security definer
set search_path = public
as $$
  select distinct p.id
  from public.user_client_priorities ucp
  join public.clients c on c.id = ucp.client_id and c.flavor_id = ucp.flavor_id
  join public.profiles p on p.id = ucp.user_id
  join public.user_flavors uf on uf.user_id = p.id and uf.flavor_id = ucp.flavor_id
  where ucp.flavor_id = p_flavor_id
    and ucp.client_id = p_client_id
    and c.deleted_at is null
    and c.archived_at is null
    and p.approval_status = 'approved'
    and coalesce(p.is_agent, false) is not true
    and (
      p.id::text = any (c.member_ids)
      or exists (
        select 1
        from public.client_assignments a
        where a.client_id = c.id
          and a.user_id = p.id
      )
      or uf.role = 'admin'
      or p.app_role = 'admin'
    );
$$;

revoke all on function public.client_priority_push_recipients(text, uuid) from public, anon, authenticated;
grant execute on function public.client_priority_push_recipients(text, uuid) to service_role;

-- Planificador: avisos cuando cambia el estado de publicación (platform_statuses), sin autosave de texto.
create or replace function public.enqueue_planner_piece_push()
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
  if new.client_id is null then
    return new;
  end if;
  if exists (
    select 1
    from public.clients c
    where c.id = new.client_id
      and c.archived_at is not null
  ) then
    return new;
  end if;
  if tg_op = 'UPDATE' and new.platform_statuses is not distinct from old.platform_statuses then
    return new;
  end if;

  actor := coalesce(new.updated_by, new.created_by);
  dedupe := 'planner_piece:' || new.id::text || ':' ||
    md5(coalesce(new.platform_statuses::text, '')) || ':' ||
    floor(extract(epoch from clock_timestamp()) / 30)::text;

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
      'kind', 'planner_piece',
      'op', tg_op,
      'task_id', new.id,
      'flavor_id', new.flavor_id,
      'client_id', new.client_id,
      'actor_id', actor,
      'status', new.status,
      'title', new.title
    ),
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-push-secret', secret
    )
  );
  return new;
end;
$$;

drop trigger if exists tasks_enqueue_planner_piece_push on public.tasks;
create trigger tasks_enqueue_planner_piece_push
  after update of platform_statuses on public.tasks
  for each row
  execute function public.enqueue_planner_piece_push();

revoke all on function public.enqueue_planner_piece_push() from public, anon, authenticated;