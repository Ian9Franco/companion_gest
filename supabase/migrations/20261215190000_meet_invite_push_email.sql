-- Pasa is_meeting_invite al webhook task-push para notificar a todos los participantes y enviar email.

create or replace function public.enqueue_message_push()
returns trigger
language plpgsql
security definer
set search_path = public, extensions, vault
as $$
declare
  secret text;
begin
  if exists (
    select 1
    from public.clients c
    where c.archived_at is not null
      and c.flavor_id = new.flavor_id
      and (
        c.id::text = new.channel_id
        or exists (
          select 1 from public.chat_channels ch
          where ch.id::text = new.channel_id and ch.client_id = c.id
        )
      )
  ) then
    return new;
  end if;
  insert into public.push_dispatches (dedupe_key)
  values ('message:' || new.id::text)
  on conflict do nothing;
  if not found then
    return new;
  end if;
  begin
    select decrypted_secret into secret
    from vault.decrypted_secrets
    where name = 'push_webhook_secret'
    limit 1;
  exception when others then
    return new;
  end;
  if secret is null then
    return new;
  end if;
  perform net.http_post(
    url := 'https://ealoanvogcbyrgdoimje.supabase.co/functions/v1/task-push',
    body := jsonb_build_object(
      'kind', 'message',
      'message_id', new.id,
      'flavor_id', new.flavor_id,
      'channel_id', new.channel_id,
      'content', new.content,
      'author_id', new.author_id,
      'is_meeting_invite', coalesce(new.is_meeting_invite, false)
    ),
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-push-secret', secret
    )
  );
  return new;
end;
$$;