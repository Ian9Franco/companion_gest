begin;

alter table public.meta_sync_status
  add column if not exists last_batch_synced_at timestamptz;

create or replace function public.try_acquire_meta_sync_lock(
  p_flavor_id text,
  p_user_id uuid,
  p_user_name text,
  p_mode text,
  p_total_count int
)
returns public.meta_sync_status
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := now();
  v_row public.meta_sync_status;
begin
  insert into public.meta_sync_status (flavor_id, status, updated_at)
  values (p_flavor_id, 'idle', v_now)
  on conflict (flavor_id) do nothing;

  update public.meta_sync_status m
  set
    status = 'running',
    mode = p_mode,
    started_by_user_id = p_user_id,
    started_by_name = p_user_name,
    started_at = v_now,
    completed_count = 0,
    total_count = greatest(0, coalesce(p_total_count, 0)),
    current_client_name = null,
    updated_at = v_now
  where m.flavor_id = p_flavor_id
    and (
      m.status = 'idle'
      or m.updated_at < v_now - interval '5 minutes'
    )
  returning * into v_row;

  if not found then
    raise exception using
      errcode = 'P0001',
      message = 'meta_sync_lock_busy',
      detail = p_flavor_id;
  end if;

  return v_row;
end;
$$;

create or replace function public.try_acquire_meta_sync_cron_lock(
  p_flavor_id text
)
returns public.meta_sync_status
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := now();
  v_row public.meta_sync_status;
begin
  insert into public.meta_sync_status (flavor_id, status, updated_at)
  values (p_flavor_id, 'idle', v_now)
  on conflict (flavor_id) do nothing;

  update public.meta_sync_status m
  set
    status = 'running',
    mode = 'cron',
    started_by_user_id = null,
    started_by_name = null,
    started_at = v_now,
    completed_count = 0,
    total_count = 0,
    current_client_name = null,
    updated_at = v_now
  where m.flavor_id = p_flavor_id
    and (
      m.status = 'idle'
      or m.updated_at < v_now - interval '5 minutes'
    )
  returning * into v_row;

  if not found then
    raise exception using
      errcode = 'P0001',
      message = 'meta_sync_lock_busy',
      detail = p_flavor_id;
  end if;

  return v_row;
end;
$$;

revoke all on function public.try_acquire_meta_sync_lock(text, uuid, text, text, int) from public, anon, authenticated;
revoke all on function public.try_acquire_meta_sync_cron_lock(text) from public, anon, authenticated;
grant execute on function public.try_acquire_meta_sync_lock(text, uuid, text, text, int) to service_role;
grant execute on function public.try_acquire_meta_sync_cron_lock(text) to service_role;

commit;