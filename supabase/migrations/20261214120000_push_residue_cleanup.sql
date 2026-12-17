-- Drop push bookkeeping and HTTP responses once they are no longer useful.
-- Each trigger already posts one request for the whole recipient list, and
-- push_dispatches only stores the dedupe key.

create extension if not exists pg_cron;

create index if not exists push_dispatches_created_at_idx
  on public.push_dispatches (created_at);

create index if not exists notifications_read_at_idx
  on public.notifications (read_at)
  where read_at is not null;

create or replace function public.cleanup_push_residue()
returns void
language plpgsql
security definer
set search_path = public, net
as $$
begin
  delete from public.push_dispatches
  where created_at < now() - interval '7 days';

  delete from public.notifications
  where read_at is not null
    and read_at < now() - interval '60 days';

  delete from net._http_response
  where created < now() - interval '1 day';
end;
$$;

revoke all on function public.cleanup_push_residue() from public, anon, authenticated;

do $$
declare
  existing bigint;
begin
  select jobid into existing from cron.job where jobname = 'cleanup-push-residue';
  if existing is not null then
    perform cron.unschedule(existing);
  end if;
  perform cron.schedule(
    'cleanup-push-residue',
    '15 4 * * *',
    'select public.cleanup_push_residue()'
  );
end;
$$;

select public.cleanup_push_residue();
