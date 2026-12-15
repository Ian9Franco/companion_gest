begin;

-- Solicitudes de acceso cross-flavor para cuentas ya aprobadas en otra agencia.

create table if not exists public.flavor_access_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  target_flavor_id text not null,
  status public.profile_approval_status not null default 'pending',
  created_at timestamptz not null default now(),
  decided_at timestamptz
);

create unique index if not exists flavor_access_requests_pending_uniq
  on public.flavor_access_requests (user_id, target_flavor_id)
  where status = 'pending'::public.profile_approval_status;

create index if not exists flavor_access_requests_flavor_status_idx
  on public.flavor_access_requests (target_flavor_id, status, created_at desc);

alter table public.flavor_access_requests enable row level security;

drop policy if exists "flavor_access_requests_select_own" on public.flavor_access_requests;
create policy "flavor_access_requests_select_own"
  on public.flavor_access_requests
  for select
  to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.flavor_access_requests from public, anon;
grant select on public.flavor_access_requests to authenticated;
grant select, insert, update, delete on public.flavor_access_requests to service_role;

-- Extender signup_approval_tokens para distinguir alta inicial (null) vs acceso a otro flavor.
alter table public.signup_approval_tokens
  add column if not exists target_flavor_id text;

create index if not exists signup_approval_tokens_user_flavor_idx
  on public.signup_approval_tokens (user_id, target_flavor_id, created_at desc);

-- RPC para que una cuenta ya aprobada solicite acceso a otra agencia (flavor).
create or replace function public.request_flavor_access(p_target_flavor text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_status public.profile_approval_status;
  v_clean_flavor text := nullif(trim(coalesce(p_target_flavor, '')), '');
  v_token text;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'unauthenticated');
  end if;

  if v_clean_flavor is null then
    return jsonb_build_object('ok', false, 'error', 'invalid_flavor');
  end if;

  select p.approval_status into v_status
  from public.profiles p
  where p.id = v_uid;

  if v_status is distinct from 'approved'::public.profile_approval_status then
    return jsonb_build_object('ok', false, 'error', 'account_not_approved');
  end if;

  if exists (
    select 1
    from public.user_flavors uf
    where uf.user_id = v_uid
      and uf.flavor_id = v_clean_flavor
  ) then
    return jsonb_build_object('ok', true, 'already_member', true, 'target_flavor_id', v_clean_flavor);
  end if;

  if exists (
    select 1
    from public.flavor_access_requests r
    where r.user_id = v_uid
      and r.target_flavor_id = v_clean_flavor
      and r.status = 'pending'::public.profile_approval_status
  ) then
    return jsonb_build_object('ok', true, 'already_pending', true, 'target_flavor_id', v_clean_flavor);
  end if;

  insert into public.flavor_access_requests (user_id, target_flavor_id, status)
  values (v_uid, v_clean_flavor, 'pending'::public.profile_approval_status);

  insert into public.signup_approval_tokens (user_id, target_flavor_id)
  values (v_uid, v_clean_flavor)
  returning token into v_token;

  return jsonb_build_object(
    'ok', true,
    'created', true,
    'target_flavor_id', v_clean_flavor
  );
end;
$$;

revoke all on function public.request_flavor_access(text) from public, anon;
grant execute on function public.request_flavor_access(text) to authenticated;

-- Actualizar apply_signup_approval_decision para soportar tanto alta inicial como acceso cross-flavor.
create or replace function public.apply_signup_approval_decision(
  p_token text,
  p_decision public.profile_approval_status
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_target_flavor text;
  v_flavor text;
  v_role text;
begin
  if p_decision not in ('approved', 'rejected') then
    raise exception 'Decisión inválida.' using errcode = '22023';
  end if;

  select t.user_id, t.target_flavor_id
  into v_user_id, v_target_flavor
  from public.signup_approval_tokens t
  where t.token = p_token
    and t.used_at is null
    and t.expires_at > now()
  for update;

  if v_user_id is null then
    return jsonb_build_object('ok', false, 'error', 'token_invalid');
  end if;

  update public.signup_approval_tokens
  set used_at = now(), decision = p_decision
  where token = p_token;

  -- Caso 1: Solicitud de acceso a otro flavor (no altera approval_status global del perfil)
  if v_target_flavor is not null then
    select coalesce(p.app_role, 'member') into v_role
    from public.profiles p
    where p.id = v_user_id;

    update public.flavor_access_requests
    set status = p_decision, decided_at = now()
    where user_id = v_user_id
      and target_flavor_id = v_target_flavor
      and status = 'pending'::public.profile_approval_status;

    update public.signup_approval_tokens
    set used_at = coalesce(used_at, now()), decision = p_decision
    where user_id = v_user_id
      and target_flavor_id = v_target_flavor
      and used_at is null;

    if p_decision = 'approved' then
      insert into public.user_flavors (user_id, flavor_id, role)
      values (v_user_id, v_target_flavor, coalesce(v_role, 'member'))
      on conflict (user_id, flavor_id) do nothing;
    end if;

    return jsonb_build_object(
      'ok', true,
      'user_id', v_user_id,
      'decision', p_decision,
      'target_flavor_id', v_target_flavor,
      'request_type', 'flavor_access'
    );
  end if;

  -- Caso 2: Alta inicial de cuenta nueva
  update public.profiles
  set approval_status = p_decision
  where id = v_user_id
  returning flavor_id, coalesce(app_role, 'member') into v_flavor, v_role;

  if p_decision = 'approved' then
    insert into public.user_flavors (user_id, flavor_id, role)
    values (v_user_id, v_flavor, v_role)
    on conflict (user_id, flavor_id) do update set role = excluded.role;
  end if;

  return jsonb_build_object(
    'ok', true,
    'user_id', v_user_id,
    'decision', p_decision,
    'target_flavor_id', v_flavor,
    'request_type', 'signup'
  );
end;
$$;

revoke all on function public.apply_signup_approval_decision(text, public.profile_approval_status)
  from public, anon, authenticated;
grant execute on function public.apply_signup_approval_decision(text, public.profile_approval_status)
  to service_role;

-- RPCs para aprobar/rechazar solicitudes cross-flavor desde el panel in-app del equipo.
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
    and exists (
      select 1
      from public.profiles admin
      where admin.id = (select auth.uid())
        and admin.app_role = 'admin'
        and admin.approval_status = 'approved'::public.profile_approval_status
        and (
          admin.flavor_id = r.target_flavor_id
          or exists (
            select 1
            from public.user_flavors uf
            where uf.user_id = admin.id
              and uf.flavor_id = r.target_flavor_id
          )
        )
    )
  order by r.created_at desc;
$$;

revoke all on function public.admin_list_pending_flavor_requests() from public, anon;
grant execute on function public.admin_list_pending_flavor_requests() to authenticated;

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
  v_role text;
  v_allowed boolean;
begin
  if p_decision not in ('approved', 'rejected') then
    raise exception 'Decisión inválida.' using errcode = '22023';
  end if;

  select exists (
    select 1
    from public.profiles admin
    join public.flavor_access_requests req
      on req.user_id = p_user_id
     and req.target_flavor_id = p_target_flavor
     and req.status = 'pending'::public.profile_approval_status
    where admin.id = (select auth.uid())
      and admin.app_role = 'admin'
      and admin.approval_status = 'approved'::public.profile_approval_status
      and (
        admin.flavor_id = p_target_flavor
        or exists (
          select 1
          from public.user_flavors uf
          where uf.user_id = admin.id
            and uf.flavor_id = p_target_flavor
        )
      )
  ) into v_allowed;

  if not v_allowed then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;

  select coalesce(p.app_role, 'member') into v_role
  from public.profiles p
  where p.id = p_user_id;

  update public.flavor_access_requests
  set status = p_decision, decided_at = now()
  where user_id = p_user_id
    and target_flavor_id = p_target_flavor
    and status = 'pending'::public.profile_approval_status;

  if p_decision = 'approved' then
    insert into public.user_flavors (user_id, flavor_id, role)
    values (p_user_id, p_target_flavor, coalesce(v_role, 'member'))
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

revoke all on function public.admin_apply_flavor_access(uuid, text, public.profile_approval_status)
  from public, anon;
grant execute on function public.admin_apply_flavor_access(uuid, text, public.profile_approval_status)
  to authenticated;

commit;
