-- 1) Historical monthly snapshots per client (frozen KPIs, services & deliverables).
CREATE TABLE IF NOT EXISTS public.client_monthly_archives (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  flavor_id text NOT NULL REFERENCES public.flavors (id) ON DELETE CASCADE,
  client_id uuid NOT NULL REFERENCES public.clients (id) ON DELETE CASCADE,
  period_year int NOT NULL CHECK (period_year >= 2020 AND period_year <= 2100),
  period_month int NOT NULL CHECK (period_month >= 0 AND period_month <= 11),
  pub_count int NOT NULL DEFAULT 0,
  dis_count int NOT NULL DEFAULT 0,
  vid_count int NOT NULL DEFAULT 0,
  web_count int NOT NULL DEFAULT 0,
  mailing_count int NOT NULL DEFAULT 0,
  total_tasks int NOT NULL DEFAULT 0,
  completed_tasks int NOT NULL DEFAULT 0,
  services_snapshot jsonb NOT NULL DEFAULT '[]'::jsonb,
  deliverables_snapshot jsonb NOT NULL DEFAULT '[]'::jsonb,
  archived_by uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  archived_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT client_monthly_archives_unique UNIQUE (flavor_id, client_id, period_year, period_month)
);

CREATE INDEX IF NOT EXISTS client_monthly_archives_client_idx
  ON public.client_monthly_archives (flavor_id, client_id, period_year DESC, period_month DESC);

ALTER TABLE public.client_monthly_archives ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.client_monthly_archives TO authenticated;

DROP POLICY IF EXISTS "Read client monthly archives" ON public.client_monthly_archives;
CREATE POLICY "Read client monthly archives"
  ON public.client_monthly_archives
  FOR SELECT
  TO authenticated
  USING (
    flavor_id = (SELECT public.current_user_flavor())
    AND public.client_visible(client_id)
  );

DROP POLICY IF EXISTS "Manage client monthly archives" ON public.client_monthly_archives;
CREATE POLICY "Manage client monthly archives"
  ON public.client_monthly_archives
  FOR ALL
  TO authenticated
  USING (
    flavor_id = (SELECT public.current_user_flavor())
    AND public.client_visible(client_id)
  )
  WITH CHECK (
    flavor_id = (SELECT public.current_user_flavor())
    AND public.client_visible(client_id)
  );

CREATE OR REPLACE FUNCTION public.archive_client_month(
  p_client_id uuid,
  p_year int,
  p_month int,
  p_finalize_completed boolean DEFAULT false,
  p_flavor_id text DEFAULT NULL
)
RETURNS public.client_monthly_archives
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  me uuid := (SELECT auth.uid());
  target_flavor text;
  client_row public.clients;
  v_pub int := 0;
  v_dis int := 0;
  v_vid int := 0;
  v_web int := 0;
  v_mailing int := 0;
  v_total int := 0;
  v_completed int := 0;
  v_services jsonb := '[]'::jsonb;
  v_deliverables jsonb := '[]'::jsonb;
  saved public.client_monthly_archives;
BEGIN
  IF me IS NULL THEN
    RAISE EXCEPTION 'Tenés que iniciar sesión';
  END IF;

  target_flavor := COALESCE(NULLIF(btrim(p_flavor_id), ''), public.current_user_flavor());
  IF target_flavor IS NULL OR NOT public.user_in_flavor(me, target_flavor) THEN
    RAISE EXCEPTION 'No tenés acceso a esta agencia';
  END IF;

  SELECT * INTO client_row
  FROM public.clients c
  WHERE c.id = p_client_id
    AND c.flavor_id = target_flavor
    AND c.deleted_at IS NULL;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Ese cliente no pertenece a esta agencia';
  END IF;

  SELECT COALESCE(
    jsonb_agg(elem) FILTER (WHERE COALESCE((elem->>'active')::boolean, true)),
    '[]'::jsonb
  )
  INTO v_services
  FROM jsonb_array_elements(COALESCE(client_row.dossier->'services', '[]'::jsonb)) AS elem;

  SELECT
    COALESCE(SUM(COALESCE(t.pub_count, CASE WHEN cardinality(t.platforms) > 0 THEN 1 ELSE 0 END)), 0),
    COALESCE(SUM(COALESCE(t.dis_count, CASE WHEN t.content_type IN ('Flyer', 'Diseño', 'Carrusel') THEN 1 ELSE 0 END)), 0),
    COALESCE(SUM(COALESCE(t.vid_count, CASE WHEN t.content_type = 'Video' THEN 1 ELSE 0 END)), 0),
    COALESCE(COUNT(*) FILTER (WHERE t.content_type = 'Web'), 0),
    COALESCE(COUNT(*) FILTER (WHERE t.content_type = 'Mailing'), 0),
    COALESCE(COUNT(*), 0),
    COALESCE(COUNT(*) FILTER (WHERE t.status IN ('completada', 'finalizada')), 0),
    COALESCE(
      jsonb_agg(
        jsonb_build_object(
          'id', t.id,
          'title', t.title,
          'contentType', t.content_type,
          'status', t.status,
          'planDay', t.plan_day,
          'platforms', COALESCE(t.platforms, ARRAY[]::text[])
        )
        ORDER BY t.plan_day ASC, t.created_at ASC
      ),
      '[]'::jsonb
    )
  INTO v_pub, v_dis, v_vid, v_web, v_mailing, v_total, v_completed, v_deliverables
  FROM public.tasks t
  WHERE t.flavor_id = target_flavor
    AND t.client_id = p_client_id
    AND t.deleted_at IS NULL
    AND t.plan_year = p_year
    AND t.plan_month = p_month
    AND t.status <> 'descartada'
    AND t.item_type <> 'task'
    AND NOT ('nota_interna' = ANY(COALESCE(t.tags, ARRAY[]::text[])));

  INSERT INTO public.client_monthly_archives (
    flavor_id, client_id, period_year, period_month,
    pub_count, dis_count, vid_count, web_count, mailing_count,
    total_tasks, completed_tasks, services_snapshot, deliverables_snapshot,
    archived_by, archived_at
  )
  VALUES (
    target_flavor, p_client_id, p_year, p_month,
    v_pub, v_dis, v_vid, v_web, v_mailing,
    v_total, v_completed, v_services, v_deliverables,
    me, now()
  )
  ON CONFLICT (flavor_id, client_id, period_year, period_month)
  DO UPDATE SET
    pub_count = EXCLUDED.pub_count,
    dis_count = EXCLUDED.dis_count,
    vid_count = EXCLUDED.vid_count,
    web_count = EXCLUDED.web_count,
    mailing_count = EXCLUDED.mailing_count,
    total_tasks = EXCLUDED.total_tasks,
    completed_tasks = EXCLUDED.completed_tasks,
    services_snapshot = EXCLUDED.services_snapshot,
    deliverables_snapshot = EXCLUDED.deliverables_snapshot,
    archived_by = EXCLUDED.archived_by,
    archived_at = now()
  RETURNING * INTO saved;

  IF p_finalize_completed THEN
    UPDATE public.tasks
    SET status = 'finalizada',
        updated_by = me,
        updated_at = now()
    WHERE flavor_id = target_flavor
      AND client_id = p_client_id
      AND deleted_at IS NULL
      AND plan_year = p_year
      AND plan_month = p_month
      AND status = 'completada';
  END IF;

  RETURN saved;
END;
$$;

REVOKE ALL ON FUNCTION public.archive_client_month(uuid, int, int, boolean, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.archive_client_month(uuid, int, int, boolean, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.purge_old_discarded_tasks()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  removed_count integer := 0;
BEGIN
  DELETE FROM public.tasks
  WHERE status = 'descartada'
    AND COALESCE(updated_at, created_at) < now() - interval '60 days';
  GET DIAGNOSTICS removed_count = ROW_COUNT;
  RETURN removed_count;
END;
$$;

REVOKE ALL ON FUNCTION public.purge_old_discarded_tasks() FROM PUBLIC, anon, authenticated;

DO $$
DECLARE
  existing_job bigint;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    SELECT jobid INTO existing_job FROM cron.job WHERE jobname = 'purge_old_discarded_tasks';
    IF existing_job IS NOT NULL THEN
      PERFORM cron.unschedule(existing_job);
    END IF;
    PERFORM cron.schedule(
      'purge_old_discarded_tasks',
      '0 4 * * 0',
      'SELECT public.purge_old_discarded_tasks();'
    );
  END IF;
END $$;
