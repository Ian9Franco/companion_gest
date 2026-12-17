begin;

-- Agency authorization follows the stored membership without rewriting any roles.

create or replace function public.is_flavor_admin(p_flavor text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.profiles p
    join public.user_flavors uf on uf.user_id = p.id and uf.flavor_id = p_flavor
    where p.id = auth.uid()
      and p.approval_status = 'approved'
      and uf.role = 'admin'
  );
$$;

create or replace function client_access.admin_manages_flavor(target_flavor text) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_flavor_admin(target_flavor);
$$;

create or replace function client_access.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_flavor_admin(public.current_user_flavor());
$$;

create or replace function public.list_client_access() returns jsonb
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
          where r.status = 'pending'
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

drop function if exists client_access.is_global_admin();

create or replace function public.admin_list_pending_signups()
returns table (
  user_id uuid,
  email text,
  display_name text,
  flavor_id text,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.email, p.display_name, p.flavor_id, p.created_at
  from public.profiles p
  where p.approval_status = 'pending'::public.profile_approval_status
    and public.is_flavor_admin(p.flavor_id)
  order by p.created_at desc;
$$;

create or replace function public.admin_apply_signup_approval(
  p_user_id uuid,
  p_decision public.profile_approval_status
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_flavor text;
  v_role text;
  v_allowed boolean;
begin
  if p_decision not in ('approved', 'rejected') then
    raise exception 'Decisión inválida.' using errcode = '22023';
  end if;

  select exists (
    select 1
    from public.profiles target
    where target.id = p_user_id
      and target.approval_status = 'pending'::public.profile_approval_status
      and public.is_flavor_admin(target.flavor_id)
  ) into v_allowed;

  if not v_allowed then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;

  update public.profiles
  set approval_status = p_decision
  where id = p_user_id
  returning flavor_id, coalesce(app_role, 'member') into v_flavor, v_role;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;

  if p_decision = 'approved' then
    insert into public.user_flavors (user_id, flavor_id, role)
    values (p_user_id, v_flavor, v_role)
    on conflict (user_id, flavor_id) do update set role = excluded.role;
  end if;

  update public.signup_approval_tokens
  set used_at = coalesce(used_at, now()), decision = p_decision
  where user_id = p_user_id
    and used_at is null;

  return jsonb_build_object('ok', true, 'user_id', p_user_id, 'decision', p_decision);
end;
$$;

create or replace function public.admin_list_pending_flavor_requests()
returns table (
  request_id uuid,
  user_id uuid,
  email text,
  display_name text,
  flavor_id text,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, r.user_id, p.email, p.display_name, r.target_flavor_id, r.created_at
  from public.flavor_access_requests r
  join public.profiles p on p.id = r.user_id
  where r.status = 'pending'::public.profile_approval_status
    and public.is_flavor_admin(r.target_flavor_id)
  order by r.created_at desc;
$$;

create or replace function public.admin_apply_flavor_access(
  p_user_id uuid,
  p_target_flavor text,
  p_decision public.profile_approval_status
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_allowed boolean;
begin
  if p_decision not in ('approved', 'rejected') then
    raise exception 'Decisión inválida.' using errcode = '22023';
  end if;

  select exists (
    select 1
    from public.flavor_access_requests req
    where req.user_id = p_user_id
      and req.target_flavor_id = p_target_flavor
      and req.status = 'pending'::public.profile_approval_status
      and public.is_flavor_admin(req.target_flavor_id)
  ) into v_allowed;

  if not v_allowed then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;

  update public.flavor_access_requests
  set status = p_decision, decided_at = now()
  where user_id = p_user_id
    and target_flavor_id = p_target_flavor
    and status = 'pending'::public.profile_approval_status;

  if p_decision = 'approved' then
    insert into public.user_flavors (user_id, flavor_id, role)
    values (p_user_id, p_target_flavor, 'member')
    on conflict (user_id, flavor_id) do nothing;
  end if;

  update public.signup_approval_tokens
  set used_at = coalesce(used_at, now()), decision = p_decision
  where user_id = p_user_id
    and target_flavor_id = p_target_flavor
    and used_at is null;

  return jsonb_build_object(
    'ok', true,
    'user_id', p_user_id,
    'target_flavor_id', p_target_flavor,
    'decision', p_decision
  );
end;
$$;

create or replace function public.client_ad_push_recipients(p_client_id uuid)
returns setof uuid
language sql
stable
security definer
set search_path = public
as $$
  select distinct p.id
  from public.clients c
  join public.user_flavors uf on uf.flavor_id = c.flavor_id
  join public.profiles p on p.id = uf.user_id
  where c.id = p_client_id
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
          and (a.scopes && array['all', 'ads', 'marketing']::text[])
      )
      or uf.role = 'admin'
    );
$$;

commit;
