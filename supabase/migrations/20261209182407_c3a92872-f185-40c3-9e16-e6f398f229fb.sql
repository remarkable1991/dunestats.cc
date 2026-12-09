CREATE OR REPLACE FUNCTION public.admin_rename_match_player(p_game_id uuid, p_old_name text, p_new_name text, p_save_alias boolean, p_actor uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_game public.games%ROWTYPE;
  v_res public.game_results%ROWTYPE;
  v_old text := lower(btrim(coalesce(p_old_name, '')));
  v_display text := btrim(coalesce(p_new_name, ''));
  v_new text := lower(btrim(coalesce(p_new_name, '')));
  v_existing text;
  v_claim uuid;
  v_track public.game_version;
  v_delta numeric;
  v_d record;
  v_sp record;
  v_league integer := 0;
  v_sp_moved integer := 0;
  v_won integer;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' OR p_actor IS NULL OR NOT public.has_role(p_actor, 'admin') THEN
    RAISE EXCEPTION 'Main admins only';
  END IF;
  IF v_old = '' OR v_new = '' OR length(v_display) > 64 THEN
    RAISE EXCEPTION 'Both the current and the correct player name are required';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('admin-lobby-revert'));
  SELECT * INTO v_game FROM public.games WHERE id = p_game_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Match not found'; END IF;
  IF v_game.tournament_num IS NOT NULL THEN
    RAISE EXCEPTION 'This is a tournament game. Rename the player from the tournament tools instead';
  END IF;

  IF (SELECT count(*) FROM public.game_results WHERE game_id = p_game_id AND lower(btrim(player_name)) = v_old) <> 1 THEN
    RAISE EXCEPTION 'That player is not in this match (refresh and try again)';
  END IF;
  SELECT * INTO v_res FROM public.game_results
  WHERE game_id = p_game_id AND lower(btrim(player_name)) = v_old FOR UPDATE;

  -- Attribute the audit-log entry written by the game_results trigger to the admin.
  PERFORM set_config('request.jwt.claim.sub', p_actor::text, true);

  IF v_old = v_new THEN
    UPDATE public.game_results SET player_name = v_display WHERE id = v_res.id;
    RETURN jsonb_build_object('ok', true, 'old_name', v_res.player_name, 'new_name', v_display, 'spelling_only', true, 'league_moved', 0, 'sp_moved', 0);
  END IF;

  IF EXISTS (SELECT 1 FROM public.game_results WHERE game_id = p_game_id AND lower(btrim(player_name)) = v_new) THEN
    RAISE EXCEPTION 'That player is already in this match';
  END IF;
  IF EXISTS (SELECT 1 FROM public.league_match_rating_deltas WHERE game_id = p_game_id)
     AND NOT EXISTS (SELECT 1 FROM public.league_match_rating_deltas WHERE game_id = p_game_id AND player_key = v_old) THEN
    RAISE EXCEPTION 'League rating changes exist for this match but none for this player. No changes were made';
  END IF;

  SELECT display_name INTO v_existing FROM public.player_ratings
  WHERE player_key = v_new AND display_name IS NOT NULL ORDER BY games_played DESC LIMIT 1;
  v_display := coalesce(nullif(btrim(v_existing), ''), v_display);
  SELECT claimed_by INTO v_claim FROM public.player_ratings
  WHERE player_key = v_new AND claimed_by IS NOT NULL LIMIT 1;

  -- Per-format and overall ratings: move this match's recorded contribution.
  FOREACH v_track IN ARRAY ARRAY[v_game.game_version, 'overall'::public.game_version] LOOP
    IF v_track = 'overall'::public.game_version AND v_game.game_version = 'overall'::public.game_version THEN
      CONTINUE;
    END IF;
    v_delta := coalesce(CASE WHEN v_track = 'overall'::public.game_version THEN v_res.elo_delta_overall ELSE v_res.elo_delta END, 0);
    UPDATE public.player_ratings SET
      elo = round((elo - v_delta)::numeric, 2),
      games_played = greatest(0, games_played - 1),
      wins = greatest(0, wins - CASE WHEN v_res.placement = 1 THEN 1 ELSE 0 END),
      top2 = greatest(0, top2 - CASE WHEN v_res.placement <= 2 THEN 1 ELSE 0 END),
      total_points = greatest(0, total_points - v_res.points),
      updated_at = now()
    WHERE player_key = v_old AND game_version = v_track;
    IF FOUND THEN
      INSERT INTO public.player_ratings (player_key, display_name, game_version, elo, games_played, wins, top2, total_points, claimed_by)
      VALUES (v_new, v_display, v_track, round((1000 + v_delta)::numeric, 2), 1,
        CASE WHEN v_res.placement = 1 THEN 1 ELSE 0 END,
        CASE WHEN v_res.placement <= 2 THEN 1 ELSE 0 END,
        v_res.points, v_claim)
      ON CONFLICT (player_key, game_version) DO UPDATE SET
        elo = round((public.player_ratings.elo + v_delta)::numeric, 2),
        games_played = public.player_ratings.games_played + 1,
        wins = public.player_ratings.wins + EXCLUDED.wins,
        top2 = public.player_ratings.top2 + EXCLUDED.top2,
        total_points = public.player_ratings.total_points + EXCLUDED.total_points,
        updated_at = now();
      DELETE FROM public.player_ratings
      WHERE player_key = v_old AND game_version = v_track AND games_played = 0 AND claimed_by IS NULL;
    END IF;
  END LOOP;

  -- League ratings: move the stored per-match contribution; the ledger trigger rebuilds rank history.
  FOR v_d IN SELECT * FROM public.league_match_rating_deltas WHERE game_id = p_game_id AND player_key = v_old LOOP
    v_won := CASE WHEN v_d.won THEN 1 ELSE 0 END;
    UPDATE public.player_league_ratings SET
      elo = elo - v_d.elo_delta,
      games_played = greatest(0, games_played - 1),
      wins = greatest(0, wins - v_won),
      updated_at = now()
    WHERE player_key = v_old AND season = v_d.season;
    DELETE FROM public.player_league_ratings WHERE player_key = v_old AND season = v_d.season AND games_played = 0;
    INSERT INTO public.player_league_ratings (player_key, season, elo, games_played, wins)
    VALUES (v_new, v_d.season, 1000 + v_d.elo_delta, 1, v_won)
    ON CONFLICT (player_key, season) DO UPDATE SET
      elo = public.player_league_ratings.elo + v_d.elo_delta,
      games_played = public.player_league_ratings.games_played + 1,
      wins = public.player_league_ratings.wins + v_won,
      updated_at = now();
    v_league := v_league + 1;
  END LOOP;
  UPDATE public.league_match_rating_deltas SET player_key = v_new WHERE game_id = p_game_id AND player_key = v_old;

  -- SP earned from this match result.
  FOR v_sp IN
    SELECT season_id, sum(amount)::int AS total, sum(CASE WHEN is_legacy THEN 0 ELSE amount END)::int AS seasonal
    FROM public.sp_events WHERE ref_game_id = p_game_id AND player_key = v_old GROUP BY season_id
  LOOP
    UPDATE public.player_sp SET
      lifetime_sp = greatest(0, lifetime_sp - v_sp.total),
      seasonal_sp = CASE WHEN season_id = v_sp.season_id THEN greatest(0, seasonal_sp - v_sp.seasonal) ELSE seasonal_sp END,
      updated_at = now()
    WHERE player_key = v_old;
    INSERT INTO public.player_sp (player_key, display_name, lifetime_sp, seasonal_sp, season_id, is_claimed, claimed_by)
    VALUES (v_new, v_display, v_sp.total, v_sp.seasonal, coalesce(v_sp.season_id, 1), v_claim IS NOT NULL, v_claim)
    ON CONFLICT (player_key) DO UPDATE SET
      lifetime_sp = public.player_sp.lifetime_sp + EXCLUDED.lifetime_sp,
      seasonal_sp = CASE WHEN public.player_sp.season_id = EXCLUDED.season_id
                         THEN public.player_sp.seasonal_sp + EXCLUDED.seasonal_sp
                         ELSE public.player_sp.seasonal_sp END,
      updated_at = now();
    IF v_sp.seasonal <> 0 AND v_sp.season_id IS NOT NULL THEN
      UPDATE public.player_season_sp SET seasonal_sp = greatest(0, seasonal_sp - v_sp.seasonal), updated_at = now()
      WHERE player_key = v_old AND season_id = v_sp.season_id;
      INSERT INTO public.player_season_sp (player_key, season_id, seasonal_sp)
      VALUES (v_new, v_sp.season_id, v_sp.seasonal)
      ON CONFLICT (player_key, season_id) DO UPDATE SET
        seasonal_sp = public.player_season_sp.seasonal_sp + EXCLUDED.seasonal_sp,
        updated_at = now();
    END IF;
    v_sp_moved := v_sp_moved + v_sp.total;
  END LOOP;
  UPDATE public.sp_events SET player_key = v_new WHERE ref_game_id = p_game_id AND player_key = v_old;
  DELETE FROM public.player_season_sp s
  WHERE s.player_key = v_old AND s.seasonal_sp = 0
    AND NOT EXISTS (SELECT 1 FROM public.sp_events e WHERE e.player_key = v_old AND e.season_id = s.season_id);
  DELETE FROM public.player_sp
  WHERE player_key = v_old AND lifetime_sp = 0 AND claimed_by IS NULL
    AND NOT EXISTS (SELECT 1 FROM public.sp_events e WHERE e.player_key = v_old);

  UPDATE public.game_results SET player_name = v_display WHERE id = v_res.id;

  IF coalesce(p_save_alias, false) AND NOT EXISTS (
    SELECT 1 FROM public.player_name_aliases
    WHERE lower(old_name) = lower(btrim(v_res.player_name)) AND lower(canonical_name) = lower(v_display)
  ) THEN
    INSERT INTO public.player_name_aliases (old_name, canonical_name, created_by)
    VALUES (btrim(v_res.player_name), v_display, p_actor);
  END IF;

  RETURN jsonb_build_object('ok', true, 'old_name', v_res.player_name, 'new_name', v_display,
    'spelling_only', false, 'league_moved', v_league, 'sp_moved', v_sp_moved);
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_rename_match_player(uuid, text, text, boolean, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_rename_match_player(uuid, text, text, boolean, uuid) TO service_role;