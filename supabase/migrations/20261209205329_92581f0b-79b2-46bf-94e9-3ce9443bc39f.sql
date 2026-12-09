-- Exercise a future rename with a temporary wrong identity, then roll back
-- the entire subtransaction so no test name or rating change persists.
DO $$
DECLARE v_actor uuid; v_result jsonb; v_snapshot jsonb; v_after jsonb; v_expected record; v_delta numeric;
BEGIN
  SELECT a.actor_user_id INTO v_actor FROM public.match_audit_log a
  JOIN public.user_roles u ON u.user_id=a.actor_user_id AND u.role='admin'
  WHERE a.game_id='91f9d892-d087-4794-977d-935ba9c7847a' AND a.actor_user_id IS NOT NULL
  ORDER BY a.created_at DESC LIMIT 1;
  IF v_actor IS NULL THEN RAISE EXCEPTION 'The real match correction must have an administrator actor'; END IF;
  SELECT jsonb_build_object(
    'results',(SELECT jsonb_agg(to_jsonb(r) ORDER BY id) FROM public.game_results r WHERE game_id='91f9d892-d087-4794-977d-935ba9c7847a'),
    'league',(SELECT jsonb_agg(to_jsonb(r) ORDER BY player_key,season) FROM public.player_league_ratings r),
    'ratings',(SELECT jsonb_agg(to_jsonb(r) ORDER BY player_key,game_version) FROM public.player_ratings r)
  ) INTO v_snapshot;
  BEGIN
    PERFORM set_config('request.jwt.claim.role','service_role',true);
    v_result := public.admin_rename_match_player(
      '91f9d892-d087-4794-977d-935ba9c7847a','Sethiak98','__recalculation_test_identity__',false,v_actor);
    IF (v_result->>'recalculated')::integer IS DISTINCT FROM 12 THEN
      RAISE EXCEPTION 'Rename must recalculate all four players on all three tracks: %',v_result;
    END IF;
    FOR v_expected IN SELECT * FROM (VALUES
      ('shipitholla',12.80::numeric),('quicheauprout',2.03::numeric),
      ('microsoftpain',-3.13::numeric),('__recalculation_test_identity__',-11.69::numeric)
    ) AS x(player_key,delta) LOOP
      SELECT elo_delta INTO v_delta FROM public.league_match_rating_deltas
      WHERE game_id='91f9d892-d087-4794-977d-935ba9c7847a' AND player_key=v_expected.player_key;
      IF v_delta IS DISTINCT FROM v_expected.delta THEN
        RAISE EXCEPTION 'Rename did not recompute expected rating for %: %',v_expected.player_key,v_delta;
      END IF;
    END LOOP;
    IF private.recalculate_match_ratings('91f9d892-d087-4794-977d-935ba9c7847a')->'changes' <> '[]'::jsonb THEN
      RAISE EXCEPTION 'Renamed match is not repeat-safe';
    END IF;
    RAISE EXCEPTION USING ERRCODE='Z0001', MESSAGE='Successful test rollback';
  EXCEPTION WHEN SQLSTATE 'Z0001' THEN NULL;
  END;
  SELECT jsonb_build_object(
    'results',(SELECT jsonb_agg(to_jsonb(r) ORDER BY id) FROM public.game_results r WHERE game_id='91f9d892-d087-4794-977d-935ba9c7847a'),
    'league',(SELECT jsonb_agg(to_jsonb(r) ORDER BY player_key,season) FROM public.player_league_ratings r),
    'ratings',(SELECT jsonb_agg(to_jsonb(r) ORDER BY player_key,game_version) FROM public.player_ratings r)
  ) INTO v_after;
  IF v_snapshot IS DISTINCT FROM v_after THEN RAISE EXCEPTION 'Rename test must not persist any corrections'; END IF;
END $$;