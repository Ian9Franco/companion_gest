-- RLS: allow prioritizing clients the user is assigned to (not only member_ids / flavor admin).

create or replace function public.user_has_client_assignment(p_client_id uuid, p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.client_assignments a
    where a.client_id = p_client_id
      and a.user_id = p_user_id
  );
$$;

revoke all on function public.user_has_client_assignment(uuid, uuid) from public;
grant execute on function public.user_has_client_assignment(uuid, uuid) to authenticated, service_role;

drop policy if exists "Own client priorities insert" on public.user_client_priorities;

create policy "Own client priorities insert"
  on public.user_client_priorities
  for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1
      from public.user_flavors uf
      join public.profiles p on p.id = uf.user_id
      where uf.user_id = (select auth.uid())
        and uf.flavor_id = user_client_priorities.flavor_id
        and p.approval_status = 'approved'
    )
    and exists (
      select 1
      from public.clients c
      where c.id = client_id
        and c.flavor_id = user_client_priorities.flavor_id
        and c.deleted_at is null
        and (
          (select auth.uid())::text = any (c.member_ids)
          or public.user_has_client_assignment(c.id, (select auth.uid()))
          or exists (
            select 1
            from public.user_flavors uf
            where uf.user_id = (select auth.uid())
              and uf.flavor_id = c.flavor_id
              and uf.role = 'admin'
          )
        )
    )
  );