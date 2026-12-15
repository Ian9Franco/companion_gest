begin;

-- Multi-flavor admins list signup/flavor requests across agencies; client access
-- matched that pattern for approvals but list_client_access only scanned the
-- active flavor, so Fanger requests stayed invisible while viewing Companion.
create or replace function client_access.is_global_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select from public.profiles admin
    where admin.id = auth.uid()
      and admin.app_role = 'admin'
      and admin.approval_status = 'approved'
  );
$$;

create or replace function client_access.admin_manages_flavor(target_flavor text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select from public.profiles admin
    where admin.id = auth.uid()
      and admin.app_role = 'admin'
      and admin.approval_status = 'approved'
      and (
        admin.flavor_id = target_flavor
        or exists (
          select from public.user_flavors uf
          where uf.user_id = admin.id and uf.flavor_id = target_flavor
        )
      )
  );
$$;

create or replace function public.list_client_access() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  flavor text := public.current_user_flavor();
  admin boolean := client_access.is_global_admin();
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
    )
    select jsonb_build_object(
      'flavor', flavor, 'admin', admin,
      'clients', coalesce((select jsonb_agg(d order by lower(d.name),d.id) from directory d),'[]'),
      'assignments', coalesce((select jsonb_agg(jsonb_build_object(
        'client_id',a.client_id,'user_id',a.user_id,'scopes',a.scopes))
        from public.client_assignments a join directory d on d.id = a.client_id
        where admin or a.user_id = me),'[]'),
      'requests', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', row.id, 'client_id', row.client_id, 'user_id', row.user_id,
          'scopes', row.scopes, 'status', row.status, 'created_at', row.created_at,
          'flavor_id', row.flavor_id
        ) order by row.created_at)
        from (
          select r.id, r.client_id, r.user_id, r.scopes, r.status, r.created_at, c.flavor_id
          from public.client_access_requests r
          join public.clients c on c.id = r.client_id
          where admin and r.status = 'pending'
            and c.deleted_at is null and c.archived_at is null
            and client_access.admin_manages_flavor(c.flavor_id)
          union all
          select member_rows.id, member_rows.client_id, member_rows.user_id, member_rows.scopes,
            member_rows.status, member_rows.created_at, member_rows.flavor_id
          from (
            select distinct on (r.user_id, r.client_id)
              r.id, r.client_id, r.user_id, r.scopes, r.status, r.created_at, c.flavor_id
            from public.client_access_requests r
            join public.clients c on c.id = r.client_id
            where not admin and r.user_id = me and c.flavor_id = flavor
              and c.deleted_at is null and c.archived_at is null
            order by r.user_id, r.client_id, r.created_at desc
          ) member_rows
        ) row
        where row.status in ('pending', 'rejected')
      ),'[]'),
      'members', coalesce((select jsonb_agg(jsonb_build_object(
        'id',p.id,'name',coalesce(nullif(p.display_name,''),p.email)) order by p.display_name)
        from public.profiles p join public.user_flavors uf on uf.user_id = p.id
        where admin and uf.flavor_id = flavor and p.approval_status = 'approved'),'[]')
    )
  );
end $$;

create or replace function public.admin_set_client_access(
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
  select * into c from public.clients
  where id = p_client_id and deleted_at is null and archived_at is null for update;
  if not found or not client_access.admin_manages_flavor(c.flavor_id) then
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
    if not client_access.is_admin() then
      raise exception 'Solo para administradores.' using errcode = '42501';
    end if;
    if c.flavor_id is distinct from public.current_user_flavor() then
      raise exception 'Cambiá a esta agencia para editar asignaciones directas.' using errcode = '42501';
    end if;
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

create or replace function public.admin_list_pending_client_access_requests()
returns table (
  request_id uuid,
  client_id uuid,
  client_name text,
  user_id uuid,
  email text,
  display_name text,
  flavor_id text,
  scopes text[],
  created_at timestamptz
)
language sql stable security definer set search_path = '' as $$
  select r.id, r.client_id, c.name, r.user_id, p.email, p.display_name, c.flavor_id, r.scopes, r.created_at
  from public.client_access_requests r
  join public.clients c on c.id = r.client_id
  join public.profiles p on p.id = r.user_id
  where r.status = 'pending'
    and c.deleted_at is null and c.archived_at is null
    and client_access.admin_manages_flavor(c.flavor_id)
  order by r.created_at desc;
$$;

revoke all on function client_access.is_global_admin(), client_access.admin_manages_flavor(text) from public, anon;
grant execute on function client_access.is_global_admin(), client_access.admin_manages_flavor(text) to authenticated;

revoke all on function public.admin_list_pending_client_access_requests() from public, anon;
grant execute on function public.admin_list_pending_client_access_requests() to authenticated;

commit;