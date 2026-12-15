-- Datos de demo para Fanger: reactivar Mata, más mensajes de chat y planificaciones para Ian.
-- Ejecutar UNA VEZ en el SQL Editor de Supabase (ealoanvogcbyrgdoimje) con rol que pueda escribir.
-- No forma parte del deploy automático; revisar ids si el script no encuentra filas.

begin;

do $$
declare
  v_flavor text := 'fanger';
  v_mata uuid;
  v_mata_channel text;
  v_ian uuid;
  v_gustavo uuid;
  v_year int := extract(year from current_date)::int;
  v_month int := extract(month from current_date)::int - 1;
  v_day int := extract(day from current_date)::int;
begin
  select id into v_mata
  from public.clients
  where flavor_id = v_flavor and lower(name) = 'mata' and deleted_at is null
  limit 1;

  select id into v_ian from public.profiles where lower(email) = 'ian9franco@gmail.com' limit 1;
  select id into v_gustavo from public.profiles p
  join public.user_flavors uf on uf.user_id = p.id
  where uf.flavor_id = v_flavor and coalesce(p.display_name, '') ilike '%gustavo%'
  limit 1;

  if v_mata is null then
    raise notice 'No se encontró el cliente Mata en fanger; saltando reactivación.';
  else
    update public.clients set archived_at = null where id = v_mata;
    select id::text into v_mata_channel from public.chat_channels
    where flavor_id = v_flavor and kind = 'client' and (client_id = v_mata or id = v_mata)
    order by created_at desc limit 1;
    if v_mata_channel is not null then
      update public.chat_channels
      set deleted_at = null, archived_at = null, archived_with_client = false
      where id = v_mata_channel::uuid;
    else
      insert into public.chat_channels (id, flavor_id, kind, name, client_id, created_by)
      values (v_mata, v_flavor, 'client', 'Mata', v_mata, coalesce(v_gustavo, v_ian))
      on conflict do nothing;
      v_mata_channel := v_mata::text;
    end if;
    if v_gustavo is not null then
      insert into public.team_messages (flavor_id, channel_id, author_id, content)
      values
        (v_flavor, v_mata_channel, v_gustavo, 'Reactivamos el canal de Mata. ¿Arrancamos con las historias de la semana?'),
        (v_flavor, v_mata_channel, v_ian, 'Dale, subo el calendario en el planificador y te etiqueto.');
    end if;
  end if;

  if v_ian is null then
    raise notice 'No se encontró Ian (ian9franco@gmail.com); saltando planificaciones demo.';
  else
    insert into public.team_messages (flavor_id, channel_id, author_id, content)
    values
      (v_flavor, 'general', v_ian, 'Dejo un recordatorio: hay piezas nuevas en el planificador para revisar.'),
      (v_flavor, 'general', v_gustavo, 'Perfecto, entro al badge de abajo y las miro.');

    if not exists (
      select 1 from public.tasks t where t.flavor_id = v_flavor and t.title = 'Mata · Stories promo (demo)'
    ) then
      insert into public.tasks (
        flavor_id, client_id, item_type, title, description, status, priority,
        service_type, content_type, platforms, platform_statuses,
        plan_year, plan_month, plan_day, assignee_ids, assigned_to, created_by,
        pub_count, dis_count, vid_count
      ) values (
        v_flavor, v_mata, 'publication', 'Mata · Stories promo (demo)',
        'Demo asignada a Ian para probar badge y chat', 'planificada', 'alta',
        'Redes', 'Carrusel', array['IG']::text[], '{"IG":"pendiente"}'::jsonb,
        v_year, v_month, greatest(1, least(28, v_day)), array[v_ian]::uuid[], v_ian,
        coalesce(v_gustavo, v_ian), 1, 0, 0
      );
    end if;
    if not exists (
      select 1 from public.tasks t where t.flavor_id = v_flavor and t.title = 'Mata · Flyer menú (demo)'
    ) then
      insert into public.tasks (
        flavor_id, client_id, item_type, title, description, status, priority,
        service_type, content_type, platforms, platform_statuses,
        plan_year, plan_month, plan_day, assignee_ids, assigned_to, created_by,
        pub_count, dis_count, vid_count
      ) values (
        v_flavor, v_mata, 'publication', 'Mata · Flyer menú (demo)',
        'Demo asignada a Ian', 'a_planificar', 'media',
        'Redes', 'Diseño', array['IG']::text[], '{"IG":"pendiente"}'::jsonb,
        v_year, v_month, greatest(1, least(28, v_day + 2)), array[v_ian]::uuid[], v_ian,
        coalesce(v_gustavo, v_ian), 0, 1, 0
      );
    end if;
    if not exists (
      select 1 from public.tasks t where t.flavor_id = v_flavor and t.title = 'Planificación interna · Revisión copy (demo)'
    ) then
      insert into public.tasks (
        flavor_id, client_id, item_type, title, description, status, priority,
        service_type, content_type, platforms, platform_statuses,
        plan_year, plan_month, plan_day, assignee_ids, assigned_to, created_by,
        pub_count, dis_count, vid_count
      ) values (
        v_flavor, null, 'publication', 'Planificación interna · Revisión copy (demo)',
        'Demo asignada a Ian', 'planificada', 'alta',
        'Redes', 'Copy', array['IG']::text[], '{}'::jsonb,
        v_year, v_month, greatest(1, least(28, v_day + 4)), array[v_ian]::uuid[], v_ian,
        coalesce(v_gustavo, v_ian), 1, 0, 0
      );
    end if;
  end if;
end $$;

commit;