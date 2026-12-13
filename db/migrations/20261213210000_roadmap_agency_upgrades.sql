-- Roadmap Phase 1-3 schema upgrades for Companion Gest (Palo Alto + Fanger flavor):
-- 1. Seed 'fanger' flavor in public.flavors.
-- 2. Extend public.profiles with app_role, is_agent, and commission_rates.
-- 3. Extend public.tasks: nullable client_id (internal/personal tasks),
--    per-platform status map, PUB/DIS/VID production counters, and progress %.
-- 4. Create public.task_reads for per-assignee read/unread tracking.
-- 5. Extend public.resources for internal SOPs/wiki + create public.resource_comments.
-- 6. Extend public.client_saved_messages with section_key/pinned + create
--    public.client_dossier_history for line-level red/green change diffs.
-- 7. Create public.commission_extras for Fanger flavor additional billable works.

-- 1. Fanger flavor seed
insert into public.flavors (id, name, tagline, services)
values (
  'fanger',
  'Fanger Design',
  'Agencia de Marketing Digital, Diseño & Performance',
  '["Gestión de Redes","Diseño Gráfico","Videos & Reels","Meta & Google Ads","Email Marketing","Desarrollo Web"]'::jsonb
)
on conflict (id) do nothing;

-- 2. Profiles: role, AI agent flag, and commission unit rates
alter table public.profiles
  add column if not exists app_role text not null default 'member',
  add column if not exists is_agent boolean not null default false,
  add column if not exists commission_rates jsonb not null default '{"pub": 0, "dis": 0, "vid": 0}'::jsonb;

alter table public.profiles drop constraint if exists profiles_app_role_check;
alter table public.profiles add constraint profiles_app_role_check
  check (app_role in ('admin', 'member'));

-- 3. Tasks: nullable client_id + per-platform statuses + production counters + progress
alter table public.tasks
  alter column client_id drop not null;

alter table public.tasks
  add column if not exists platform_statuses jsonb not null default '{}'::jsonb,
  add column if not exists pub_count integer not null default 0,
  add column if not exists dis_count integer not null default 0,
  add column if not exists vid_count integer not null default 0,
  add column if not exists progress integer not null default 0;

alter table public.tasks drop constraint if exists tasks_pub_count_check;
alter table public.tasks add constraint tasks_pub_count_check check (pub_count >= 0);
alter table public.tasks drop constraint if exists tasks_dis_count_check;
alter table public.tasks add constraint tasks_dis_count_check check (dis_count >= 0);
alter table public.tasks drop constraint if exists tasks_vid_count_check;
alter table public.tasks add constraint tasks_vid_count_check check (vid_count >= 0);
alter table public.tasks drop constraint if exists tasks_progress_check;
alter table public.tasks add constraint tasks_progress_check check (progress >= 0 and progress <= 100);

-- 4. Task read receipts
create table if not exists public.task_reads (
  task_id uuid not null references public.tasks (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  flavor_id text not null references public.flavors (id),
  read_at timestamptz not null default now(),
  primary key (task_id, user_id)
);

alter table public.task_reads enable row level security;
alter table public.task_reads replica identity full;

grant select, insert, update, delete on table public.task_reads to authenticated;
revoke truncate on table public.task_reads from anon, authenticated;

drop policy if exists "Read flavor task_reads" on public.task_reads;
create policy "Read flavor task_reads"
  on public.task_reads
  for select
  to authenticated
  using (flavor_id = (select public.current_user_flavor()));

drop policy if exists "Upsert own task_reads" on public.task_reads;
create policy "Upsert own task_reads"
  on public.task_reads
  for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and flavor_id = (select public.current_user_flavor())
  );

drop policy if exists "Update own task_reads" on public.task_reads;
create policy "Update own task_reads"
  on public.task_reads
  for update
  to authenticated
  using (
    user_id = (select auth.uid())
    and flavor_id = (select public.current_user_flavor())
  )
  with check (
    user_id = (select auth.uid())
    and flavor_id = (select public.current_user_flavor())
  );

drop policy if exists "Delete own task_reads" on public.task_reads;
create policy "Delete own task_reads"
  on public.task_reads
  for delete
  to authenticated
  using (
    user_id = (select auth.uid())
    and flavor_id = (select public.current_user_flavor())
  );

create index if not exists task_reads_flavor_user_idx
  on public.task_reads (flavor_id, user_id);

-- 5. Resources 2.0 (SOPs / Knowledge base) + Resource Comments
alter table public.resources
  add column if not exists entry_type text not null default 'link',
  add column if not exists content text not null default '',
  add column if not exists categories text[] not null default '{}',
  add column if not exists pinned boolean not null default false;

alter table public.resources alter column url set default '';
alter table public.resources drop constraint if exists resources_entry_type_check;
alter table public.resources add constraint resources_entry_type_check
  check (entry_type in ('link', 'sop'));

create table if not exists public.resource_comments (
  id uuid primary key default gen_random_uuid(),
  flavor_id text not null references public.flavors (id),
  resource_id uuid not null references public.resources (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (length(btrim(body)) > 0),
  created_at timestamptz not null default now()
);

alter table public.resource_comments enable row level security;
alter table public.resource_comments replica identity full;

grant select, insert, delete on table public.resource_comments to authenticated;
revoke truncate on table public.resource_comments from anon, authenticated;

drop policy if exists "Read flavor resource_comments" on public.resource_comments;
create policy "Read flavor resource_comments"
  on public.resource_comments
  for select
  to authenticated
  using (flavor_id = (select public.current_user_flavor()));

drop policy if exists "Insert flavor resource_comments" on public.resource_comments;
create policy "Insert flavor resource_comments"
  on public.resource_comments
  for insert
  to authenticated
  with check (
    flavor_id = (select public.current_user_flavor())
    and author_id = (select auth.uid())
  );

drop policy if exists "Delete own resource_comments" on public.resource_comments;
create policy "Delete own resource_comments"
  on public.resource_comments
  for delete
  to authenticated
  using (
    flavor_id = (select public.current_user_flavor())
    and author_id = (select auth.uid())
  );

create index if not exists resource_comments_resource_created_idx
  on public.resource_comments (resource_id, created_at);

-- 6. Client saved notes per section + Client Dossier History (diffs)
alter table public.client_saved_messages
  add column if not exists section_key text not null default 'general',
  add column if not exists pinned boolean not null default false;

drop policy if exists "Update saved messages" on public.client_saved_messages;
create policy "Update saved messages"
  on public.client_saved_messages
  for update
  to authenticated
  using (
    flavor_id = (select public.current_user_flavor())
    and public.client_visible(client_id)
  )
  with check (
    flavor_id = (select public.current_user_flavor())
    and public.client_visible(client_id)
  );

create table if not exists public.client_dossier_history (
  id uuid primary key default gen_random_uuid(),
  flavor_id text not null references public.flavors (id),
  client_id uuid not null references public.clients (id) on delete cascade,
  section_label text not null,
  author_id uuid references public.profiles (id) on delete set null,
  author_name text not null default 'Equipo',
  previous_text text not null default '',
  new_text text not null default '',
  created_at timestamptz not null default now()
);

alter table public.client_dossier_history enable row level security;

grant select, insert on table public.client_dossier_history to authenticated;
revoke truncate on table public.client_dossier_history from anon, authenticated;

drop policy if exists "Read client_dossier_history" on public.client_dossier_history;
create policy "Read client_dossier_history"
  on public.client_dossier_history
  for select
  to authenticated
  using (
    flavor_id = (select public.current_user_flavor())
    and public.client_visible(client_id)
  );

drop policy if exists "Insert client_dossier_history" on public.client_dossier_history;
create policy "Insert client_dossier_history"
  on public.client_dossier_history
  for insert
  to authenticated
  with check (
    flavor_id = (select public.current_user_flavor())
    and public.client_visible(client_id)
  );

create index if not exists client_dossier_history_client_created_idx
  on public.client_dossier_history (client_id, created_at desc);

-- 7. Commissions additional works (used by Fanger flavor)
create table if not exists public.commission_extras (
  id uuid primary key default gen_random_uuid(),
  flavor_id text not null references public.flavors (id),
  user_id uuid not null references public.profiles (id) on delete cascade,
  client_id uuid references public.clients (id) on delete set null,
  period_year integer not null,
  period_month integer not null check (period_month >= 0 and period_month <= 11),
  title text not null check (length(btrim(title)) > 0),
  amount numeric(12, 2) not null default 0,
  notes text not null default '',
  created_at timestamptz not null default now()
);

alter table public.commission_extras enable row level security;

grant select, insert, update, delete on table public.commission_extras to authenticated;
revoke truncate on table public.commission_extras from anon, authenticated;

drop policy if exists "Own or admin access commission_extras" on public.commission_extras;
create policy "Own or admin access commission_extras"
  on public.commission_extras
  for all
  to authenticated
  using (
    flavor_id = (select public.current_user_flavor())
    and (
      user_id = (select auth.uid())
      or exists (
        select 1 from public.profiles p
        where p.id = (select auth.uid())
          and p.flavor_id = commission_extras.flavor_id
          and p.app_role = 'admin'
      )
    )
  )
  with check (
    flavor_id = (select public.current_user_flavor())
    and (
      user_id = (select auth.uid())
      or exists (
        select 1 from public.profiles p
        where p.id = (select auth.uid())
          and p.flavor_id = commission_extras.flavor_id
          and p.app_role = 'admin'
      )
    )
  );

create index if not exists commission_extras_user_period_idx
  on public.commission_extras (flavor_id, user_id, period_year, period_month);

-- Add new realtime tables to supabase_realtime publication
do $$
declare
  t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['task_reads', 'resource_comments']
    loop
      if not exists (
        select 1
        from pg_publication_tables
        where pubname = 'supabase_realtime'
          and schemaname = 'public'
          and tablename = t
      ) then
        execute format('alter publication supabase_realtime add table public.%I', t);
      end if;
    end loop;
  end if;
end $$;
