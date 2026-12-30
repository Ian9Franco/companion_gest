begin;

-- Endurecimiento de admin_list_pending_signups():
-- Los registros con flavor_id asignado solo los ve un admin de ese flavor (is_flavor_admin).
-- Los registros sin flavor (flavor_id IS NULL) solo los ve un usuario aprobado que
-- sea admin de al menos un flavor en public.user_flavors (sin fallback a profiles.app_role).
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
    and (
      public.is_flavor_admin(p.flavor_id)
      or (
        p.flavor_id is null
        and exists (
          select 1
          from public.profiles a
          join public.user_flavors uf
            on uf.user_id = a.id
           and uf.role = 'admin'
          where a.id = (select auth.uid())
            and a.approval_status = 'approved'::public.profile_approval_status
        )
      )
    )
  order by p.created_at desc;
$$;

revoke all on function public.admin_list_pending_signups() from public, anon;
grant execute on function public.admin_list_pending_signups() to authenticated;

commit;
