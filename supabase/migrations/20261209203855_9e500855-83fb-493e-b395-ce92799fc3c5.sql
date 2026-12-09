CREATE OR REPLACE FUNCTION private.recalculate_match_ratings(p_game_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_game public.games%ROWTYPE;
  v_n integer;
  v_track public.game_version;
  v_overall boolean;
  v_season integer;
  v_rows jsonb;
  v_changes jsonb := '[]'::jsonb;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('admin-lobby-revert'));
  SELECT * INTO v_game FROM public.games WHERE id = p_game_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Match not found'; END IF;
  SELECT count(*) INTO v_n FROM public.game_results WHERE game_id = p_game_id;
  IF v_n < 2 THEN RAISE EXCEPTION 'At least two results are required to recalculate ratings'; END IF;

  -- Format and overall tracks. Pre-match rating = current rating minus this match and every later match.
  FOREACH v_track IN ARRAY ARRAY[v_game.game_version, 'overall'::public.game_version] LOOP
    v_overall := v_track = 'overall'::public.game_version;
    WITH cur AS (
      SELECT r.id, lower(btrim(r.player_name)) AS k, r.player_name, r.placement,
        coalesce(CASE WHEN v_overall THEN r.elo_delta_overall ELSE r.elo_delta END, 0) AS old_delta,
        pr.elo - coalesce((
          SELECT sum(coalesce(CASE WHEN v_overall THEN r2.elo_delta_overall ELSE r2.elo_delta END, 0))
          FROM public.game_results r2 JOIN public.games g2 ON g2.id = r2.game_id
          WHERE lower(btrim(r2.player_name)) = lower(btrim(r.player_name))
            AND (v_overall OR g2.game_version = v_track)
            AND (g2.id = p_game_id OR g2.created_at > v_game.created_at)
        ), 0) AS pre
      FROM public.game_results r
      JOIN public.player_ratings pr ON pr.player_key = lower(btrim(r.player_name)) AND pr.game_version = v_track
      WHERE r.game_id = p_game_id
    ), calc AS (
      SELECT a.id, a.k, a.player_name, a.old_delta, a.pre,
        round((32.0 / (v_n - 1)) * sum(
          CASE WHEN a.placement < b.placement THEN 1 WHEN a.placement = b.placement THEN 0.5 ELSE 0 END
          - 1 / (1 + power(10::numeric, (b.pre - a.pre) / 400))), 2) AS new_delta
      FROM cur a JOIN cur b ON b.id <> a.id
      GROUP BY a.id, a.k, a.player_name, a.old_delta, a.pre
    )
    SELECT jsonb_agg(to_jsonb(calc)) INTO v_rows FROM calc;

    IF jsonb_array_length(coalesce(v_rows, '[]'::jsonb)) <> v_n THEN
      RAISE EXCEPTION 'A rating record is missing for a player in this match. No changes were made';
    END IF;

    UPDATE public.player_ratings pr SET
      elo = round((pr.elo + (x.new_delta - x.old_delta))::numeric, 2),
      updated_at = now()
    FROM jsonb_to_recordset(v_rows) AS x(id uuid, k text, old_delta numeric, new_delta numeric)
    WHERE pr.player_key = x.k AND pr.game_version = v_track AND x.new_delta <> x.old_delta;

    IF v_overall THEN
      UPDATE public.game_results gr SET elo_delta_overall = x.new_delta
      FROM jsonb_to_recordset(v_rows) AS x(id uuid, old_delta numeric, new_delta numeric)
      WHERE gr.id = x.id AND x.new_delta <> x.old_delta;
    ELSE
      UPDATE public.game_results gr SET elo_delta = x.new_delta
      FROM jsonb_to_recordset(v_rows) AS x(id uuid, old_delta numeric, new_delta numeric)
      WHERE gr.id = x.id AND x.new_delta <> x.old_delta;
    END IF;

    v_changes := v_changes || coalesce((
      SELECT jsonb_agg(jsonb_build_object('track', v_track::text, 'player', x.player_name, 'old', x.old_delta, 'new', x.new_delta))
      FROM jsonb_to_recordset(v_rows) AS x(player_name text, old_delta numeric, new_delta numeric)
      WHERE x.new_delta <> x.old_delta
    ), '[]'::jsonb);
  END LOOP;

  -- League track, from the per-match ledger.
  FOR v_season IN SELECT DISTINCT season FROM public.league_match_rating_deltas WHERE game_id = p_game_id LOOP
    WITH cur AS (
      SELECT d.player_key AS k, r.player_name, r.placement, d.elo_delta AS old_delta,
        plr.elo - coalesce((
          SELECT sum(d2.elo_delta)
          FROM public.league_match_rating_deltas d2 JOIN public.games g2 ON g2.id = d2.game_id
          WHERE d2.player_key = d.player_key AND d2.season = d.season
            AND (d2.game_id = p_game_id OR (d2.created_at, g2.created_at) > (d.created_at, v_game.created_at))
        ), 0) AS pre
      FROM public.league_match_rating_deltas d
      JOIN public.game_results r ON r.game_id = d.game_id AND lower(btrim(r.player_name)) = d.player_key
      JOIN public.player_league_ratings plr ON plr.player_key = d.player_key AND plr.season = d.season
      WHERE d.game_id = p_game_id AND d.season = v_season
    ), calc AS (
      SELECT a.k, a.player_name, a.old_delta, a.pre,
        round((32.0 / (v_n - 1)) * sum(
          CASE WHEN a.placement < b.placement THEN 1 WHEN a.placement = b.placement THEN 0.5 ELSE 0 END
          - 1 / (1 + power(10::numeric, (b.pre - a.pre) / 400))), 2) AS new_delta
      FROM cur a JOIN cur b ON b.k <> a.k
      GROUP BY a.k, a.player_name, a.old_delta, a.pre
    )
    SELECT jsonb_agg(to_jsonb(calc)) INTO v_rows FROM calc;

    IF jsonb_array_length(coalesce(v_rows, '[]'::jsonb)) <> v_n THEN
      RAISE EXCEPTION 'League rating entries for this match are incomplete. No changes were made';
    END IF;

    UPDATE public.player_league_ratings plr SET
      elo = plr.elo + (x.new_delta - x.old_delta),
      updated_at = now()
    FROM jsonb_to_recordset(v_rows) AS x(k text, old_delta numeric, new_delta numeric)
    WHERE plr.player_key = x.k AND plr.season = v_season AND x.new_delta <> x.old_delta;

    UPDATE public.league_match_rating_deltas d SET elo_delta = x.new_delta
    FROM jsonb_to_recordset(v_rows) AS x(k text, old_delta numeric, new_delta numeric)
    WHERE d.game_id = p_game_id AND d.season = v_season AND d.player_key = x.k AND x.new_delta <> x.old_delta;

    v_changes := v_changes || coalesce((
      SELECT jsonb_agg(jsonb_build_object('track', 'league', 'player', x.player_name, 'old', x.old_delta, 'new', x.new_delta))
      FROM jsonb_to_recordset(v_rows) AS x(player_name text, old_delta numeric, new_delta numeric)
      WHERE x.new_delta <> x.old_delta
    ), '[]'::jsonb);
  END LOOP;

  RETURN jsonb_build_object('ok', true, 'changes', v_changes);
END;
$function$;

REVOKE ALL ON FUNCTION private.recalculate_match_ratings(uuid) FROM PUBLIC, anon, authenticated;

ALTER FUNCTION public.admin_rename_match_player(uuid, text, text, boolean, uuid) RENAME TO admin_rename_match_player_move;

CREATE FUNCTION public.admin_rename_match_player(p_game_id uuid, p_old_name text, p_new_name text, p_save_alias boolean, p_actor uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_result jsonb;
  v_recalc jsonb;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' OR p_actor IS NULL OR NOT public.has_role(p_actor, 'admin') THEN
    RAISE EXCEPTION 'Main admins only';
  END IF;
  v_result := public.admin_rename_match_player_move(p_game_id, p_old_name, p_new_name, p_save_alias, p_actor);
  IF NOT coalesce((v_result->>'spelling_only')::boolean, false) THEN
    v_recalc := private.recalculate_match_ratings(p_game_id);
    v_result := v_result || jsonb_build_object('recalculated', jsonb_array_length(v_recalc->'changes'));
  END IF;
  RETURN v_result;
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_rename_match_player(uuid, text, text, boolean, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_rename_match_player(uuid, text, text, boolean, uuid) TO service_role;
REVOKE ALL ON FUNCTION public.admin_rename_match_player_move(uuid, text, text, boolean, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_rename_match_player_move(uuid, text, text, boolean, uuid) TO service_role;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.games WHERE id = '91f9d892-d087-4794-977d-935ba9c7847a') THEN
    PERFORM private.recalculate_match_ratings('91f9d892-d087-4794-977d-935ba9c7847a');
  END IF;
END $$;