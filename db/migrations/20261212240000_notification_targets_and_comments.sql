-- One in-app notice per message, plus task comments that notify assignees.

alter table public.notifications
  add column if not exists source_message_id uuid,
  add column if not exists source_task_id uuid,
  add column if not exists source_comment_id uuid;

create unique index if not exists notifications_recipient_message_uidx
  on public.notifications (recipient_id, source_message_id)
  where source_message_id is not null;

create unique index if not exists notifications_recipient_comment_uidx
  on public.notifications (recipient_id, source_comment_id)
  where source_comment_id is not null;

-- The phone used to insert "Nuevo mensaje de …" and the server inserted
-- "Mensaje de …" for the same text. Keep the server row.
delete from public.notifications extra
where extra.kind = 'team_message'
  and extra.title like 'Nuevo mensaje de %'
  and exists (
    select 1
    from public.notifications kept
    where kept.id <> extra.id
      and kept.recipient_id = extra.recipient_id
      and kept.kind = 'team_message'
      and kept.body = extra.body
      and kept.title not like 'Nuevo mensaje de %'
      and kept.created_at between extra.created_at - interval '3 minutes'
                              and extra.created_at + interval '3 minutes'
  );

create table if not exists public.task_comments (
  id uuid primary key default gen_random_uuid(),
  flavor_id text not null,
  task_id uuid not null references public.tasks (id) on delete cascade,
  author_id uuid not null references public.profiles (id),
  body text not null,
  created_at timestamptz not null default now(),
  constraint task_comments_body_not_blank check (length(btrim(body)) > 0)
);

alter table public.task_comments enable row level security;
alter table public.task_comments replica identity full;

grant select, insert on table public.task_comments to authenticated;

drop policy if exists "Read task comments" on public.task_comments;
create policy "Read task comments"
  on public.task_comments
  for select
  to authenticated
  using (
    flavor_id = (select public.current_user_flavor())
    and exists (
      select 1
      from public.tasks task
      where task.id = task_comments.task_id
        and (
          (task.client_id is not null and public.client_visible(task.client_id))
          or (
            task.client_id is null
            and (
              (select auth.uid())::text = any (task.assignee_ids)
              or task.created_by = (select auth.uid())
            )
          )
        )
    )
  );

drop policy if exists "Insert task comments" on public.task_comments;
create policy "Insert task comments"
  on public.task_comments
  for insert
  to authenticated
  with check (
    author_id = (select auth.uid())
    and flavor_id = (select public.current_user_flavor())
    and exists (
      select 1
      from public.tasks task
      where task.id = task_comments.task_id
        and task.flavor_id = (select public.current_user_flavor())
        and (
          (select auth.uid())::text = any (task.assignee_ids)
          or task.created_by = (select auth.uid())
          or task.assigned_to = (select auth.uid())
        )
    )
  );

create index if not exists task_comments_task_created_idx
  on public.task_comments (task_id, created_at);

create or replace function public.enqueue_comment_push()
returns trigger
language plpgsql
security definer
set search_path = public, extensions, vault
as $$
declare
  secret text;
  task_flavor text;
  task_title text;
  task_client uuid;
begin
  select t.flavor_id, t.title, t.client_id
  into task_flavor, task_title, task_client
  from public.tasks t
  where t.id = new.task_id;

  if task_client is not null and exists (
    select 1 from public.clients c
    where c.id = task_client and c.archived_at is not null
  ) then
    return new;
  end if;

  insert into public.push_dispatches (dedupe_key)
  values ('comment:' || new.id::text)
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
      'kind', 'comment',
      'comment_id', new.id,
      'task_id', new.task_id,
      'flavor_id', coalesce(task_flavor, new.flavor_id),
      'title', task_title,
      'body', new.body,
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

drop trigger if exists task_comments_enqueue_push on public.task_comments;
create trigger task_comments_enqueue_push
  after insert on public.task_comments
  for each row
  execute function public.enqueue_comment_push();

revoke all on function public.enqueue_comment_push() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'task_comments'
     ) then
    alter publication supabase_realtime add table public.task_comments;
  end if;
end $$;
