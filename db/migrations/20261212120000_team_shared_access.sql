-- Team workspace access for Palo Alto / companion_gest.
--
-- Root cause this fixes:
--   authenticated (and anon) had no SELECT/INSERT/UPDATE/DELETE on the
--   team tables, so the Data API rejected every read and write. RLS policies
--   for "same flavor" already existed, but they never ran. The app also stored
--   clients, tasks, resources and chat only in each browser's localStorage.
--
-- After this migration:
--   * signed-in members of a flavor can read and write that flavor's shared rows
--   * anonymous users still cannot
--   * a member cannot move their profile into another flavor
--   * chat, clients, tasks, resources, profiles and notifications publish realtime
--
-- Apply in the Supabase SQL editor on the project the app points at.
-- This file is not applied automatically by the Vercel deploy.
-- It lives in db/migrations because the repo gitignores /supabase/.

-- ---------------------------------------------------------------------------
-- Columns the client model needs and the original tables did not have
-- ---------------------------------------------------------------------------

alter table public.clients
  add column if not exists website_url text not null default '',
  add column if not exists member_ids text[] not null default '{}';

alter table public.tasks
  add column if not exists assignee_ids text[] not null default '{}';

alter table public.resources
  add column if not exists updated_at timestamptz not null default now();

create table if not exists public.audit_log (
  id uuid primary key default gen_random_uuid(),
  flavor_id text not null references public.flavors (id),
  actor_name text not null,
  section text not null,
  action text not null,
  target text not null,
  detail text not null default '',
  created_at timestamptz not null default now()
);

alter table public.audit_log enable row level security;

-- ---------------------------------------------------------------------------
-- Privileges. TRUNCATE bypasses RLS, so the API roles must not have it.
-- ---------------------------------------------------------------------------

revoke truncate on all tables in schema public from anon, authenticated;

grant select on table public.flavors to authenticated;

grant select, insert, update, delete on table
  public.profiles,
  public.clients,
  public.tasks,
  public.resources,
  public.team_messages,
  public.notifications,
  public.audit_log,
  public.task_assignees,
  public.task_subtasks,
  public.client_contacts,
  public.client_locations,
  public.client_custom_tabs,
  public.client_ads_tracking,
  public.client_web_changelog,
  public.client_campaigns,
  public.client_budget_changelog
to authenticated;

-- ---------------------------------------------------------------------------
-- Indexes used by the flavor policies and the chat query
-- ---------------------------------------------------------------------------

create index if not exists profiles_flavor_id_idx on public.profiles (flavor_id);
create index if not exists clients_flavor_id_idx on public.clients (flavor_id);
create index if not exists tasks_flavor_id_idx on public.tasks (flavor_id);
create index if not exists tasks_client_id_idx on public.tasks (client_id);
create index if not exists resources_flavor_id_idx on public.resources (flavor_id);
create index if not exists team_messages_flavor_created_idx
  on public.team_messages (flavor_id, created_at);
create index if not exists notifications_recipient_created_idx
  on public.notifications (recipient_id, created_at desc);
create index if not exists audit_log_flavor_created_idx
  on public.audit_log (flavor_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Keep a profile inside the flavor it was created in
-- ---------------------------------------------------------------------------

create or replace function public.prevent_profile_flavor_change()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'UPDATE' and new.flavor_id is distinct from old.flavor_id then
    raise exception 'flavor_id cannot be changed';
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_flavor_immutable on public.profiles;
create trigger profiles_flavor_immutable
  before update on public.profiles
  for each row
  execute function public.prevent_profile_flavor_change();

-- ---------------------------------------------------------------------------
-- Policies. Same flavor for shared work. Notifications stay per recipient,
-- but any teammate may create one (task assigned, new chat message).
-- Messages can only be sent as yourself.
-- ---------------------------------------------------------------------------

drop policy if exists "Same flavor access clients" on public.clients;
create policy "Same flavor access clients"
  on public.clients
  for all
  to authenticated
  using (flavor_id = (select public.current_user_flavor()))
  with check (flavor_id = (select public.current_user_flavor()));

drop policy if exists "Same flavor access tasks" on public.tasks;
create policy "Same flavor access tasks"
  on public.tasks
  for all
  to authenticated
  using (flavor_id = (select public.current_user_flavor()))
  with check (flavor_id = (select public.current_user_flavor()));

drop policy if exists "Same flavor access resources" on public.resources;
create policy "Same flavor access resources"
  on public.resources
  for all
  to authenticated
  using (flavor_id = (select public.current_user_flavor()))
  with check (flavor_id = (select public.current_user_flavor()));

drop policy if exists "Same flavor access messages" on public.team_messages;
create policy "Read team messages"
  on public.team_messages
  for select
  to authenticated
  using (flavor_id = (select public.current_user_flavor()));

create policy "Send team messages"
  on public.team_messages
  for insert
  to authenticated
  with check (
    flavor_id = (select public.current_user_flavor())
    and author_id = (select auth.uid())
  );

create policy "Edit own team messages"
  on public.team_messages
  for update
  to authenticated
  using (
    author_id = (select auth.uid())
    and flavor_id = (select public.current_user_flavor())
  )
  with check (
    author_id = (select auth.uid())
    and flavor_id = (select public.current_user_flavor())
  );

create policy "Delete own team messages"
  on public.team_messages
  for delete
  to authenticated
  using (
    author_id = (select auth.uid())
    and flavor_id = (select public.current_user_flavor())
  );

drop policy if exists "Own notifications access" on public.notifications;
create policy "Read own notifications"
  on public.notifications
  for select
  to authenticated
  using (recipient_id = (select auth.uid()));

create policy "Insert team notifications"
  on public.notifications
  for insert
  to authenticated
  with check (
    actor_id = (select auth.uid())
    and flavor_id = (select public.current_user_flavor())
    and exists (
      select 1
      from public.profiles recipient
      where recipient.id = recipient_id
        and recipient.flavor_id = (select public.current_user_flavor())
    )
  );

create policy "Update own notifications"
  on public.notifications
  for update
  to authenticated
  using (recipient_id = (select auth.uid()))
  with check (recipient_id = (select auth.uid()));

drop policy if exists "Own profile update" on public.profiles;
create policy "Own profile update"
  on public.profiles
  for update
  to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

drop policy if exists "Same flavor read audit" on public.audit_log;
create policy "Same flavor read audit"
  on public.audit_log
  for select
  to authenticated
  using (flavor_id = (select public.current_user_flavor()));

drop policy if exists "Same flavor insert audit" on public.audit_log;
create policy "Same flavor insert audit"
  on public.audit_log
  for insert
  to authenticated
  with check (flavor_id = (select public.current_user_flavor()));

-- ---------------------------------------------------------------------------
-- Realtime
-- ---------------------------------------------------------------------------

do $$
declare
  t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array[
      'profiles',
      'clients',
      'tasks',
      'resources',
      'team_messages',
      'notifications',
      'audit_log'
    ]
    loop
      if not exists (
        select 1
        from pg_publication_tables
        where pubname = 'supabase_realtime'
          and schemaname = 'public'
          and tablename = t
      ) then
        execute format(
          'alter publication supabase_realtime add table public.%I',
          t
        );
      end if;
    end loop;
  end if;
end $$;
