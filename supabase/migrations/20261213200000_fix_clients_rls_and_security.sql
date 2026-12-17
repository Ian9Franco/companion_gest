-- Fix clients RLS self-lookup bug that blocked every new client INSERT/UPSERT,
-- align task_comments / client_saved_messages RLS, tighten function/table grants,
-- and wrap auth.uid() in initplans on profiles.
--
-- Root cause of clients failing with 42501:
--   "Assigned members access clients" used USING (public.client_visible(id)).
--   Because client_visible() is STABLE and queries public.clients, it runs
--   with the outer statement's snapshot and cannot see a row inserted by the
--   current INSERT ... ON CONFLICT DO UPDATE ... RETURNING statement.
--   Evaluating flavor_id and member_ids directly on the row fixes INSERT,
--   UPSERT, UPDATE, SELECT, and DELETE while preserving per-member visibility.

drop policy if exists "Assigned members access clients" on public.clients;
create policy "Assigned members access clients"
  on public.clients
  for all
  to authenticated
  using (
    flavor_id = (select public.current_user_flavor())
    and (select auth.uid())::text = any (member_ids)
  )
  with check (
    flavor_id = (select public.current_user_flavor())
    and (select auth.uid())::text = any (member_ids)
  );

-- Let any assigned member of a client comment on that client's tasks (matching SELECT policy).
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
          (task.client_id is not null and public.client_visible(task.client_id))
          or (select auth.uid())::text = any (task.assignee_ids)
          or task.created_by = (select auth.uid())
          or task.assigned_to = (select auth.uid())
        )
    )
  );

-- Ensure saved chat notes can only be attached to clients visible to the caller.
drop policy if exists "Insert saved messages" on public.client_saved_messages;
create policy "Insert saved messages"
  on public.client_saved_messages
  for insert
  to authenticated
  with check (
    flavor_id = (select public.current_user_flavor())
    and saved_by = (select auth.uid())
    and public.client_visible(client_id)
  );

-- Prevent anon from calling SECURITY DEFINER current_user_flavor(), lock down
-- trigger functions from direct RPC execution, and revoke TRUNCATE on newer tables.
revoke all on function public.current_user_flavor() from public, anon;
grant execute on function public.current_user_flavor() to authenticated;
revoke all on function public.link_client_chat_by_name() from public, anon, authenticated;
revoke all on function public.prune_channel_messages() from public, anon, authenticated;
revoke truncate on table
  public.chat_channels,
  public.client_deletions,
  public.client_saved_messages,
  public.push_dispatches,
  public.push_subscriptions,
  public.task_comments
from anon, authenticated;

-- Wrap auth.uid() / current_user_flavor() in scalar subqueries (initplan).
drop policy if exists "Own profile insert" on public.profiles;
create policy "Own profile insert"
  on public.profiles
  for insert
  to authenticated
  with check (id = (select auth.uid()));

drop policy if exists "Same flavor read profiles" on public.profiles;
create policy "Same flavor read profiles"
  on public.profiles
  for select
  to authenticated
  using (
    id = (select auth.uid())
    or flavor_id = (select public.current_user_flavor())
  );

drop policy if exists "Same flavor access workspace_snapshots" on public.workspace_snapshots;
create policy "Same flavor access workspace_snapshots"
  on public.workspace_snapshots
  for all
  to authenticated
  using (flavor_id = (select public.current_user_flavor()))
  with check (flavor_id = (select public.current_user_flavor()));

-- Covering indexes for common RLS and FK lookups.
create index if not exists clients_member_ids_gin_idx on public.clients using gin (member_ids);
create index if not exists chat_channels_client_id_idx on public.chat_channels (client_id);
create index if not exists resources_client_id_idx on public.resources (client_id);
create index if not exists client_saved_messages_client_id_idx on public.client_saved_messages (client_id, created_at desc);
