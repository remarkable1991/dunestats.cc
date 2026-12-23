CREATE TABLE public.shared_player_names (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name_key text NOT NULL,
  player_key text NOT NULL,
  display_name text NOT NULL,
  note text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (name_key, player_key)
);
CREATE INDEX shared_player_names_player_key_idx ON public.shared_player_names (player_key);
GRANT SELECT ON public.shared_player_names TO anon, authenticated;
GRANT ALL ON public.shared_player_names TO service_role;
ALTER TABLE public.shared_player_names ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can read shared names" ON public.shared_player_names FOR SELECT TO anon, authenticated USING (true);

INSERT INTO public.shared_player_names (name_key, player_key, display_name, note) VALUES
  ('muaddib', 'muaddib', 'MuadDib', 'Bee (Discord bee1994)'),
  ('muaddib', 'muaddib (lkchehade)', 'MuadDib (lkchehade)', 'Discord lkchehade1002'),
  ('muaddib', 'alutacontinua', 'aLutaContinua', 'Discord migueljoanaprata');

CREATE OR REPLACE FUNCTION public.is_shared_player_name(p_name text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.shared_player_names
    WHERE name_key = regexp_replace(lower(coalesce(p_name, '')), '[^a-z0-9]', '', 'g')
  );
$$;
REVOKE ALL ON FUNCTION public.is_shared_player_name(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_shared_player_name(text) TO service_role;

-- A profile with a shared name keeps its Discord account; only a main admin may swap it.
CREATE OR REPLACE FUNCTION public.guard_shared_name_discord_link()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
DECLARE v_uid uuid;
BEGIN
  IF NEW.discord_user_id IS NULL OR NEW.discord_user_id IS NOT DISTINCT FROM OLD.discord_user_id THEN RETURN NEW; END IF;
  IF NOT (public.is_shared_player_name(OLD.player_key) OR public.is_shared_player_name(NEW.player_key)
          OR EXISTS (SELECT 1 FROM public.shared_player_names WHERE player_key IN (lower(btrim(OLD.player_key)), lower(btrim(NEW.player_key))))) THEN
    RETURN NEW;
  END IF;
  BEGIN v_uid := auth.uid(); EXCEPTION WHEN OTHERS THEN v_uid := NULL; END;
  IF v_uid IS NOT NULL AND public.has_role(v_uid, 'admin') THEN RETURN NEW; END IF;
  IF current_setting('app.shared_name_override', true) = 'on' THEN RETURN NEW; END IF;
  IF OLD.discord_user_id IS NOT NULL THEN
    RAISE EXCEPTION 'This name is used by several players, and this profile is already linked to another Discord account. A main admin must create a separate profile.';
  END IF;
  IF OLD.claimed_by IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM auth.identities i WHERE i.user_id = OLD.claimed_by AND i.provider = 'discord' AND i.provider_id = NEW.discord_user_id
  ) THEN
    RAISE EXCEPTION 'This name is used by several players, and this profile is claimed by a different account. A main admin must create a separate profile.';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.guard_shared_name_discord_link() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER trg_guard_shared_name_discord_link BEFORE UPDATE ON public.player_discord_map
FOR EACH ROW EXECUTE FUNCTION public.guard_shared_name_discord_link();

-- Lobby results never create aliases or Discord links automatically for shared names.
DO $$
DECLARE v_def text; v_marker text := 'CONTINUE WHEN v_name IS NULL OR v_name='''';';
BEGIN
  SELECT pg_get_functiondef(p.oid) INTO v_def FROM pg_proc p
  WHERE p.pronamespace = 'public'::regnamespace AND p.proname = 'lfg_record_result_identities';
  IF v_def IS NULL OR position(v_marker in v_def) = 0 THEN RAISE EXCEPTION 'lfg_record_result_identities marker not found'; END IF;
  IF position('is_shared_player_name' in v_def) = 0 THEN
    v_def := replace(v_def, v_marker, v_marker || E'\n    CONTINUE WHEN public.is_shared_player_name(v_name) OR public.is_shared_player_name(v_seat);');
    EXECUTE v_def;
  END IF;
END $$;