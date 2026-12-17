-- Strict flavor isolation for all chat channels (client + DM) and per-chat participant selection.
-- member_ids IS NULL => "Todos" (all members of the agency/flavor).
-- member_ids IS NOT NULL => restricted to those specific member UUIDs.

ALTER TABLE public.chat_channels
  ADD COLUMN IF NOT EXISTS member_ids uuid[] DEFAULT NULL;

CREATE OR REPLACE FUNCTION public.user_in_flavor(p_user_id uuid, p_flavor_id text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p_user_id IS NOT NULL
    AND p_flavor_id IS NOT NULL
    AND (
      EXISTS (
        SELECT 1 FROM public.user_flavors uf
        WHERE uf.user_id = p_user_id AND uf.flavor_id = p_flavor_id
      )
      OR EXISTS (
        SELECT 1 FROM public.profiles p
        WHERE p.id = p_user_id AND p.flavor_id = p_flavor_id
      )
    );
$$;

REVOKE ALL ON FUNCTION public.user_in_flavor(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.user_in_flavor(uuid, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.can_read_team_channel(p_channel text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    (SELECT auth.uid()) IS NOT NULL
    AND (
      (
        p_channel = 'general'
        AND public.current_user_flavor() IS NOT NULL
      )
      OR EXISTS (
        SELECT 1
        FROM public.chat_channels channel
        WHERE channel.id::text = p_channel
          AND channel.flavor_id = public.current_user_flavor()
          AND channel.deleted_at IS NULL
          AND (
            (
              channel.kind = 'dm'
              AND (
                channel.participant_low = (SELECT auth.uid())
                OR channel.participant_high = (SELECT auth.uid())
              )
            )
            OR (
              channel.kind = 'client'
              AND (channel.member_ids IS NULL OR (SELECT auth.uid()) = ANY(channel.member_ids))
              AND (
                channel.client_id IS NULL
                OR public.client_visible(channel.client_id)
              )
            )
          )
      )
      OR (
        NOT EXISTS (
          SELECT 1
          FROM public.chat_channels channel
          WHERE channel.id::text = p_channel
            AND channel.flavor_id = public.current_user_flavor()
        )
        AND public.client_visible(
          CASE WHEN p_channel ~* '^[0-9a-f-]{36}$' THEN p_channel::uuid ELSE NULL END
        )
      )
    );
$$;

REVOKE ALL ON FUNCTION public.can_read_team_channel(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_read_team_channel(text) TO authenticated;

DROP POLICY IF EXISTS "Read chat channels" ON public.chat_channels;
CREATE POLICY "Read chat channels"
  ON public.chat_channels
  FOR SELECT
  TO authenticated
  USING (
    flavor_id = (SELECT public.current_user_flavor())
    AND (
      (
        kind = 'dm'
        AND (
          participant_low = (SELECT auth.uid())
          OR participant_high = (SELECT auth.uid())
        )
      )
      OR (
        kind = 'client'
        AND (member_ids IS NULL OR (SELECT auth.uid()) = ANY(member_ids))
        AND (
          client_id IS NULL
          OR public.client_visible(client_id)
        )
      )
    )
  );

DROP FUNCTION IF EXISTS public.open_direct_message(uuid);
DROP FUNCTION IF EXISTS public.open_direct_message(uuid, text);

CREATE OR REPLACE FUNCTION public.open_direct_message(
  other_id uuid,
  p_flavor_id text DEFAULT NULL
)
RETURNS public.chat_channels
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  me uuid := (SELECT auth.uid());
  target_flavor text;
  low_id uuid;
  high_id uuid;
  existing public.chat_channels;
BEGIN
  IF me IS NULL THEN
    RAISE EXCEPTION 'Tenés que iniciar sesión';
  END IF;
  IF other_id IS NULL OR other_id = me THEN
    RAISE EXCEPTION 'Elegí a otro integrante';
  END IF;

  target_flavor := COALESCE(NULLIF(btrim(p_flavor_id), ''), public.current_user_flavor());
  IF target_flavor IS NULL OR NOT public.user_in_flavor(me, target_flavor) THEN
    RAISE EXCEPTION 'No tenés acceso a esta agencia';
  END IF;
  IF NOT public.user_in_flavor(other_id, target_flavor) THEN
    RAISE EXCEPTION 'Esa persona no pertenece a esta agencia';
  END IF;

  IF me < other_id THEN
    low_id := me;
    high_id := other_id;
  ELSE
    low_id := other_id;
    high_id := me;
  END IF;

  SELECT * INTO existing
  FROM public.chat_channels
  WHERE flavor_id = target_flavor
    AND kind = 'dm'
    AND participant_low = low_id
    AND participant_high = high_id;

  IF FOUND THEN
    RETURN existing;
  END IF;

  INSERT INTO public.chat_channels (
    flavor_id, kind, name, participant_low, participant_high, created_by
  )
  VALUES (target_flavor, 'dm', '', low_id, high_id, me)
  RETURNING * INTO existing;

  RETURN existing;
END;
$$;

REVOKE ALL ON FUNCTION public.open_direct_message(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.open_direct_message(uuid, text) TO authenticated;

DROP FUNCTION IF EXISTS public.create_client_chat(uuid, text);
DROP FUNCTION IF EXISTS public.create_client_chat(uuid, text, uuid[], text);

CREATE OR REPLACE FUNCTION public.create_client_chat(
  p_client_id uuid,
  p_name text,
  p_member_ids uuid[] DEFAULT NULL,
  p_flavor_id text DEFAULT NULL
)
RETURNS public.chat_channels
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  me uuid := (SELECT auth.uid());
  target_flavor text;
  existing public.chat_channels;
  clean_name text := NULLIF(btrim(COALESCE(p_name, '')), '');
  clean_members uuid[] := NULL;
BEGIN
  IF me IS NULL THEN
    RAISE EXCEPTION 'Tenés que iniciar sesión';
  END IF;

  target_flavor := COALESCE(NULLIF(btrim(p_flavor_id), ''), public.current_user_flavor());
  IF target_flavor IS NULL OR NOT public.user_in_flavor(me, target_flavor) THEN
    RAISE EXCEPTION 'No tenés acceso a esta agencia';
  END IF;

  IF p_member_ids IS NOT NULL AND cardinality(p_member_ids) > 0 THEN
    SELECT ARRAY(
      SELECT DISTINCT m
      FROM unnest(p_member_ids || ARRAY[me]) AS m
      WHERE public.user_in_flavor(m, target_flavor)
    ) INTO clean_members;
    IF cardinality(clean_members) = 0 THEN
      clean_members := NULL;
    END IF;
  END IF;

  IF p_client_id IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.clients c
      WHERE c.id = p_client_id
        AND c.flavor_id = target_flavor
        AND c.deleted_at IS NULL
        AND c.archived_at IS NULL
    ) THEN
      RAISE EXCEPTION 'Ese cliente no pertenece a esta agencia';
    END IF;

    SELECT * INTO existing
    FROM public.chat_channels
    WHERE flavor_id = target_flavor
      AND (id = p_client_id OR (client_id = p_client_id AND kind = 'client'))
    LIMIT 1;

    IF FOUND THEN
      UPDATE public.chat_channels
      SET deleted_at = NULL,
          archived_at = NULL,
          archived_with_client = false,
          name = COALESCE(clean_name, existing.name),
          member_ids = clean_members
      WHERE id = existing.id
      RETURNING * INTO existing;
      RETURN existing;
    END IF;

    INSERT INTO public.chat_channels (
      id, flavor_id, kind, name, client_id, member_ids, created_by
    )
    VALUES (
      p_client_id,
      target_flavor,
      'client',
      COALESCE(clean_name, (SELECT c.name FROM public.clients c WHERE c.id = p_client_id)),
      p_client_id,
      clean_members,
      me
    )
    RETURNING * INTO existing;
    RETURN existing;
  END IF;

  IF clean_name IS NULL THEN
    RAISE EXCEPTION 'Poné un nombre para el chat';
  END IF;

  INSERT INTO public.chat_channels (
    flavor_id, kind, name, member_ids, created_by
  )
  VALUES (target_flavor, 'client', clean_name, clean_members, me)
  RETURNING * INTO existing;
  RETURN existing;
END;
$$;

REVOKE ALL ON FUNCTION public.create_client_chat(uuid, text, uuid[], text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_client_chat(uuid, text, uuid[], text) TO authenticated;

CREATE OR REPLACE FUNCTION public.update_client_chat_members(
  p_channel_id uuid,
  p_member_ids uuid[],
  p_flavor_id text DEFAULT NULL
)
RETURNS public.chat_channels
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  me uuid := (SELECT auth.uid());
  target_flavor text;
  existing public.chat_channels;
  clean_members uuid[] := NULL;
  client_name text;
BEGIN
  IF me IS NULL THEN
    RAISE EXCEPTION 'Tenés que iniciar sesión';
  END IF;

  target_flavor := COALESCE(NULLIF(btrim(p_flavor_id), ''), public.current_user_flavor());
  IF target_flavor IS NULL OR NOT public.user_in_flavor(me, target_flavor) THEN
    RAISE EXCEPTION 'No tenés acceso a esta agencia';
  END IF;

  IF p_member_ids IS NOT NULL AND cardinality(p_member_ids) > 0 THEN
    SELECT ARRAY(
      SELECT DISTINCT m
      FROM unnest(p_member_ids || ARRAY[me]) AS m
      WHERE public.user_in_flavor(m, target_flavor)
    ) INTO clean_members;
    IF cardinality(clean_members) = 0 THEN
      clean_members := NULL;
    END IF;
  END IF;

  SELECT * INTO existing
  FROM public.chat_channels
  WHERE id = p_channel_id
    AND flavor_id = target_flavor
    AND kind = 'client';

  IF FOUND THEN
    UPDATE public.chat_channels
    SET member_ids = clean_members
    WHERE id = existing.id
    RETURNING * INTO existing;
    RETURN existing;
  END IF;

  SELECT c.name INTO client_name
  FROM public.clients c
  WHERE c.id = p_channel_id
    AND c.flavor_id = target_flavor
    AND c.deleted_at IS NULL;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Ese chat no pertenece a esta agencia';
  END IF;

  INSERT INTO public.chat_channels (
    id, flavor_id, kind, name, client_id, member_ids, created_by
  )
  VALUES (
    p_channel_id, target_flavor, 'client', client_name, p_channel_id, clean_members, me
  )
  RETURNING * INTO existing;
  RETURN existing;
END;
$$;

REVOKE ALL ON FUNCTION public.update_client_chat_members(uuid, uuid[], text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_client_chat_members(uuid, uuid[], text) TO authenticated;

CREATE OR REPLACE FUNCTION public.set_chat_archived(p_channel_id uuid, p_archived boolean)
RETURNS public.chat_channels
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  me uuid := (SELECT auth.uid());
  flavor text := public.current_user_flavor();
  existing public.chat_channels;
BEGIN
  IF me IS NULL THEN
    RAISE EXCEPTION 'Tenés que iniciar sesión';
  END IF;
  SELECT * INTO existing
  FROM public.chat_channels
  WHERE id = p_channel_id AND flavor_id = flavor AND kind = 'client';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Ese chat no se puede archivar';
  END IF;
  UPDATE public.chat_channels
  SET archived_at = CASE WHEN p_archived THEN now() ELSE NULL END
  WHERE id = p_channel_id
  RETURNING * INTO existing;
  RETURN existing;
END;
$$;

REVOKE ALL ON FUNCTION public.set_chat_archived(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_chat_archived(uuid, boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.delete_client_chat(p_channel_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  me uuid := (SELECT auth.uid());
  flavor text := public.current_user_flavor();
  existing public.chat_channels;
BEGIN
  IF me IS NULL THEN
    RAISE EXCEPTION 'Tenés que iniciar sesión';
  END IF;
  SELECT * INTO existing
  FROM public.chat_channels
  WHERE id = p_channel_id AND flavor_id = flavor AND kind = 'client';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Ese chat no se puede eliminar';
  END IF;
  DELETE FROM public.team_messages
  WHERE channel_id = p_channel_id::text AND flavor_id = flavor;
  UPDATE public.chat_channels
  SET deleted_at = now(), archived_at = NULL
  WHERE id = p_channel_id;
END;
$$;

REVOKE ALL ON FUNCTION public.delete_client_chat(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_client_chat(uuid) TO authenticated;
