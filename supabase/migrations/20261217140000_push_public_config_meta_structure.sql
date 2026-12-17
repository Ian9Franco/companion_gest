begin;

-- Public VAPID key for browser subscriptions (never exposes private key or webhook secret).
create or replace function public.push_public_config()
returns json
language sql
stable
security definer
set search_path = public, extensions, vault
as $$
  select json_build_object(
    'vapid_public',
    (
      select decrypted_secret
      from vault.decrypted_secrets
      where name = 'vapid_public_key'
      limit 1
    )
  );
$$;

revoke all on function public.push_public_config() from public;
grant execute on function public.push_public_config() to anon, authenticated;

-- Authenticated users can send themselves a test push through the same webhook path.
create or replace function public.send_push_test(p_flavor_id text default null)
returns bigint
language plpgsql
security definer
set search_path = public, extensions, vault
as $$
declare
  secret text;
  flavor text := coalesce(nullif(trim(p_flavor_id), ''), public.current_user_flavor());
  request_id bigint;
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'Tenés que iniciar sesión.' using errcode = '42501';
  end if;
  if flavor is null then
    raise exception 'Elegí un equipo.' using errcode = '22023';
  end if;
  select decrypted_secret into secret
  from vault.decrypted_secrets
  where name = 'push_webhook_secret'
  limit 1;
  if secret is null then
    raise exception 'Falta el secreto del webhook';
  end if;
  select net.http_post(
    url := 'https://ealoanvogcbyrgdoimje.supabase.co/functions/v1/task-push',
    body := jsonb_build_object(
      'kind', 'test',
      'user_id', me,
      'flavor_id', flavor
    ),
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-push-secret', secret
    )
  ) into request_id;
  return request_id;
end;
$$;

revoke all on function public.send_push_test(text) from public, anon;
grant execute on function public.send_push_test(text) to authenticated;

-- Recipients with read access to Meta Ads data for a client (members, scoped grants, flavor admins).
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
      or p.app_role = 'admin'
    );
$$;

revoke all on function public.client_ad_push_recipients(uuid) from public, anon, authenticated;
grant execute on function public.client_ad_push_recipients(uuid) to service_role;

-- One grouped push per client per Meta structure sync batch (anti-spam).
create or replace function public.enqueue_meta_structure_push(
  p_client_id uuid,
  p_flavor_id text,
  p_batch_synced_at timestamptz,
  p_change_count integer,
  p_summary text
)
returns bigint
language plpgsql
security definer
set search_path = public, extensions, vault
as $$
declare
  secret text;
  dedupe text;
  request_id bigint;
begin
  if p_client_id is null or p_change_count is null or p_change_count <= 0 then
    return null;
  end if;
  dedupe := 'meta_structure:' || p_client_id::text || ':' || coalesce(
    to_char(p_batch_synced_at at time zone 'utc', 'YYYYMMDDHH24MISSMS'),
    to_char(now() at time zone 'utc', 'YYYYMMDDHH24MISSMS')
  );
  insert into public.push_dispatches (dedupe_key)
  values (dedupe)
  on conflict do nothing;
  if not found then
    return null;
  end if;
  begin
    select decrypted_secret into secret
    from vault.decrypted_secrets
    where name = 'push_webhook_secret'
    limit 1;
  exception when others then
    return null;
  end;
  if secret is null then
    return null;
  end if;
  select net.http_post(
    url := 'https://ealoanvogcbyrgdoimje.supabase.co/functions/v1/task-push',
    body := jsonb_build_object(
      'kind', 'meta_structure',
      'client_id', p_client_id,
      'flavor_id', p_flavor_id,
      'batch_synced_at', p_batch_synced_at,
      'change_count', p_change_count,
      'summary', left(coalesce(p_summary, ''), 500)
    ),
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-push-secret', secret
    )
  ) into request_id;
  return request_id;
end;
$$;

revoke all on function public.enqueue_meta_structure_push(uuid, text, timestamptz, integer, text)
  from public, anon, authenticated;
grant execute on function public.enqueue_meta_structure_push(uuid, text, timestamptz, integer, text)
  to service_role;

commit;