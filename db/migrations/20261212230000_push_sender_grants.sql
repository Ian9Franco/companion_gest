-- The push function runs as service_role. That role could execute
-- push_runtime_config, but it had no SELECT/INSERT on the workspace tables,
-- so every lookup returned 403 and no message was sent to Apple.

grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;

alter default privileges in schema public
  grant select, insert, update, delete on tables to service_role;

-- Sends one probe through the same webhook path as a real event.
-- The shared secret stays in Vault; callers only pass a user id.
create or replace function public.send_push_probe(p_user_id uuid)
returns bigint
language plpgsql
security definer
set search_path = public, extensions, vault
as $$
declare
  secret text;
  request_id bigint;
begin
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
      'user_id', p_user_id,
      'flavor_id', 'palo-alto'
    ),
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-push-secret', secret
    )
  ) into request_id;
  return request_id;
end;
$$;

revoke all on function public.send_push_probe(uuid) from public, anon, authenticated;
