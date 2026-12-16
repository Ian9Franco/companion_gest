begin;

-- Solo se accede desde las rutas autenticadas del servidor. Sin políticas de cliente.
create table public.drive_accounts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  google_id text not null unique,
  email text not null,
  secret text,
  connected_at timestamptz default now()
);

create table public.drive_allocations (
  account_id uuid references public.drive_accounts on delete cascade,
  flavor_id text not null,
  limit_bytes bigint check (limit_bytes > 0),
  primary key(account_id,flavor_id)
);

create table public.drive_spaces (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null,
  flavor_id text not null,
  name text not null,
  managed boolean not null default false,
  root_id text not null unique,
  audience text not null default 'private' check (audience in ('private','team','selected')),
  recipients uuid[] not null default '{}',
  permission text not null default 'view' check (permission in ('view','download','edit','admin')),
  foreign key(account_id,flavor_id) references public.drive_allocations on delete cascade
);
create unique index drive_managed on public.drive_spaces(flavor_id) where managed;
create index drive_by_flavor on public.drive_spaces(flavor_id);

create table public.drive_entries (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.drive_spaces on delete cascade,
  parent_id uuid,
  google_id text unique,
  name text not null,
  mime text not null,
  bytes bigint not null check (bytes >= 0),
  actor uuid references public.profiles on delete set null,
  upload_secret text,
  updated_at timestamptz not null default now(),
  unique(space_id,id),
  foreign key(space_id,parent_id) references public.drive_entries(space_id,id)
);
create index drive_listing on public.drive_entries(space_id,parent_id);

create table public.drive_activity (
  id bigint generated always as identity primary key,
  space_id uuid not null references public.drive_spaces on delete cascade,
  actor uuid references public.profiles on delete set null,
  action text not null,
  detail text not null,
  created_at timestamptz not null default now()
);
create index drive_recent on public.drive_activity(space_id,created_at desc);

alter table public.drive_accounts enable row level security;
alter table public.drive_allocations enable row level security;
alter table public.drive_spaces enable row level security;
alter table public.drive_entries enable row level security;
alter table public.drive_activity enable row level security;
revoke all on public.drive_accounts, public.drive_allocations, public.drive_spaces,
  public.drive_entries, public.drive_activity from public, anon, authenticated;
grant select,insert,update,delete on public.drive_accounts, public.drive_allocations,
  public.drive_spaces, public.drive_entries, public.drive_activity to service_role;

-- Reservar antes de enviar datos. Los intentos incompletos caducan en una hora.
create function public.drive_usage(a uuid, f text)
returns bigint language sql volatile set search_path = '' as $$
  select coalesce(sum(e.bytes),0)::bigint
  from public.drive_entries e join public.drive_spaces s on s.id=e.space_id
  where s.account_id=a and s.flavor_id=f
    and (e.google_id is not null or e.updated_at > now()-interval '1 hour')
$$;
revoke all on function public.drive_usage(uuid,text) from public,anon,authenticated;
grant execute on function public.drive_usage(uuid,text) to service_role;

create function public.drive_check_budget() returns trigger language plpgsql set search_path = '' as $$
declare allocation public.drive_allocations;
begin
  select a.* into strict allocation from public.drive_allocations a
  join public.drive_spaces s using(account_id,flavor_id)
  where s.id=new.space_id for update of a;
  if allocation.limit_bytes is not null and
     public.drive_usage(allocation.account_id, allocation.flavor_id) + new.bytes > allocation.limit_bytes then
    raise exception 'drive_budget_exceeded';
  end if;
  return new;
end $$;
revoke all on function public.drive_check_budget() from public,anon,authenticated;
create trigger drive_budget before insert on public.drive_entries
  for each row execute function public.drive_check_budget();

commit;
