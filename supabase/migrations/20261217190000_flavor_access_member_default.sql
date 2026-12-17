begin;

-- New cross-flavor memberships start as members. Existing memberships retain their roles.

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
      values (v_user_id, v_target_flavor, 'member')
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

revoke all on function public.admin_apply_flavor_access(uuid, text, public.profile_approval_status)
  from public, anon;
grant execute on function public.admin_apply_flavor_access(uuid, text, public.profile_approval_status)
  to authenticated;

commit;
