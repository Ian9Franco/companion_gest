begin;

-- Registro neutro sin flavor: las cuentas nuevas quedan `pending` con `flavor_id` y
-- `active_flavor_id` en NULL hasta que un administrador apruebe y asigne el flavor.
-- Compatible hacia atrás: NO modifica usuarios aprobados existentes.

-- 1. Permitir NULL en flavor_id / active_flavor_id de profiles y en flavor_access_requests.
alter table public.profiles
  alter column flavor_id drop not null;

alter table public.profiles
  alter column active_flavor_id drop not null;

alter table public.flavor_access_requests
  alter column target_flavor_id drop not null;

-- 2. Asegurar columnas y expiración de 7 días en signup_approval_tokens.
alter table public.signup_approval_tokens
  add column if not exists target_flavor_id text;

alter table public.signup_approval_tokens
  add column if not exists used_at timestamptz;

alter table public.signup_approval_tokens
  add column if not exists expires_at timestamptz not null default (now() + interval '7 days');

alter table public.signup_approval_tokens
  alter column expires_at set default (now() + interval '7 days');

-- 3. Trigger de alta: permite perfiles pendientes sin flavor; nunca auto-asigna membresía.
create or replace function public.enroll_profile_flavor()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.role() = 'authenticated' then
    if new.id is distinct from auth.uid() then
      raise exception 'Solo podés crear tu propio perfil.' using errcode = '42501';
    end if;
    if new.approval_status is null then
      new.approval_status := 'pending';
    end if;
    new.app_role := coalesce(new.app_role, 'member');
    if new.approval_status = 'pending' then
      -- En self-signup pendiente no se expone ni asigna ningún flavor.
      new.flavor_id := null;
      new.active_flavor_id := null;
    elsif new.active_flavor_id is null then
      new.active_flavor_id := new.flavor_id;
    end if;
  else
    if new.approval_status is null then
      new.approval_status := case when new.flavor_id is null then 'pending' else 'approved' end;
    end if;
    if new.approval_status = 'approved' and new.active_flavor_id is null then
      new.active_flavor_id := new.flavor_id;
    end if;
  end if;
  return new;
end;
$$;

create or replace function public.enroll_profile_flavor_membership()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.approval_status = 'approved' and new.flavor_id is not null then
    insert into public.user_flavors (user_id, flavor_id, role)
    values (new.id, new.flavor_id, coalesce(new.app_role, 'member'))
    on conflict (user_id, flavor_id) do nothing;
  end if;
  return new;
end;
$$;

create or replace function public.enroll_profile_flavor_membership_on_approval()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.approval_status = 'approved'
     and old.approval_status is distinct from 'approved'
     and new.flavor_id is not null then
    insert into public.user_flavors (user_id, flavor_id, role)
    values (new.id, new.flavor_id, coalesce(new.app_role, 'member'))
    on conflict (user_id, flavor_id) do nothing;
    if new.active_flavor_id is null then
      new.active_flavor_id := new.flavor_id;
    end if;
  end if;
  return new;
end;
$$;

-- Permitir únicamente la asignación inicial del flavor (NULL -> valor).
-- La asignación la hace el servidor o la RPC de aprobación, nunca el propio usuario.
create or replace function public.prevent_profile_flavor_change()
returns trigger
language plpgsql
set search_path = 'public'
as $$
begin
  if tg_op = 'UPDATE' and new.flavor_id is distinct from old.flavor_id then
    if old.flavor_id is null
       and new.flavor_id is not null
       and current_user not in ('authenticated', 'anon') then
      return new;
    end if;
    raise exception 'flavor_id cannot be changed';
  end if;
  return new;
end;
$$;

-- 4. RLS / helper: un usuario pendiente o sin flavor jamás recibe un flavor activo.
create or replace function public.current_user_flavor()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(p.active_flavor_id, p.flavor_id)
  from public.profiles p
  where p.id = (select auth.uid())
    and p.approval_status = 'approved'
    and coalesce(p.active_flavor_id, p.flavor_id) is not null
  limit 1;
$$;

revoke all on function public.current_user_flavor() from public, anon;
grant execute on function public.current_user_flavor() to authenticated;

-- 5. RPC de decisión actualizada para recibir el flavor elegido al aprobar.
-- Compatible hacia atrás con llamadas de 2 parámetros (p_target_flavor default null).
drop function if exists public.apply_signup_approval_decision(text, public.profile_approval_status);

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
    set used_at = now(), decision = p_decision
    where token = p_token;

    update public.flavor_access_requests
    set status = p_decision, decided_at = now()
    where user_id = v_user_id
      and target_flavor_id = v_token_target_flavor
      and status = 'pending'::public.profile_approval_status;

    update public.signup_approval_tokens
    set used_at = coalesce(used_at, now()), decision = p_decision
    where user_id = v_user_id
      and target_flavor_id = v_token_target_flavor
      and used_at is null;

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
    set used_at = now(), decision = p_decision, target_flavor_id = v_chosen_flavor
    where token = p_token;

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

  -- Rechazo de alta inicial (no asigna flavor)
  update public.signup_approval_tokens
  set used_at = now(), decision = 'rejected'::public.profile_approval_status
  where token = p_token;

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

commit;
