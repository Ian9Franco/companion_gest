begin;

-- Vercel notify URL (Vault) y aprobación in-app para admins de plataforma.

create or replace function public.signup_approval_runtime_config()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'webhook_secret', (
      select decrypted_secret
      from vault.decrypted_secrets
      where name = 'signup_approval_webhook_secret'
      limit 1
    ),
    'function_url', (
      select decrypted_secret
      from vault.decrypted_secrets
      where name = 'signup_approval_notify_url'
      limit 1
    )
  );
$$;

create or replace function public.enqueue_signup_approval_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  secret text;
  base_url text;
  v_token text;
begin
  if new.approval_status is distinct from 'pending' then
    return new;
  end if;

  insert into public.signup_approval_tokens (user_id)
  values (new.id)
  returning token into v_token;

  begin
    select decrypted_secret into secret
    from vault.decrypted_secrets
    where name = 'signup_approval_webhook_secret'
    limit 1;
  exception when others then
    return new;
  end;

  if secret is null then
    return new;
  end if;

  select decrypted_secret into base_url
  from vault.decrypted_secrets
  where name = 'signup_approval_notify_url'
  limit 1;

  if base_url is null then
    return new;
  end if;

  perform net.http_post(
    url := base_url,
    body := jsonb_build_object(
      'kind', 'notify',
      'user_id', new.id,
      'token', v_token,
      'email', new.email,
      'display_name', new.display_name,
      'flavor_id', new.flavor_id
    ),
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-signup-approval-secret', secret
    )
  );

  return new;
end;
$$;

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
    and exists (
      select 1
      from public.profiles admin
      where admin.id = (select auth.uid())
        and admin.app_role = 'admin'
        and admin.approval_status = 'approved'::public.profile_approval_status
        and (
          admin.flavor_id = p.flavor_id
          or exists (
            select 1
            from public.user_flavors uf
            where uf.user_id = admin.id
              and uf.flavor_id = p.flavor_id
          )
        )
    )
  order by p.created_at desc;
$$;

revoke all on function public.admin_list_pending_signups() from public, anon;
grant execute on function public.admin_list_pending_signups() to authenticated;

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
    from public.profiles admin
    join public.profiles target on target.id = p_user_id
    where admin.id = (select auth.uid())
      and admin.app_role = 'admin'
      and admin.approval_status = 'approved'::public.profile_approval_status
      and target.approval_status = 'pending'::public.profile_approval_status
      and (
        admin.flavor_id = target.flavor_id
        or exists (
          select 1
          from public.user_flavors uf
          where uf.user_id = admin.id
            and uf.flavor_id = target.flavor_id
        )
      )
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

revoke all on function public.admin_apply_signup_approval(uuid, public.profile_approval_status)
  from public, anon;
grant execute on function public.admin_apply_signup_approval(uuid, public.profile_approval_status)
  to authenticated;

commit;