begin;

-- An operator approves a specific Supabase Auth identity for its first agency.
create table if not exists public.agency_profile_invitations (
  user_id uuid not null references auth.users(id) on delete cascade,
  flavor_id text not null references public.flavors(id) on delete cascade,
  expires_at timestamptz not null default (now() + interval '7 days'),
  primary key (user_id, flavor_id)
);

alter table public.agency_profile_invitations enable row level security;
revoke all on public.agency_profile_invitations from public, anon, authenticated;
grant select, insert, update, delete on public.agency_profile_invitations to service_role;

create or replace function public.enroll_profile_flavor()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.role() = 'authenticated' then
    if new.id is distinct from auth.uid() then
      raise exception 'La invitación corresponde a otra cuenta.' using errcode = '42501';
    end if;
    delete from public.agency_profile_invitations
    where user_id = new.id and flavor_id = new.flavor_id and expires_at > now();
    if not found then
      raise exception 'Se necesita una invitación vigente para esta agencia.' using errcode = '42501';
    end if;
    new.app_role := 'member';
    new.active_flavor_id := new.flavor_id;
  elsif new.active_flavor_id is null then
    new.active_flavor_id := new.flavor_id;
  end if;
  return new;
end;
$$;

create or replace function public.guard_profile_app_role()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if auth.role() = 'authenticated' and new.app_role is distinct from old.app_role then
    raise exception 'El rol de acceso se administra desde el servidor.' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_guard_app_role on public.profiles;
create trigger profiles_guard_app_role before update of app_role on public.profiles
for each row execute function public.guard_profile_app_role();
revoke all on function public.enroll_profile_flavor() from public, anon, authenticated;
revoke all on function public.guard_profile_app_role() from public, anon, authenticated;

-- The replacement bucket starts private. Lock down earlier objects and preserve
-- their original message visibility using a mapping captured at migration time.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'chat-media-private', 'chat-media-private', false, 5242880,
  array['image/webp', 'image/jpeg', 'image/png', 'image/gif']
) on conflict (id) do update set public = false;
update storage.buckets set public = false where id = 'chat-media';

create table public.chat_media_legacy_messages (
  object_name text not null,
  message_id uuid not null references public.team_messages(id) on delete cascade,
  primary key (object_name, message_id)
);
alter table public.chat_media_legacy_messages enable row level security;
revoke all on public.chat_media_legacy_messages from public, anon, authenticated;
grant select on public.chat_media_legacy_messages to authenticated;
create policy chat_media_legacy_message_access on public.chat_media_legacy_messages
for select to authenticated using (
  exists (select 1 from public.team_messages where id = message_id)
);

insert into public.chat_media_legacy_messages (object_name, message_id)
select match.parts[1], message.id
from public.team_messages as message
cross join lateral regexp_matches(
  message.content, '/storage/v1/object/public/chat-media/([a-z0-9-]+/[A-Za-z0-9_.-]+)[)]', 'g'
) as match(parts)
where message.content like '%/storage/v1/object/public/chat-media/%'
  and split_part(match.parts[1], '/', 1) = message.flavor_id
on conflict do nothing;

drop policy if exists chat_media_public_read on storage.objects;
drop policy if exists chat_media_authenticated_upload on storage.objects;

create policy chat_media_legacy_read on storage.objects
for select to authenticated using (
  bucket_id = 'chat-media'
  and (storage.foldername(name))[1] = (select public.current_user_flavor())
  and exists (select 1 from public.chat_media_legacy_messages where object_name = name)
);

create policy chat_media_member_read on storage.objects
for select to authenticated using (
  bucket_id = 'chat-media-private'
  and cardinality(storage.foldername(name)) = 3
  and (storage.foldername(name))[1] = (select public.current_user_flavor())
  and public.can_read_team_channel((storage.foldername(name))[2])
);

create policy chat_media_member_upload on storage.objects
for insert to authenticated with check (
  bucket_id = 'chat-media-private'
  and cardinality(storage.foldername(name)) = 3
  and (storage.foldername(name))[1] = (select public.current_user_flavor())
  and (storage.foldername(name))[3] = (select auth.uid())::text
  and public.can_read_team_channel((storage.foldername(name))[2])
);

commit;
