begin;

-- Full grants stay in clients.member_ids. A scoped grant never implies full membership.
create table public.client_assignments (
  client_id uuid not null references public.clients on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  scopes text[] not null check (cardinality(scopes) > 0),
  assigned_by uuid references public.profiles on delete set null,
  assigned_at timestamptz not null default now(),
  primary key (client_id, user_id)
);

create table public.client_access_requests (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  scopes text[] not null check (cardinality(scopes) > 0),
  status text not null default 'pending' check (status in ('pending','approved','rejected','superseded')),
  created_at timestamptz not null default now(),
  decided_by uuid references public.profiles on delete set null,
  decided_at timestamptz
);
create unique index client_request_pending on public.client_access_requests(client_id,user_id)
  where status = 'pending';
create index client_request_history on public.client_access_requests(user_id,client_id,created_at desc);

-- Tenant is derived from the parent. The only API for these tables is the RPCs below.
alter table public.client_assignments enable row level security;
alter table public.client_access_requests enable row level security;
revoke all on public.client_assignments, public.client_access_requests from public, anon, authenticated;

create schema client_access;
revoke all on schema client_access from public, anon;
grant usage on schema client_access to authenticated;

-- API callers must not be able to grant themselves approval or an admin role.
-- Existing definer signup decisions and service-role provisioning still work.
create function client_access.guard_profile() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated' then
    if tg_op = 'INSERT' then
      new.app_role := 'member';
      new.approval_status := 'pending';
      new.active_flavor_id := new.flavor_id;
    elsif new.approval_status is distinct from old.approval_status
       or new.app_role is distinct from old.app_role then
      raise exception 'No podés cambiar los permisos de la cuenta.' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;
create trigger protect_profile_access before insert or update on public.profiles
  for each row execute function client_access.guard_profile();

create function client_access.eligible(uid uuid, flavor text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select from public.profiles p join public.user_flavors uf on uf.user_id = p.id
    where p.id = uid and uf.flavor_id = flavor and p.approval_status = 'approved'
  );
$$;

create function client_access.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select client_access.eligible(auth.uid(), public.current_user_flavor())
    and exists (select from public.profiles where id = auth.uid() and app_role = 'admin');
$$;

-- Upserts from older tabs include the entire (possibly stale) member_ids array.
-- Preserve it on UPDATE, including for admins. Only the definer RPC can replace it.
create function client_access.guard_members() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated' then
    if tg_op = 'UPDATE' then
      new.member_ids := old.member_ids;
      if not (auth.uid()::text = any(old.member_ids)) then
        new.archived_at := old.archived_at;
        new.deleted_at := old.deleted_at;
      end if;
      if new.id <> old.id or new.flavor_id <> old.flavor_id then
        raise exception 'No se puede mover el cliente.' using errcode = '42501';
      end if;
    else
      if not client_access.is_admin() then
        new.member_ids := array[auth.uid()::text];
      else
        new.member_ids := array(
          select p.id::text from public.profiles p join public.user_flavors uf on uf.user_id = p.id
          where uf.flavor_id = new.flavor_id and p.approval_status = 'approved'
            and p.id::text = any(new.member_ids)
        );
      end if;
    end if;
  end if;
  return new;
end $$;
create trigger protect_client_members before insert or update on public.clients
  for each row execute function client_access.guard_members();

-- Only emit known codes. Never expose free-form labels, URLs, fees or task text.
create function client_access.service_codes(label text) returns text[]
language sql immutable set search_path = '' as $$
  select case
    when label in ('Instagram','IG','IH') then array['IG']
    when label in ('Facebook','FB') then array['FB']
    when label in ('LinkedIn','LI') then array['LI']
    when label in ('TikTok','TT') then array['TT']
    when label in ('YouTube','YT') then array['YT']
    when label in ('X / Twitter','X / Threads','X') then array['X']
    when label in ('Brevo','Mailing / Email Marketing','Mailing','Email Marketing','Mail','Email','EM') then array['EM']
    when label in ('Web','Mantenimiento Web','Desarrollo Web','Landing Pages','E-Commerce & Mantenimiento',
                   'Tiendanube','Shopify','WordPress','Desarrollo') then array['web']
    when label in ('Branding & Diseño','Diseño de Flyers','Diseño de Marca','Diseño Gráfico',
                   'Diseño','Flyer','Carrusel') then array['dis']
    when label in ('Producción Audiovisual','Videos & Reels','Video') then array['vid']
    when label in ('Publicación en Redes','Publicación') then array['pub']
    when label in ('Meta Business','Meta Ads (IG / FB)') then array['ads','IG','FB']
    when label = 'YouTube + Google Ads' then array['ads','YT']
    when label in ('Meta & Google Ads','Google Ads') then array['ads']
    when label = 'SEO & Analytics' then array['seo']
    when label = 'Marketing Digital' then array['marketing']
    when label in ('Otro servicio','Otro') then array['other']
    else '{}'::text[] end;
$$;

create function client_access.task_codes(t public.tasks) returns text[]
language sql immutable set search_path = '' as $$
  select client_access.service_codes(t.service_type::text)
    || client_access.service_codes(t.content_type::text)
    || array_remove(array[
      case when t.dis_count > 0 then 'dis' end,
      case when t.vid_count > 0 then 'vid' end,
      case when t.pub_count > 0 or t.item_type = 'publication' then 'pub' end
    ], null)
    || array(
      select distinct case when code = 'IH' then 'IG' else code end
      from unnest(t.platforms::text[] || array(select jsonb_object_keys(
        case when jsonb_typeof(t.platform_statuses) = 'object' then t.platform_statuses else '{}' end
      ))) code
      where code in ('IG','IH','FB','TT','LI','YT','EM','X')
    );
$$;

create function client_access.detected(c public.clients) returns text[]
language sql stable set search_path = '' as $$
  with labels as (
    select link->>'platform' as label from jsonb_array_elements(
      case when jsonb_typeof(c.dossier->'socialLinks') = 'array' then c.dossier->'socialLinks' else '[]' end
    ) link
    union all
    select service->>'type' from jsonb_array_elements(
      case when jsonb_typeof(c.dossier->'services') = 'array' then c.dossier->'services' else '[]' end
    ) service where service->>'active' is distinct from 'false'
  ), codes as (
    select unnest(client_access.service_codes(label)) as code from labels
    union
    select 'web' where nullif(trim(c.website_url),'') is not null
      or (jsonb_typeof(c.dossier->'websites') = 'array' and c.dossier->'websites' <> '[]'::jsonb)
    union
    select unnest(client_access.task_codes(t)) from public.tasks t
    where t.client_id = c.id and t.flavor_id = c.flavor_id and t.deleted_at is null
  )
  select array(select code from codes order by code);
$$;

create function client_access.scopes(c public.clients, uid uuid) returns text[]
language sql stable set search_path = '' as $$
  select case when uid::text = any(c.member_ids) then array['all']
    else coalesce((select a.scopes from public.client_assignments a
                   where a.client_id = c.id and a.user_id = uid), '{}') end;
$$;

-- One minimal projection for both panels. Admins can manage a client without
-- implicitly reading its dossier. Members only see their own access and history.
create function public.list_client_access() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  flavor text := public.current_user_flavor();
  admin boolean := client_access.is_admin();
begin
  if not client_access.eligible(me, flavor) then
    raise exception 'No tenés acceso a este equipo.' using errcode = '42501';
  end if;
  return (
    with directory as materialized (
      select c.id, c.name, client_access.detected(c) as detected,
        case when admin then c.member_ids else array_remove(array[
          case when me::text = any(c.member_ids) then me::text end
        ],null) end as full_ids
      from public.clients c
      where c.flavor_id = flavor and c.deleted_at is null and c.archived_at is null
    ), latest as (
      select distinct on (r.user_id,r.client_id) r.id,r.client_id,r.user_id,r.scopes,r.status,r.created_at
      from public.client_access_requests r join directory d on d.id = r.client_id
      where (admin and r.status = 'pending') or (not admin and r.user_id = me)
      order by r.user_id,r.client_id,r.created_at desc
    )
    select jsonb_build_object(
      'flavor', flavor, 'admin', admin,
      'clients', coalesce((select jsonb_agg(d order by lower(d.name),d.id) from directory d),'[]'),
      'assignments', coalesce((select jsonb_agg(jsonb_build_object(
        'client_id',a.client_id,'user_id',a.user_id,'scopes',a.scopes))
        from public.client_assignments a join directory d on d.id = a.client_id
        where admin or a.user_id = me),'[]'),
      'requests', coalesce((select jsonb_agg(r order by r.created_at) from latest r
        where r.status in ('pending','rejected')),'[]'),
      'members', coalesce((select jsonb_agg(jsonb_build_object(
        'id',p.id,'name',coalesce(nullif(p.display_name,''),p.email)) order by p.display_name)
        from public.profiles p join public.user_flavors uf on uf.user_id = p.id
        where admin and uf.flavor_id = flavor and p.approval_status = 'approved'),'[]')
    )
  );
end $$;

create function client_access.validate(scopes text[]) returns void
language plpgsql immutable set search_path = '' as $$
begin
  if scopes is null or cardinality(scopes) = 0 or array_ndims(scopes) <> 1
     or not scopes <@ array['all','IG','FB','TT','LI','YT','EM','X','web','dis','pub','vid','ads','seo','marketing','other']
     or ('all' = any(scopes) and cardinality(scopes) <> 1)
     or cardinality(scopes) <> (select count(distinct code) from unnest(scopes) code) then
    raise exception 'Elegí un acceso válido.' using errcode = '22023';
  end if;
end $$;

create function public.request_client_access(p_client_id uuid, p_scopes text[]) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  c public.clients;
  current_scopes text[];
begin
  perform client_access.validate(p_scopes);
  select * into c from public.clients where id = p_client_id and flavor_id = public.current_user_flavor()
    and deleted_at is null and archived_at is null for update;
  if not found or not client_access.eligible(me,c.flavor_id) then
    raise exception 'Cliente no disponible.' using errcode = '42501';
  end if;
  current_scopes := client_access.scopes(c,me);
  if 'all' = any(current_scopes) or current_scopes && p_scopes then
    raise exception 'Ya tenés ese acceso.' using errcode = '22023';
  end if;
  insert into public.client_access_requests(client_id,user_id,scopes) values(c.id,me,p_scopes);
end $$;

-- Lock the same parent first for requests, decisions and direct edits. Decisions
-- use the stored target/scopes. Direct edits replace an expected prior grant.
create function public.admin_set_client_access(
  p_client_id uuid, p_user_id uuid, p_action text,
  p_request_id uuid default null, p_scopes text[] default null, p_expected text[] default null
) returns void language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  c public.clients;
  prior text[];
  wanted text[];
  pending public.client_access_requests;
begin
  if not client_access.is_admin() then
    raise exception 'Solo para administradores.' using errcode = '42501';
  end if;
  select * into c from public.clients where id = p_client_id and flavor_id = public.current_user_flavor()
    and deleted_at is null and archived_at is null for update;
  if not found then
    raise exception 'Cliente no disponible.' using errcode = '42501';
  end if;
  prior := client_access.scopes(c,p_user_id);
  select * into pending from public.client_access_requests
    where client_id = c.id and user_id = p_user_id and status = 'pending' for update;

  if p_action in ('approve','reject') then
    if pending.id is null or pending.id is distinct from p_request_id then
      raise exception 'La solicitud ya no está pendiente.' using errcode = 'P0002';
    end if;
    update public.client_access_requests set decided_at = now(), decided_by = me,
      status = case when p_action = 'approve' then 'approved' else 'rejected' end
      where id = pending.id;
    if p_action = 'reject' then return; end if;
    wanted := case when 'all' = any(pending.scopes) then array['all']
                   else prior || pending.scopes end;
  elsif p_action = 'set' and p_scopes is not null then
    if prior is distinct from p_expected or pending.id is distinct from p_request_id then
      raise exception 'Cambió la asignación. Volvé a revisar los permisos.' using errcode = 'P0002';
    end if;
    wanted := p_scopes;
    update public.client_access_requests set decided_at = now(), decided_by = me,
      status = case when 'all' = any(wanted) or scopes <@ wanted then 'approved' else 'superseded' end
      where id = pending.id;
  else
    raise exception 'Acción inválida.' using errcode = '22023';
  end if;

  if not client_access.eligible(p_user_id,c.flavor_id) then
    raise exception 'Integrante no disponible.' using errcode = '42501';
  end if;
  if cardinality(wanted) > 0 then perform client_access.validate(wanted); end if;

  if 'all' = any(wanted) or cardinality(wanted) = 0 then
    delete from public.client_assignments where client_id = c.id and user_id = p_user_id;
  else
    insert into public.client_assignments(client_id,user_id,scopes,assigned_by)
    values(c.id,p_user_id,wanted,me)
    on conflict (client_id,user_id) do update
      set scopes = excluded.scopes, assigned_by = me, assigned_at = now();
  end if;
  if ('all' = any(wanted)) <> ('all' = any(prior)) then
    update public.clients set member_ids = case when 'all' = any(wanted)
      then array_append(member_ids,p_user_id::text) else array_remove(member_ids,p_user_id::text) end
    where id = c.id;
  end if;
end $$;

-- A scoped member can read the common dossier, resources and permitted client
-- channels. They can edit the dossier, but cannot delete or archive the client.
create or replace function public.client_visible(p_client_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select from public.clients c where c.id = p_client_id
    and c.flavor_id = public.current_user_flavor()
    and cardinality(client_access.scopes(c,auth.uid())) > 0
  );
$$;
create policy "Scoped client read" on public.clients for select to authenticated
  using (public.client_visible(id));

create policy "Edit shared dossier" on public.clients for update to authenticated
  using (public.client_visible(id)) with check (public.client_visible(id));

create function client_access.task_allowed(t public.tasks, uid uuid) returns boolean
language sql stable set search_path = '' as $$
  select case when t.client_id is null then
    (t.assigned_to is null and coalesce(cardinality(t.assignee_ids),0) = 0)
    or t.created_by = uid or t.assigned_to = uid or uid::text = any(t.assignee_ids)
  else exists (
    select from public.clients c where c.id = t.client_id and c.flavor_id = t.flavor_id
      and (uid::text = any(c.member_ids) or exists (
        select from public.client_assignments a where a.client_id = c.id and a.user_id = uid
          and a.scopes && client_access.task_codes(t)
      ))
  ) end;
$$;

create function client_access.my_task(t public.tasks) returns boolean
language sql stable security definer set search_path = '' as $$
  select t.flavor_id = public.current_user_flavor() and client_access.task_allowed(t,auth.uid());
$$;

alter policy "Client members access tasks" on public.tasks
  using (flavor_id = (select public.current_user_flavor()) and client_access.my_task(tasks))
  with check (flavor_id = (select public.current_user_flavor())
    and (client_id is null or client_access.my_task(tasks)));

alter policy "Read task comments" on public.task_comments
  using (flavor_id = (select public.current_user_flavor())
         and exists (select from public.tasks t where t.id = task_id));
alter policy "Insert task comments" on public.task_comments
  with check (author_id = (select auth.uid()) and flavor_id = (select public.current_user_flavor())
         and exists (select from public.tasks t where t.id = task_id));
create policy "Visible task receipts" on public.task_reads as restrictive to authenticated
  using (exists (select from public.tasks t where t.id = task_id));

create policy "Visible client resources" on public.resources as restrictive to authenticated
  using ((client_id is null or public.client_visible(client_id))
     and (task_id is null or exists (select from public.tasks t where t.id = task_id)));
create policy "Visible resource comments" on public.resource_comments as restrictive to authenticated
  using (exists (select from public.resources r where r.id = resource_id));

-- Snapshots and frozen monthly deliverables cannot be safely filtered per task.
revoke all on public.workspace_snapshots from public, anon, authenticated;
alter function public.archive_client_month(uuid,int,int,boolean,text) security invoker;
create policy "Full client archives" on public.client_monthly_archives as restrictive to authenticated
  using (exists (select from public.clients c where c.id = client_id and (select auth.uid())::text = any(c.member_ids)));

-- Audit text lacks a client/task FK and can include private titles and comments.
alter policy "Same flavor read audit" on public.audit_log
  using (flavor_id = (select public.current_user_flavor()) and section = 'team' and action in ('se unió','actualizó'));

create policy "Visible notification sources" on public.notifications as restrictive for select to authenticated
  using (flavor_id = (select public.current_user_flavor())
    and (source_task_id is null or exists (select from public.tasks t where t.id = source_task_id))
    and (source_message_id is null or exists (select from public.team_messages m where m.id = source_message_id))
    and (link_href is null or link_href not like '/team?channel=%' or public.can_read_team_channel(split_part(split_part(link_href,'channel=',2),'&',1))));

-- Service-role push delivery must apply the same task rule as a normal read.
create function public.task_push_recipients(p_task_id uuid, p_candidates uuid[]) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select p.id from public.tasks t join public.user_flavors uf on uf.flavor_id = t.flavor_id
  join public.profiles p on p.id = uf.user_id
  where t.id = p_task_id and t.deleted_at is null and p.id = any(p_candidates)
    and p.approval_status = 'approved' and client_access.task_allowed(t,p.id);
$$;

-- Existing definer chat mutations must also honor client membership when
-- called directly with a directory UUID. Deletion in delete_client is unchanged.
create function client_access.guard_chat() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- The nested link_client_chat_by_name trigger runs during client creation.
  if pg_trigger_depth() = 1 and auth.role() = 'authenticated' and new.client_id is not null
    and not public.client_visible(new.client_id) then
    raise exception 'No tenés acceso al chat de este cliente.' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger protect_client_chat before insert or update on public.chat_channels
  for each row execute function client_access.guard_chat();

revoke execute on all functions in schema client_access from public, anon, authenticated;
grant execute on function client_access.is_admin() to authenticated;
grant execute on function client_access.my_task(public.tasks) to authenticated;
revoke all on function public.list_client_access(), public.request_client_access(uuid,text[]),
  public.admin_set_client_access(uuid,uuid,text,uuid,text[],text[]) from public, anon;
grant execute on function public.list_client_access(), public.request_client_access(uuid,text[]),
  public.admin_set_client_access(uuid,uuid,text,uuid,text[],text[]) to authenticated;
revoke all on function public.task_push_recipients(uuid,uuid[]) from public, anon, authenticated;
grant execute on function public.task_push_recipients(uuid,uuid[]) to service_role;

commit;
