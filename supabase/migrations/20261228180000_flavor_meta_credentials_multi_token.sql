begin;

-- Allow multiple Meta Ads tokens per flavor (e.g. multiple System User tokens
-- across Business Portfolios, or any token chosen by the flavor admin).
-- Existing rows are preserved with generated UUID ids and null labels.
alter table public.flavor_meta_credentials
  add column if not exists id uuid not null default gen_random_uuid(),
  add column if not exists label text;

do $$
declare
  pk_name text;
  pk_cols text[];
begin
  select c.conname, array_agg(a.attname order by k.ord)
    into pk_name, pk_cols
  from pg_constraint c
  join pg_class t on t.oid = c.conrelid
  join pg_namespace n on n.oid = t.relnamespace
  cross join lateral unnest(c.conkey) with ordinality as k(attnum, ord)
  join pg_attribute a on a.attrelid = t.oid and a.attnum = k.attnum
  where n.nspname = 'public'
    and t.relname = 'flavor_meta_credentials'
    and c.contype = 'p'
  group by c.conname;

  if pk_name is not null and pk_cols = array['flavor_id'] then
    execute format('alter table public.flavor_meta_credentials drop constraint %I', pk_name);
    alter table public.flavor_meta_credentials add primary key (id);
  end if;
end
$$;

create unique index if not exists flavor_meta_credentials_flavor_fingerprint_uidx
  on public.flavor_meta_credentials (flavor_id, token_fingerprint);

create index if not exists flavor_meta_credentials_flavor_created_idx
  on public.flavor_meta_credentials (flavor_id, created_at asc);

commit;
