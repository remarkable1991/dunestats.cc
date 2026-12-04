CREATE TABLE public.league_void_proposals (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  report_id bigint NOT NULL UNIQUE REFERENCES public.match_reports(id) ON DELETE CASCADE,
  lobby_id bigint NOT NULL UNIQUE REFERENCES public.active_async_matches(id) ON DELETE CASCADE,
  game_id uuid NOT NULL UNIQUE REFERENCES public.games(id) ON DELETE CASCADE,
  reason text NOT NULL,
  proposed_by_name text NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);
GRANT SELECT ON public.league_void_proposals TO anon, authenticated;
GRANT ALL ON public.league_void_proposals TO service_role;
ALTER TABLE public.league_void_proposals ENABLE ROW LEVEL SECURITY;
CREATE POLICY "League void proposals are publicly visible"
ON public.league_void_proposals FOR SELECT TO anon, authenticated USING (true);

CREATE TABLE public.league_void_votes (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  proposal_id uuid NOT NULL REFERENCES public.league_void_proposals(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  player_key text NOT NULL,
  player_name text NOT NULL,
  vote text NOT NULL CHECK (vote IN ('agree', 'disagree')),
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  UNIQUE (proposal_id, user_id),
  UNIQUE (proposal_id, player_key)
);
GRANT SELECT ON public.league_void_votes TO anon, authenticated;
GRANT ALL ON public.league_void_votes TO service_role;
ALTER TABLE public.league_void_votes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "League void votes are publicly visible"
ON public.league_void_votes FOR SELECT TO anon, authenticated USING (true);

CREATE INDEX league_void_votes_user_id_idx ON public.league_void_votes (user_id);

CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER update_league_void_proposals_updated_at
BEFORE UPDATE ON public.league_void_proposals
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER update_league_void_votes_updated_at
BEFORE UPDATE ON public.league_void_votes
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

/* Resolves the signed-in account to a seat without trusting a supplied display name. */
CREATE OR REPLACE FUNCTION public.league_void_actor(p_lobby_id bigint)
RETURNS TABLE(player_key text, player_name text, discord_id text)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_lobby public.active_async_matches%rowtype;
  v_keys text[] := '{}';
  v_loose_keys text[] := '{}';
  v_discord_ids text[] := '{}';
  v_name text;
  v_key text;
  v_discord text;
  v_pos integer;
BEGIN
  IF v_uid IS NULL THEN
    RETURN;
  END IF;

  SELECT * INTO v_lobby FROM public.active_async_matches WHERE id = p_lobby_id;
  IF NOT FOUND THEN
    RETURN;
  END IF;

  SELECT
    COALESCE(array_agg(DISTINCT lower(trim(k))) FILTER (WHERE k IS NOT NULL AND trim(k) <> ''), '{}'::text[]),
    COALESCE(array_agg(DISTINCT regexp_replace(lower(k), '[^a-z0-9]', '', 'g')) FILTER (WHERE k IS NOT NULL AND trim(k) <> ''), '{}'::text[])
  INTO v_keys, v_loose_keys
  FROM (
    SELECT m.player_key AS k FROM public.player_discord_map m WHERE m.claimed_by = v_uid
    UNION
    SELECT pr.player_key AS k FROM public.player_ratings pr WHERE pr.claimed_by = v_uid
  ) claimed;

  SELECT COALESCE(array_agg(m.discord_user_id), '{}'::text[])
  INTO v_discord_ids
  FROM public.player_discord_map m
  WHERE m.claimed_by = v_uid AND m.discord_user_id IS NOT NULL;

  v_pos := array_position(v_lobby.web_player_ids, v_uid);
  IF v_lobby.web_host_id = v_uid OR v_pos IS NOT NULL THEN
    IF v_pos IS NOT NULL THEN
      v_name := NULLIF(trim(v_lobby.web_player_names[v_pos]), '');
    END IF;
    IF v_name IS NULL THEN
      SELECT COALESCE(m.display_name, m.player_key, p.username, 'Player')
      INTO v_name
      FROM public.profiles p
      LEFT JOIN public.player_discord_map m ON m.claimed_by = p.id
      WHERE p.id = v_uid
      LIMIT 1;
    END IF;
    SELECT k INTO v_key FROM unnest(v_keys) AS k
      WHERE regexp_replace(lower(k), '[^a-z0-9]', '', 'g') = regexp_replace(lower(v_name), '[^a-z0-9]', '', 'g')
      LIMIT 1;
    v_key := COALESCE(v_key, lower(trim(v_name)), v_keys[1]);
    RETURN QUERY SELECT v_key, v_name, NULL::text;
    RETURN;
  END IF;

  SELECT m.player_key, COALESCE(m.display_name, m.player_key, m.discord_username), m.discord_user_id
  INTO v_key, v_name, v_discord
  FROM public.player_discord_map m
  WHERE m.claimed_by = v_uid
    AND m.discord_user_id IS NOT NULL
    AND (m.discord_user_id = v_lobby.host_id OR m.discord_user_id = ANY(v_lobby.player_ids))
  ORDER BY (m.display_name IS NOT NULL) DESC
  LIMIT 1;
  IF FOUND THEN
    v_key := lower(trim(COALESCE(v_key, v_name)));
    RETURN QUERY SELECT v_key, v_name, v_discord;
    RETURN;
  END IF;

  SELECT n INTO v_name
  FROM unnest(
    COALESCE(v_lobby.web_player_names, '{}'::text[])
    || COALESCE(v_lobby.guest_players, '{}'::text[])
    || COALESCE(v_lobby.expected_player_keys, '{}'::text[])
  ) AS n
  WHERE regexp_replace(lower(n), '[^a-z0-9]', '', 'g') = ANY(v_loose_keys)
  LIMIT 1;
  IF FOUND THEN
    v_key := lower(trim(v_name));
    RETURN QUERY SELECT v_key, v_name, NULL::text;
    RETURN;
  END IF;

  RETURN;
END;
$function$;

CREATE OR REPLACE FUNCTION public.propose_league_void(
  p_lobby_id bigint,
  p_game_id uuid,
  p_reason text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_lobby public.active_async_matches%rowtype;
  v_game public.games%rowtype;
  v_actor record;
  v_proposal public.league_void_proposals%rowtype;
  v_report_id bigint;
  v_reason text := btrim(COALESCE(p_reason, ''));
  v_discord_id text;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Sign in to suggest voiding this result.');
  END IF;
  IF v_reason = '' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Please explain why the result should be voided.');
  END IF;

  SELECT a INTO v_lobby
  FROM public.active_async_matches a
  WHERE a.id = p_lobby_id AND a.linked_game_id = p_game_id AND a.is_league
  FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Void proposals are only available for results linked to a League lobby.');
  END IF;
  SELECT * INTO v_game FROM public.games WHERE id = p_game_id AND is_league;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Void proposals are only available for results linked to a League lobby.');
  END IF;

  SELECT * INTO v_actor FROM public.league_void_actor(p_lobby_id);
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Only players seated in this League lobby can suggest a void.');
  END IF;

  SELECT * INTO v_proposal FROM public.league_void_proposals WHERE lobby_id = p_lobby_id;
  IF FOUND THEN
    INSERT INTO public.league_void_votes (proposal_id, user_id, player_key, player_name, vote)
    VALUES (v_proposal.id, v_uid, v_actor.player_key, v_actor.player_name, 'agree')
    ON CONFLICT (proposal_id, user_id) DO UPDATE SET
      player_key = EXCLUDED.player_key,
      player_name = EXCLUDED.player_name,
      vote = EXCLUDED.vote;
    RETURN jsonb_build_object('ok', true, 'existing', true, 'proposal_id', v_proposal.id, 'report_id', v_proposal.report_id);
  END IF;

  SELECT m.discord_user_id INTO v_discord_id
  FROM public.player_discord_map m
  WHERE m.claimed_by = v_uid AND m.discord_user_id IS NOT NULL
  ORDER BY (m.discord_user_id = v_actor.discord_id) DESC
  LIMIT 1;

  INSERT INTO public.match_reports (
    game_id, public_match_id, lobby_id, reporter_user_id,
    reporter_discord_id, reporter_name, reason
  ) VALUES (
    v_game.id, v_game.public_match_id, v_lobby.id, v_uid,
    v_discord_id, v_actor.player_name, v_reason
  ) RETURNING id INTO v_report_id;

  BEGIN
    PERFORM public.report_match_for_review(v_game.id, v_reason);
    EXCEPTION WHEN OTHERS THEN
      NULL;
  END;

  INSERT INTO public.league_void_proposals (
    report_id, lobby_id, game_id, reason, proposed_by_name
  ) VALUES (
    v_report_id, v_lobby.id, v_game.id, v_reason, v_actor.player_name
  ) RETURNING * INTO v_proposal;

  INSERT INTO public.league_void_votes (proposal_id, user_id, player_key, player_name, vote)
  VALUES (v_proposal.id, v_uid, v_actor.player_key, v_actor.player_name, 'agree');

  RETURN jsonb_build_object('ok', true, 'existing', false, 'proposal_id', v_proposal.id, 'report_id', v_report_id);
END;
$function$;

CREATE OR REPLACE FUNCTION public.cast_league_void_vote(p_proposal_id uuid, p_vote text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_proposal public.league_void_proposals%rowtype;
  v_actor record;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Sign in to vote.');
  END IF;
  IF p_vote NOT IN ('agree', 'disagree') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Choose agree or disagree.');
  END IF;

  SELECT p INTO v_proposal
  FROM public.league_void_proposals p
  JOIN public.active_async_matches a ON a.id = p.lobby_id AND a.linked_game_id = p.game_id AND a.is_league
  JOIN public.games g ON g.id = p.game_id AND g.is_league
  WHERE p.id = p_proposal_id
  FOR UPDATE OF p;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'This void proposal is no longer available.');
  END IF;

  SELECT * INTO v_actor FROM public.league_void_actor(v_proposal.lobby_id);
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Only players seated in this League lobby can vote.');
  END IF;

  INSERT INTO public.league_void_votes (proposal_id, user_id, player_key, player_name, vote)
  VALUES (v_proposal.id, v_uid, v_actor.player_key, v_actor.player_name, p_vote)
  ON CONFLICT (proposal_id, user_id) DO UPDATE SET
    player_key = EXCLUDED.player_key,
    player_name = EXCLUDED.player_name,
    vote = EXCLUDED.vote;

  RETURN jsonb_build_object('ok', true, 'proposal_id', v_proposal.id, 'vote', p_vote);
END;
$function$;

REVOKE ALL ON FUNCTION public.league_void_actor(bigint) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.propose_league_void(bigint, uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.cast_league_void_vote(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.league_void_actor(bigint) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.propose_league_void(bigint, uuid, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.cast_league_void_vote(uuid, text) TO authenticated, service_role;