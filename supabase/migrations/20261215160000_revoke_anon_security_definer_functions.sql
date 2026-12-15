begin;

revoke all on function public.switch_active_flavor(text) from public, anon;
grant execute on function public.switch_active_flavor(text) to authenticated;

revoke all on function public.enroll_profile_flavor_membership() from public, anon, authenticated;
revoke all on function public.enroll_profile_flavor_membership_on_approval() from public, anon, authenticated;
revoke all on function public.guard_active_flavor_change() from public, anon, authenticated;

commit;
