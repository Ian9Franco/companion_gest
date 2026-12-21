-- General chat was readable by any authenticated user whose profile
-- pointed at a flavor, even without a user_flavors membership. Clients stayed
-- hidden behind client_access.eligible, so a cached session on the login screen
-- could open an agency and read #general.

create or replace function public.current_user_flavor()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(p.active_flavor_id, p.flavor_id)
  from public.profiles p
  join public.user_flavors uf
    on uf.user_id = p.id
   and uf.flavor_id = coalesce(p.active_flavor_id, p.flavor_id)
  where p.id = (select auth.uid())
    and p.approval_status = 'approved'
  limit 1;
$$;

revoke all on function public.current_user_flavor() from public, anon;
grant execute on function public.current_user_flavor() to authenticated;

create or replace function public.user_in_flavor(p_user_id uuid, p_flavor_id text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select client_access.eligible(p_user_id, p_flavor_id);
$$;

revoke all on function public.user_in_flavor(uuid, text) from public, anon;
grant execute on function public.user_in_flavor(uuid, text) to authenticated;

create or replace function public.can_read_team_channel(p_channel text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    (select auth.uid()) is not null
    and client_access.eligible((select auth.uid()), public.current_user_flavor())
    and (
      p_channel = 'general'
      or exists (
        select 1
        from public.chat_channels channel
        where channel.id::text = p_channel
          and channel.flavor_id = public.current_user_flavor()
          and channel.deleted_at is null
          and (
            (
              channel.kind = 'dm'
              and (
                channel.participant_low = (select auth.uid())
                or channel.participant_high = (select auth.uid())
              )
            )
            or (
              channel.kind = 'client'
              and (channel.member_ids is null or (select auth.uid()) = any(channel.member_ids))
              and (
                channel.client_id is null
                or public.client_visible(channel.client_id)
              )
            )
          )
      )
      or (
        not exists (
          select 1
          from public.chat_channels channel
          where channel.id::text = p_channel
            and channel.flavor_id = public.current_user_flavor()
        )
        and public.client_visible(
          case when p_channel ~* '^[0-9a-f-]{36}$' then p_channel::uuid else null end
        )
      )
    );
$$;

revoke all on function public.can_read_team_channel(text) from public, anon;
grant execute on function public.can_read_team_channel(text) to authenticated;
