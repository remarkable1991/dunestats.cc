-- Regression tests: run with a privileged migration runner. All fixture writes roll back.
-- Exercise writes in a subtransaction that is always rolled back.
DO $$
DECLARE event_id uuid; key_a text := '__sp_sync_test_'||gen_random_uuid()::text; key_b text := key_a||'_moved'; s0 integer; s1 integer; actual integer; lifetime_before numeric; snapshot_before jsonb;
BEGIN
  SELECT sum(lifetime_sp) INTO lifetime_before FROM public.player_sp;
  SELECT jsonb_agg(to_jsonb(p) ORDER BY player_key) INTO snapshot_before FROM public.player_sp p;
  SELECT id INTO STRICT s0 FROM public.sp_seasons WHERE id=0;
  SELECT id INTO STRICT s1 FROM public.sp_seasons WHERE id=1;
  BEGIN
    INSERT INTO public.sp_events(player_key,action_type,amount,is_legacy,season_id) VALUES(key_a,'match_start_base',50,false,s1) RETURNING id INTO event_id;
    SELECT seasonal_sp INTO actual FROM public.player_season_sp WHERE player_key=key_a AND season_id=s1;
    IF actual IS DISTINCT FROM 50 THEN RAISE EXCEPTION 'Bot insert: expected 50, got %',actual; END IF;
    -- Existing site award code performs this additional increment.
    INSERT INTO public.player_season_sp(player_key,season_id,seasonal_sp) VALUES(key_a,s1,50) ON CONFLICT(player_key,season_id) DO UPDATE SET seasonal_sp=player_season_sp.seasonal_sp+50;
    SELECT seasonal_sp INTO actual FROM public.player_season_sp WHERE player_key=key_a AND season_id=s1;
    IF actual IS DISTINCT FROM 50 THEN RAISE EXCEPTION 'Duplicate site write: expected 50, got %',actual; END IF;
    UPDATE public.sp_events SET amount=100 WHERE id=event_id;
    SELECT seasonal_sp INTO actual FROM public.player_season_sp WHERE player_key=key_a AND season_id=s1;
    IF actual IS DISTINCT FROM 100 THEN RAISE EXCEPTION 'Amount correction: expected 100, got %',actual; END IF;
    UPDATE public.sp_events SET player_key=key_b,season_id=s0 WHERE id=event_id;
    IF (SELECT seasonal_sp FROM public.player_season_sp WHERE player_key=key_a AND season_id=s1) IS DISTINCT FROM 0 OR (SELECT seasonal_sp FROM public.player_season_sp WHERE player_key=key_b AND season_id=s0) IS DISTINCT FROM 100 THEN RAISE EXCEPTION 'Player/season move failed'; END IF;
    UPDATE public.sp_events SET is_legacy=true WHERE id=event_id;
    IF (SELECT seasonal_sp FROM public.player_season_sp WHERE player_key=key_b AND season_id=s0) IS DISTINCT FROM 0 THEN RAISE EXCEPTION 'Legacy exclusion failed'; END IF;
    UPDATE public.sp_events SET is_legacy=false WHERE id=event_id;
    DELETE FROM public.sp_events WHERE id=event_id;
    UPDATE public.player_season_sp SET seasonal_sp=greatest(0,seasonal_sp-100) WHERE player_key=key_b AND season_id=s0;
    IF (SELECT seasonal_sp FROM public.player_season_sp WHERE player_key=key_b AND season_id=s0) IS DISTINCT FROM 0 THEN RAISE EXCEPTION 'Deletion/reversal failed'; END IF;
    PERFORM public.sp_award(key_a,'match_participation',20,now());
    SELECT seasonal_sp INTO actual FROM public.player_season_sp WHERE player_key=key_a AND season_id=public.sp_season_for(now());
    IF actual IS DISTINCT FROM 20 THEN RAISE EXCEPTION 'Site sp_award double count: expected 20, got %',actual; END IF;
    RAISE EXCEPTION USING ERRCODE='ZX001', MESSAGE='rollback successful SP sync tests';
  EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL;
  END;
  IF snapshot_before IS DISTINCT FROM (SELECT jsonb_agg(to_jsonb(p) ORDER BY player_key) FROM public.player_sp p) OR lifetime_before IS DISTINCT FROM (SELECT sum(lifetime_sp) FROM public.player_sp) THEN RAISE EXCEPTION 'Tests changed official player totals'; END IF;
  IF EXISTS(SELECT 1 FROM public.sp_events WHERE player_key IN(key_a,key_b)) OR EXISTS(SELECT 1 FROM public.player_season_sp WHERE player_key IN(key_a,key_b)) THEN RAISE EXCEPTION 'Test fixtures not rolled back'; END IF;
  IF EXISTS(SELECT 1 FROM public.player_season_sp s WHERE s.season_id>=0 AND s.seasonal_sp IS DISTINCT FROM (SELECT coalesce(sum(e.amount),0) FROM public.sp_events e WHERE e.player_key=s.player_key AND e.season_id=s.season_id AND NOT e.is_legacy)) THEN RAISE EXCEPTION 'Seasonal backfill verification failed'; END IF;
END;
$$;