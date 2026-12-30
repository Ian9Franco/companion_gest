begin;

-- Endurecimiento del registro neutro (seguimiento PR #180):
-- 1. Un solo camino de mail al admin: desactivar el trigger de alta que duplicaba token y aviso.
-- 2. current_user_flavor() vuelve a exigir membresía en public.user_flavors.
-- 3. RLS en public.flavors: solo usuarios aprobados ven sus flavors (admins ven todos).
-- 4. apply_signup_approval_decision() invalida TODOS los tokens pendientes del usuario.
-- 5. admin_list_pending_signups() y admin_apply_signup_approval() soportan registros sin flavor.
-- 6. Tabla/RPC de rate limit persistente para /api/auth/signup.

-- 1. Desactivar trigger duplicado (la ruta POST /api/auth/signup crea el único token y manda el mail).
drop trigger if exists profiles_enqueue_signup_approval on public.profiles;

create or replace function public.enqueue_signup_approval_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Desactivado intencionalmente: el flujo único vive en POST /api/auth/signup.
  return new;
end;
$$;

-- 2. current_user_flavor(): exige aprobado + membresía real en public.user_flavors.
create or replace function public.current_user_flavor()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(p.active_flavor_id, p.flavor_id)
  from public.profiles p
  join public.user_flavors uf
    on uf.user_id = p.id
   and uf.flavor_id = coalesce(p.active_flavor_id, p.flavor_id)
  where p.id = (select auth.uid())
    and p.approval_status = 'approved'::public.profile_approval_status
  limit 1;
$$;

revoke all on function public.current_user_flavor() from public, anon;
grant execute on function public.current_user_flavor() to authenticated;

-- 3. RLS en public.flavors: pendientes/sin aprobar no ven nada; aprobados solo ven los suyos; admin ve todos.
drop policy if exists "Authenticated read flavors" on public.flavors;
drop policy if exists "Approved members read allowed flavors" on public.flavors;

create policy "Approved members read allowed flavors" on public.flavors
  for select to authenticated
  using (
    exists (
      select 1
      from public.profiles p
      where p.id = (select auth.uid())
        and p.approval_status = 'approved'::public.profile_approval_status
        and (
          exists (
            select 1
            from public.user_flavors uf
            where uf.user_id = p.id
              and uf.flavor_id = flavors.id
          )
          or p.app_role = 'admin'
          or exists (
            select 1
            from public.user_flavors uf_admin
            where uf_admin.user_id = p.id
              and uf_admin.role = 'admin'
          )
        )
    )
  );

-- 4. apply_signup_approval_decision(): invalida todos los tokens pendientes del usuario al decidir.
create or replace function public.apply_signup_approval_decision(
  p_token text,
  p_decision public.profile_approval_status,
  p_target_flavor text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_token_target_flavor text;
  v_existing_flavor text;
  v_chosen_flavor text;
  v_role text;
  v_clean_param text := nullif(trim(coalesce(p_target_flavor, '')), '');
begin
  if p_decision not in ('approved', 'rejected') then
    raise exception 'Decisión inválida.' using errcode = '22023';
  end if;

  select t.user_id, t.target_flavor_id
  into v_user_id, v_token_target_flavor
  from public.signup_approval_tokens t
  where t.token = p_token
    and t.used_at is null
    and t.expires_at > now()
  for update;

  if v_user_id is null then
    return jsonb_build_object('ok', false, 'error', 'token_invalid');
  end if;

  -- Caso 1: Solicitud de acceso cross-flavor (el token ya trae target_flavor_id)
  if v_token_target_flavor is not null then
    update public.signup_approval_tokens
    set used_at = coalesce(used_at, now()), decision = p_decision
    where user_id = v_user_id
      and target_flavor_id = v_token_target_flavor
      and used_at is null;

    update public.flavor_access_requests
    set status = p_decision, decided_at = now()
    where user_id = v_user_id
      and target_flavor_id = v_token_target_flavor
      and status = 'pending'::public.profile_approval_status;

    if p_decision = 'approved' then
      insert into public.user_flavors (user_id, flavor_id, role)
      values (v_user_id, v_token_target_flavor, 'member')
      on conflict (user_id, flavor_id) do nothing;
    end if;

    return jsonb_build_object(
      'ok', true,
      'user_id', v_user_id,
      'decision', p_decision,
      'target_flavor_id', v_token_target_flavor,
      'request_type', 'flavor_access'
    );
  end if;

  -- Caso 2: Alta inicial sin flavor -> el admin elige el flavor al aprobar
  select p.flavor_id, coalesce(p.app_role, 'member')
  into v_existing_flavor, v_role
  from public.profiles p
  where p.id = v_user_id
  for update;

  if p_decision = 'approved' then
    v_chosen_flavor := coalesce(v_clean_param, v_existing_flavor);
    if v_chosen_flavor is null then
      return jsonb_build_object('ok', false, 'error', 'missing_flavor');
    end if;

    update public.signup_approval_tokens
    set used_at = coalesce(used_at, now()),
        decision = p_decision,
        target_flavor_id = case when token = p_token then v_chosen_flavor else target_flavor_id end
    where user_id = v_user_id
      and used_at is null;

    update public.profiles
    set flavor_id = v_chosen_flavor,
        active_flavor_id = v_chosen_flavor,
        approval_status = 'approved'::public.profile_approval_status
    where id = v_user_id;

    insert into public.user_flavors (user_id, flavor_id, role)
    values (v_user_id, v_chosen_flavor, v_role)
    on conflict (user_id, flavor_id) do update set role = excluded.role;

    update public.flavor_access_requests
    set status = 'approved'::public.profile_approval_status,
        target_flavor_id = coalesce(target_flavor_id, v_chosen_flavor),
        decided_at = now()
    where user_id = v_user_id
      and status = 'pending'::public.profile_approval_status;

    return jsonb_build_object(
      'ok', true,
      'user_id', v_user_id,
      'decision', 'approved',
      'target_flavor_id', v_chosen_flavor,
      'request_type', 'signup'
    );
  end if;

  -- Rechazo de alta inicial (no asigna flavor e invalida todos los tokens pendientes del usuario)
  update public.signup_approval_tokens
  set used_at = coalesce(used_at, now()),
      decision = 'rejected'::public.profile_approval_status
  where user_id = v_user_id
    and used_at is null;

  update public.profiles
  set approval_status = 'rejected'::public.profile_approval_status
  where id = v_user_id;

  update public.flavor_access_requests
  set status = 'rejected'::public.profile_approval_status,
      decided_at = now()
  where user_id = v_user_id
    and status = 'pending'::public.profile_approval_status;

  return jsonb_build_object(
    'ok', true,
    'user_id', v_user_id,
    'decision', 'rejected',
    'target_flavor_id', null,
    'request_type', 'signup'
  );
end;
$$;

revoke all on function public.apply_signup_approval_decision(text, public.profile_approval_status, text)
  from public, anon, authenticated;
grant execute on function public.apply_signup_approval_decision(text, public.profile_approval_status, text)
  to service_role;

-- 5. Panel de aprobaciones en Equipo: incluir registros sin flavor (flavor_id IS NULL) para admins.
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
    and (
      public.is_flavor_admin(p.flavor_id)
      or (
        p.flavor_id is null
        and exists (
          select 1
          from public.profiles a
          where a.id = (select auth.uid())
            and a.approval_status = 'approved'::public.profile_approval_status
            and (
              a.app_role = 'admin'
              or exists (
                select 1
                from public.user_flavors uf
                where uf.user_id = a.id
                  and uf.role = 'admin'
              )
            )
        )
      )
    )
  order by p.created_at desc;
$$;

revoke all on function public.admin_list_pending_signups() from public, anon;
grant execute on function public.admin_list_pending_signups() to authenticated;

-- 6. Rate limit persistente para rutas públicas (solo service_role).
create table if not exists public.auth_rate_limits (
  key text primary key,
  count integer not null default 1,
  reset_at timestamptz not null,
  updated_at timestamptz not null default now()
);

alter table public.auth_rate_limits enable row level security;

revoke all on table public.auth_rate_limits from public, anon, authenticated;
grant select, insert, update, delete on table public.auth_rate_limits to service_role;

create or replace function public.check_rate_limit(
  p_key text,
  p_max_attempts integer,
  p_window_seconds integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := now();
  v_row public.auth_rate_limits%rowtype;
  v_reset timestamptz := v_now + make_interval(secs => greatest(1, p_window_seconds));
begin
  if p_key is null or trim(p_key) = '' then
    return jsonb_build_object('ok', false, 'retry_after_sec', 60);
  end if;

  insert into public.auth_rate_limits (key, count, reset_at, updated_at)
  values (p_key, 1, v_reset, v_now)
  on conflict (key) do update
    set count = case
          when public.auth_rate_limits.reset_at <= v_now then 1
          else public.auth_rate_limits.count + 1
        end,
        reset_at = case
          when public.auth_rate_limits.reset_at <= v_now then v_reset
          else public.auth_rate_limits.reset_at
        end,
        updated_at = v_now
  returning * into v_row;

  if v_row.count > greatest(1, p_max_attempts) then
    return jsonb_build_object(
      'ok', false,
      'retry_after_sec', greatest(1, ceil(extract(epoch from (v_row.reset_at - v_now)))::integer)
    );
  end if;

  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.check_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.check_rate_limit(text, integer, integer) to service_role;

commit;
