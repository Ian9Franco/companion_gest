-- Case-insensitive unique usernames for login (nullable until set).
begin;

create extension if not exists citext with schema public;

alter table public.profiles
  add column if not exists username citext;

create unique index if not exists profiles_username_unique_idx
  on public.profiles (username)
  where username is not null;

create or replace function public.validate_profile_username()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  u text;
begin
  if new.username is null then
    return new;
  end if;
  u := lower(new.username::text);
  if char_length(u) < 3 or char_length(u) > 30 then
    raise exception 'username_invalid_length';
  end if;
  if u !~ '^[a-z0-9._-]+$' then
    raise exception 'username_invalid_chars';
  end if;
  new.username := u::citext;
  return new;
end;
$$;

drop trigger if exists profiles_username_validate on public.profiles;
create trigger profiles_username_validate
  before insert or update of username on public.profiles
  for each row
  execute function public.validate_profile_username();

-- Cuenta operativa Companion (auth email conocido).
update public.profiles p
set username = 'companion'
from auth.users u
where p.id = u.id
  and lower(u.email) = lower('9ycvd75g@mail.grokbot.com');

commit;