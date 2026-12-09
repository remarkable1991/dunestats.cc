-- Database regression tests, executed through the migration tool in one transaction.
DO $$
DECLARE v_result jsonb; v_before jsonb; v_after jsonb; v_expected record; v_actual record; v_denied boolean := false;
BEGIN
  FOR v_expected IN SELECT * FROM (VALUES
    ('shipitholla', 15.03::numeric, 14.77::numeric, 15.60::numeric),
    ('QuicheAuProut', 5.40::numeric, 5.23::numeric, 4.83::numeric),
    ('MicrosoftPain', -0.20::numeric, -0.36::numeric, -0.38::numeric),
    ('Sethiak98', -20.22::numeric, -19.64::numeric, -20.04::numeric)
  ) AS x(player_name, version_delta, overall_delta, league_delta) LOOP
    SELECT r.elo_delta, r.elo_delta_overall, d.elo_delta AS league_delta INTO v_actual
    FROM public.game_results r JOIN public.league_match_rating_deltas d
      ON d.game_id=r.game_id AND d.player_key=lower(btrim(r.player_name))
    WHERE r.game_id='91f9d892-d087-4794-977d-935ba9c7847a' AND r.player_name=v_expected.player_name;
    IF NOT FOUND OR v_actual.elo_delta IS DISTINCT FROM v_expected.version_delta THEN
      RAISE EXCEPTION 'Incorrect format delta for %',v_expected.player_name;
    END IF;
    IF v_actual.elo_delta_overall IS DISTINCT FROM v_expected.overall_delta THEN
      RAISE EXCEPTION 'Incorrect overall delta for %',v_expected.player_name;
    END IF;
    IF v_actual.league_delta IS DISTINCT FROM v_expected.league_delta THEN
      RAISE EXCEPTION 'Incorrect League delta for %',v_expected.player_name;
    END IF;
  END LOOP;

  SELECT jsonb_build_object(
    'ratings',(SELECT jsonb_agg(to_jsonb(r) ORDER BY player_key,game_version) FROM public.player_ratings r),
    'league',(SELECT jsonb_agg(to_jsonb(r) ORDER BY player_key,season) FROM public.player_league_ratings r),
    'results',(SELECT jsonb_agg(to_jsonb(r) ORDER BY id) FROM public.game_results r),
    'ledger',(SELECT jsonb_agg(to_jsonb(r) ORDER BY game_id,player_key) FROM public.league_match_rating_deltas r),
    'sp',(SELECT jsonb_agg(to_jsonb(r) ORDER BY id) FROM public.sp_events r)
  ) INTO v_before;
  v_result := private.recalculate_match_ratings('91f9d892-d087-4794-977d-935ba9c7847a');
  IF v_result->'changes' IS DISTINCT FROM '[]'::jsonb THEN
    RAISE EXCEPTION 'A repeated correction must make zero changes: %',v_result;
  END IF;
  SELECT jsonb_build_object(
    'ratings',(SELECT jsonb_agg(to_jsonb(r) ORDER BY player_key,game_version) FROM public.player_ratings r),
    'league',(SELECT jsonb_agg(to_jsonb(r) ORDER BY player_key,season) FROM public.player_league_ratings r),
    'results',(SELECT jsonb_agg(to_jsonb(r) ORDER BY id) FROM public.game_results r),
    'ledger',(SELECT jsonb_agg(to_jsonb(r) ORDER BY game_id,player_key) FROM public.league_match_rating_deltas r),
    'sp',(SELECT jsonb_agg(to_jsonb(r) ORDER BY id) FROM public.sp_events r)
  ) INTO v_after;
  IF v_after IS DISTINCT FROM v_before THEN RAISE EXCEPTION 'Repeated correction changed ratings, history or SP'; END IF;

  IF has_function_privilege('anon','public.admin_recalculate_match_ratings(uuid,uuid)','EXECUTE')
    OR has_function_privilege('authenticated','public.admin_recalculate_match_ratings(uuid,uuid)','EXECUTE') THEN
    RAISE EXCEPTION 'Recalculation must not be directly callable by browser users';
  END IF;
  BEGIN
    PERFORM public.admin_recalculate_match_ratings('91f9d892-d087-4794-977d-935ba9c7847a',NULL);
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM <> 'Main admins only' THEN RAISE; END IF;
    v_denied:=true;
  END;
  IF NOT v_denied THEN RAISE EXCEPTION 'A missing administrator actor must be rejected'; END IF;
END $$;