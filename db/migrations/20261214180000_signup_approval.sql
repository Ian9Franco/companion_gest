begin;

-- Manual signup approval: new profiles stay pending until an admin approves via email link.

create type public.profile_approval_status as enum ('pending', 'approved', 'rejected');

alter table public.profiles
  add column if not exists approval_status public.profile_approval_status not null default 'pending';

update public.profiles
set approval_status = 'approved'::public.profile_approval_status
where approval_status = 'pending'::public.profile_approval_status;

alter table public.profiles
  alter column approval_status set default 'pending'::public.profile_approval_status;

create table if not exists public.signup_approval_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  token text not null unique default encode(gen_random_bytes(32), 'hex'),
  decision public.profile_approval_status,
  used_at timestamptz,
  expires_at timestamptz not null default (now() + interval '14 days'),
  created_at timestamptz not null default now()
);

create index if not exists signup_approval_tokens_user_idx
  on public.signup_approval_tokens (user_id, created_at desc);

alter table public.signup_approval_tokens enable row level security;
revoke all on public.signup_approval_tokens from public, anon, authenticated;
grant select, insert, update, delete on public.signup_approval_tokens to service_role;

-- Replace invitation-gated onboarding with approval_status pending for self-signup.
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
    if new.active_flavor_id is null then
      new.active_flavor_id := new.flavor_id;
    end if;
  else
    if new.approval_status is null then
      new.approval_status := 'approved';
    end if;
    if new.active_flavor_id is null then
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
  if new.approval_status = 'approved' then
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
     and old.approval_status is distinct from 'approved' then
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

drop trigger if exists profiles_enroll_on_approval on public.profiles;
create trigger profiles_enroll_on_approval
  before update of approval_status on public.profiles
  for each row
  execute function public.enroll_profile_flavor_membership_on_approval();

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
  limit 1;
$$;

revoke all on function public.current_user_flavor() from public, anon;
grant execute on function public.current_user_flavor() to authenticated;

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
  v_flavor text;
  v_role text;
begin
  if p_decision not in ('approved', 'rejected') then
    raise exception 'Decisión inválida.' using errcode = '22023';
  end if;

  select t.user_id into v_user_id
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

  update public.profiles
  set approval_status = p_decision
  where id = v_user_id
  returning flavor_id, coalesce(app_role, 'member') into v_flavor, v_role;

  if p_decision = 'approved' then
    insert into public.user_flavors (user_id, flavor_id, role)
    values (v_user_id, v_flavor, v_role)
    on conflict (user_id, flavor_id) do update set role = excluded.role;
  end if;

  return jsonb_build_object('ok', true, 'user_id', v_user_id, 'decision', p_decision);
end;
$$;

revoke all on function public.apply_signup_approval_decision(text, public.profile_approval_status)
  from public, anon, authenticated;
grant execute on function public.apply_signup_approval_decision(text, public.profile_approval_status)
  to service_role;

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
    'function_url', coalesce(
      (
        select decrypted_secret
        from vault.decrypted_secrets
        where name = 'signup_approval_function_url'
        limit 1
      ),
      'https://ealoanvogcbyrgdoimje.supabase.co/functions/v1/signup-approval'
    )
  );
$$;

revoke all on function public.signup_approval_runtime_config() from public, anon, authenticated;
grant execute on function public.signup_approval_runtime_config() to service_role;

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

  select coalesce(
    (
      select decrypted_secret
      from vault.decrypted_secrets
      where name = 'signup_approval_function_url'
      limit 1
    ),
    'https://ealoanvogcbyrgdoimje.supabase.co/functions/v1/signup-approval'
  ) into base_url;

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

drop trigger if exists profiles_enqueue_signup_approval on public.profiles;
create trigger profiles_enqueue_signup_approval
  after insert on public.profiles
  for each row
  execute function public.enqueue_signup_approval_notify();

revoke all on function public.enqueue_signup_approval_notify() from public, anon, authenticated;

commit;