-- Multi-agency strict tenant isolation (`palo-alto` vs `fanger` vs future flavors)
-- Allows authorized multi-agency users (e.g. agency creator/tester) to switch active
-- agency via `switch_active_flavor()` while keeping regular users strictly locked
-- to their agency and preventing any cross-agency data leakage.

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS active_flavor_id text REFERENCES public.flavors(id);

UPDATE public.profiles
SET active_flavor_id = flavor_id
WHERE active_flavor_id IS NULL;

CREATE TABLE IF NOT EXISTS public.user_flavors (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  flavor_id text NOT NULL REFERENCES public.flavors(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'member',
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, flavor_id)
);

CREATE INDEX IF NOT EXISTS user_flavors_flavor_idx
  ON public.user_flavors (flavor_id);

ALTER TABLE public.user_flavors ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.user_flavors TO authenticated;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'user_flavors' AND policyname = 'Read own or same flavor memberships'
  ) THEN
    CREATE POLICY "Read own or same flavor memberships"
      ON public.user_flavors
      FOR SELECT
      USING (
        user_id = (SELECT auth.uid())
        OR flavor_id = (SELECT public.current_user_flavor())
      );
  END IF;
END $$;

-- Backfill existing profiles into user_flavors
INSERT INTO public.user_flavors (user_id, flavor_id, role)
SELECT id, flavor_id, COALESCE(app_role, 'member')
FROM public.profiles
ON CONFLICT (user_id, flavor_id) DO NOTHING;

-- Grant multi-agency admin access for the workspace owner (Ian) across Palo Alto and Fanger test agency
INSERT INTO public.user_flavors (user_id, flavor_id, role)
SELECT id, f.fid, 'admin'
FROM public.profiles p
CROSS JOIN (VALUES ('palo-alto'), ('fanger')) AS f(fid)
WHERE p.id = '52e55bcb-9fa8-4585-9ad5-715054838428'
ON CONFLICT (user_id, flavor_id) DO UPDATE SET role = EXCLUDED.role;

-- Auto-enroll newly registered profiles into their chosen flavor
CREATE OR REPLACE FUNCTION public.enroll_profile_flavor()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF new.active_flavor_id IS NULL THEN
    new.active_flavor_id := new.flavor_id;
  END IF;
  RETURN new;
END;
$$;

CREATE OR REPLACE FUNCTION public.enroll_profile_flavor_membership()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  INSERT INTO public.user_flavors (user_id, flavor_id, role)
  VALUES (new.id, new.flavor_id, COALESCE(new.app_role, 'member'))
  ON CONFLICT (user_id, flavor_id) DO NOTHING;
  RETURN new;
END;
$$;

-- Guard direct updates to active_flavor_id so users can only switch to flavors they belong to
CREATE OR REPLACE FUNCTION public.guard_active_flavor_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF tg_op = 'UPDATE' AND new.active_flavor_id IS DISTINCT FROM old.active_flavor_id THEN
    IF new.active_flavor_id IS NULL THEN
      new.active_flavor_id := old.flavor_id;
    ELSIF NOT EXISTS (
      SELECT 1 FROM public.user_flavors
      WHERE user_id = new.id AND flavor_id = new.active_flavor_id
    ) THEN
      RAISE EXCEPTION 'No tenés acceso a la agencia %', new.active_flavor_id
        USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN new;
END;
$$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'profiles_set_default_active_flavor') THEN
    CREATE TRIGGER profiles_set_default_active_flavor
      BEFORE INSERT ON public.profiles
      FOR EACH ROW EXECUTE FUNCTION public.enroll_profile_flavor();
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'profiles_enroll_user_flavor') THEN
    CREATE TRIGGER profiles_enroll_user_flavor
      AFTER INSERT ON public.profiles
      FOR EACH ROW EXECUTE FUNCTION public.enroll_profile_flavor_membership();
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'profiles_guard_active_flavor') THEN
    CREATE TRIGGER profiles_guard_active_flavor
      BEFORE UPDATE ON public.profiles
      FOR EACH ROW EXECUTE FUNCTION public.guard_active_flavor_change();
  END IF;
END $$;

-- Use active_flavor_id (falling back to home flavor_id) across all RLS policies
CREATE OR REPLACE FUNCTION public.current_user_flavor()
RETURNS text
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT COALESCE(p.active_flavor_id, p.flavor_id)
  FROM public.profiles p
  WHERE p.id = auth.uid()
  LIMIT 1;
$$;

-- RPC to cleanly switch between agencies the authenticated user belongs to
CREATE OR REPLACE FUNCTION public.switch_active_flavor(target_flavor text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  uid uuid := auth.uid();
BEGIN
  IF uid IS NULL THEN
    RAISE EXCEPTION 'Debes iniciar sesión para seleccionar una agencia.';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.user_flavors
    WHERE user_id = uid AND flavor_id = target_flavor
  ) THEN
    RAISE EXCEPTION 'Tu cuenta no tiene acceso a esta agencia (%).', target_flavor
      USING ERRCODE = '42501';
  END IF;
  UPDATE public.profiles
  SET active_flavor_id = target_flavor
  WHERE id = uid;
  RETURN target_flavor;
END;
$$;

GRANT EXECUTE ON FUNCTION public.switch_active_flavor(text) TO authenticated;

-- Update policies that previously compared p.flavor_id directly instead of current_user_flavor()
ALTER POLICY "Same flavor read profiles" ON public.profiles
  USING (
    id = (SELECT auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.user_flavors uf
      WHERE uf.user_id = profiles.id
        AND uf.flavor_id = (SELECT public.current_user_flavor())
    )
  );

ALTER POLICY "Insert team notifications" ON public.notifications
  WITH CHECK (
    actor_id = (SELECT auth.uid())
    AND flavor_id = (SELECT public.current_user_flavor())
    AND EXISTS (
      SELECT 1 FROM public.user_flavors uf
      WHERE uf.user_id = notifications.recipient_id
        AND uf.flavor_id = (SELECT public.current_user_flavor())
    )
  );

ALTER POLICY "Own or admin access commission_extras" ON public.commission_extras
  USING (
    flavor_id = (SELECT public.current_user_flavor())
    AND (
      user_id = (SELECT auth.uid())
      OR EXISTS (
        SELECT 1 FROM public.user_flavors uf
        WHERE uf.user_id = (SELECT auth.uid())
          AND uf.flavor_id = commission_extras.flavor_id
          AND uf.role = 'admin'
      )
    )
  )
  WITH CHECK (
    flavor_id = (SELECT public.current_user_flavor())
    AND (
      user_id = (SELECT auth.uid())
      OR EXISTS (
        SELECT 1 FROM public.user_flavors uf
        WHERE uf.user_id = (SELECT auth.uid())
          AND uf.flavor_id = commission_extras.flavor_id
          AND uf.role = 'admin'
      )
    )
  );

ALTER POLICY "Same flavor client_ads_tracking" ON public.client_ads_tracking
  USING (EXISTS (SELECT 1 FROM public.clients c WHERE c.id = client_ads_tracking.client_id AND c.flavor_id = (SELECT public.current_user_flavor())));

ALTER POLICY "Same flavor client_budget_changelog" ON public.client_budget_changelog
  USING (EXISTS (SELECT 1 FROM public.clients c WHERE c.id = client_budget_changelog.client_id AND c.flavor_id = (SELECT public.current_user_flavor())));

ALTER POLICY "Same flavor client_campaigns" ON public.client_campaigns
  USING (EXISTS (SELECT 1 FROM public.clients c WHERE c.id = client_campaigns.client_id AND c.flavor_id = (SELECT public.current_user_flavor())));

ALTER POLICY "Same flavor client_contacts" ON public.client_contacts
  USING (EXISTS (SELECT 1 FROM public.clients c WHERE c.id = client_contacts.client_id AND c.flavor_id = (SELECT public.current_user_flavor())));

ALTER POLICY "Same flavor client_custom_tabs" ON public.client_custom_tabs
  USING (EXISTS (SELECT 1 FROM public.clients c WHERE c.id = client_custom_tabs.client_id AND c.flavor_id = (SELECT public.current_user_flavor())));

ALTER POLICY "Same flavor client_locations" ON public.client_locations
  USING (EXISTS (SELECT 1 FROM public.clients c WHERE c.id = client_locations.client_id AND c.flavor_id = (SELECT public.current_user_flavor())));

ALTER POLICY "Same flavor client_web_changelog" ON public.client_web_changelog
  USING (EXISTS (SELECT 1 FROM public.clients c WHERE c.id = client_web_changelog.client_id AND c.flavor_id = (SELECT public.current_user_flavor())));

ALTER POLICY "Same flavor task_assignees" ON public.task_assignees
  USING (EXISTS (SELECT 1 FROM public.tasks t WHERE t.id = task_assignees.task_id AND t.flavor_id = (SELECT public.current_user_flavor())));

ALTER POLICY "Same flavor task_subtasks" ON public.task_subtasks
  USING (EXISTS (SELECT 1 FROM public.tasks t WHERE t.id = task_subtasks.task_id AND t.flavor_id = (SELECT public.current_user_flavor())));
