ALTER FUNCTION private.recalculate_match_ratings(uuid) RENAME TO recalculate_match_ratings_impl;
REVOKE ALL ON FUNCTION private.recalculate_match_ratings_impl(uuid) FROM PUBLIC, anon, authenticated;
CREATE FUNCTION private.recalculate_match_ratings(p_game_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
DECLARE v_game public.games%ROWTYPE; v_n integer; v_result jsonb;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('admin-lobby-revert'));
  SELECT * INTO v_game FROM public.games WHERE id=p_game_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Match not found'; END IF;
  SELECT count(*) INTO v_n FROM public.game_results WHERE game_id=p_game_id;
  IF v_n NOT BETWEEN 2 AND 8 OR (SELECT count(DISTINCT lower(btrim(player_name))) FROM public.game_results WHERE game_id=p_game_id) <> v_n THEN
    RAISE EXCEPTION 'This match needs 2 to 8 distinct players';
  END IF;
  IF EXISTS(SELECT 1 FROM public.game_results WHERE game_id=p_game_id AND (elo_delta IS NULL OR elo_delta_overall IS NULL)) THEN
    RAISE EXCEPTION 'Recorded rating changes are missing. No changes were made';
  END IF;
  IF v_game.is_league AND NOT EXISTS(SELECT 1 FROM public.league_match_rating_deltas WHERE game_id=p_game_id) THEN
    RAISE EXCEPTION 'League rating history is missing. No changes were made';
  END IF;
  IF (SELECT count(DISTINCT season) FROM public.league_match_rating_deltas WHERE game_id=p_game_id)>1 THEN
    RAISE EXCEPTION 'League history belongs to multiple seasons. No changes were made';
  END IF;
  IF EXISTS(SELECT 1 FROM public.games g JOIN public.game_results r ON r.game_id=g.id WHERE g.id<>p_game_id AND g.created_at=v_game.created_at AND lower(btrim(r.player_name)) IN (SELECT lower(btrim(player_name)) FROM public.game_results WHERE game_id=p_game_id)) THEN
    RAISE EXCEPTION 'Match history has an ambiguous order. No changes were made';
  END IF;
  v_result := private.recalculate_match_ratings_impl(p_game_id);
  IF jsonb_array_length(v_result->'changes')>0 THEN
    INSERT INTO public.match_audit_log(game_id,actor_user_id,source,action,entity,changes)
    VALUES(p_game_id,auth.uid(),'admin','recalculate_ratings','ratings',v_result->'changes');
  END IF;
  RETURN v_result;
END $$;
REVOKE ALL ON FUNCTION private.recalculate_match_ratings(uuid) FROM PUBLIC, anon, authenticated;
CREATE FUNCTION public.admin_recalculate_match_ratings(p_game_id uuid,p_actor uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' OR p_actor IS NULL OR NOT public.has_role(p_actor,'admin') THEN
    RAISE EXCEPTION 'Main admins only';
  END IF;
  PERFORM set_config('request.jwt.claim.sub',p_actor::text,true);
  RETURN private.recalculate_match_ratings(p_game_id);
END $$;
REVOKE ALL ON FUNCTION public.admin_recalculate_match_ratings(uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.admin_recalculate_match_ratings(uuid,uuid) TO service_role;