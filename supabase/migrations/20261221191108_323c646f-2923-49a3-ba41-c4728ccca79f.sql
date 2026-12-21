CREATE OR REPLACE FUNCTION public.build_activity_achievement(p_id text,p_title text,p_category text,p_tag text,p_unit text,p_count integer,p_targets integer[],p_seasonal boolean) RETURNS jsonb LANGUAGE plpgsql IMMUTABLE SET search_path=public,pg_temp AS $$
DECLARE v_tiers jsonb:='[]'; v_names text[]:=ARRAY['Bronze','Silver','Gold','Platinum']; v_next integer:=4; i integer; v_desc text;
BEGIN
 FOR i IN 1..4 LOOP
  v_desc:=format('%s %s%s.',p_targets[i],p_unit,CASE WHEN p_seasonal THEN ' this season' ELSE ' across all time' END);
  v_tiers:=v_tiers||jsonb_build_array(jsonb_build_object('tier',v_names[i],'target',p_targets[i],'current',LEAST(p_count,p_targets[i]),'is_unlocked',p_count>=p_targets[i],'req',format('%s %s',p_targets[i],p_unit),'description',v_desc,'missing_items','[]'::jsonb));
 END LOOP;
 FOR i IN 1..4 LOOP IF p_count<p_targets[i] THEN v_next:=i; EXIT; END IF; END LOOP;
 RETURN jsonb_build_object('id',p_id,'title',p_title,'category',p_category,'tags',jsonb_build_array(p_tag),'rarity','Common','is_seasonal',p_seasonal,'tier',v_names[v_next],'target',p_targets[v_next],'current',LEAST(p_count,p_targets[v_next]),'is_unlocked',p_count>=p_targets[1],'description',v_tiers->(v_next-1)->>'description','missing_items','[]'::jsonb,'tiers',v_tiers);
END $$;
REVOKE ALL ON FUNCTION public.build_activity_achievement(text,text,text,text,text,integer,integer[],boolean) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.get_activity_achievements(p_player_key text,p_season_id integer) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE v_key text:=lower(trim(p_player_key)); v_start timestamptz; v_end timestamptz; v_output jsonb:='[]'; v_scope integer; v_seasonal boolean; v_days integer; v_streak integer; v_formats integer; v_specialist integer; v_async integer; v_weeks integer; v_suffix text; v_prefix text; v_category text;
BEGIN
 SELECT starts_at,ends_at INTO v_start,v_end FROM public.sp_seasons WHERE id=COALESCE(p_season_id,public.sp_season_for(now()),1);
 FOR v_scope IN 0..1 LOOP
  v_seasonal:=v_scope=1;
  WITH league_games AS (
   SELECT DISTINCT d.game_id, COALESCE(l.started_at,g.created_at) AS played_at
   FROM public.league_match_rating_deltas d JOIN public.games g ON g.id=d.game_id
   LEFT JOIN LATERAL (SELECT started_at FROM public.active_async_matches WHERE linked_game_id=g.id ORDER BY started_at ASC NULLS LAST,id LIMIT 1) l ON true
   WHERE d.player_key=v_key AND (NOT v_seasonal OR d.season=COALESCE(p_season_id,public.sp_season_for(now()),1))
  ), eligible AS (
   SELECT * FROM league_games WHERE played_at<=now() AND (NOT v_seasonal OR (played_at>=v_start AND played_at<v_end))
  ), days AS (SELECT DISTINCT (played_at AT TIME ZONE 'UTC')::date AS day FROM eligible),
  islands AS (SELECT day,day-(row_number() OVER (ORDER BY day))::integer AS grp FROM days),
  streaks AS (SELECT count(*) AS n FROM islands GROUP BY grp),
  format_counts AS (
   SELECT f.id,count(*) AS n FROM eligible e JOIN LATERAL (
    SELECT id FROM public.league_presets WHERE e.played_at>=start_date AND e.played_at<end_date ORDER BY start_date DESC,id DESC LIMIT 1
   ) f ON true GROUP BY f.id
  )
  SELECT (SELECT count(*) FROM days),COALESCE((SELECT max(n) FROM streaks),0),(SELECT count(*) FROM format_counts),COALESCE((SELECT max(n) FROM format_counts),0)
  INTO v_days,v_streak,v_formats,v_specialist;

  WITH async_lobbies AS (
   SELECT l.id,COALESCE(l.started_at,min(e.created_at)) AS played_at
   FROM public.sp_events e JOIN public.active_async_matches l ON l.id::text=e.metadata->>'match_id'
   WHERE e.player_key=v_key AND e.action_type='match_start_base' AND l.mode='async' AND l.status IN ('started','completed')
   GROUP BY l.id,l.started_at
  ), eligible AS (
   SELECT * FROM async_lobbies WHERE played_at<=now() AND (NOT v_seasonal OR (played_at>=v_start AND played_at<v_end))
  ) SELECT count(*),count(DISTINCT date_trunc('week',played_at AT TIME ZONE 'UTC')) INTO v_async,v_weeks FROM eligible;
  v_suffix:=CASE WHEN v_seasonal THEN '_season' ELSE '' END;
  v_prefix:=CASE WHEN v_seasonal THEN 'Season ' ELSE '' END;
  v_category:=CASE WHEN v_seasonal THEN 'Seasonal Mastery' ELSE 'League & Async' END;
  v_output:=v_output||jsonb_build_array(
   public.build_activity_achievement('league_active_days'||v_suffix,v_prefix||'Daily Warrior',v_category,'Daily Play','distinct UTC days with a rated League game',v_days,CASE WHEN v_seasonal THEN ARRAY[3,10,25,45] ELSE ARRAY[10,25,50,100] END,v_seasonal),
   public.build_activity_achievement('league_daily_streak'||v_suffix,CASE WHEN v_seasonal THEN 'Season Daily Streak' ELSE 'Iron Discipline' END,v_category,'Daily Play','consecutive UTC days with a rated League game',v_streak,CASE WHEN v_seasonal THEN ARRAY[3,7,14,21] ELSE ARRAY[3,7,14,28] END,v_seasonal),
   public.build_activity_achievement('league_unique_formats'||v_suffix,v_prefix||'Format Explorer',v_category,'League Formats','distinct League formats played (assigned by game start time)',v_formats,CASE WHEN v_seasonal THEN ARRAY[1,2,3,4] ELSE ARRAY[2,4,6,8] END,v_seasonal),
   public.build_activity_achievement('league_format_specialist'||v_suffix,v_prefix||'Format Specialist',v_category,'League Formats','rated League games in a single format',v_specialist,CASE WHEN v_seasonal THEN ARRAY[5,10,20,35] ELSE ARRAY[10,25,50,100] END,v_seasonal),
   public.build_activity_achievement('async_lobbies'||v_suffix,v_prefix||'Async Tactician',v_category,'Async Play','async lobbies started (cancelled lobbies excluded)',v_async,CASE WHEN v_seasonal THEN ARRAY[1,3,6,10] ELSE ARRAY[2,5,15,30] END,v_seasonal),
   public.build_activity_achievement('async_weeks'||v_suffix,v_prefix||'Async Regular',v_category,'Async Play','distinct UTC Monday-based weeks with an async lobby started',v_weeks,CASE WHEN v_seasonal THEN ARRAY[1,3,6,10] ELSE ARRAY[2,5,10,15] END,v_seasonal)
  );
 END LOOP;
 RETURN v_output;
END $$;
REVOKE ALL ON FUNCTION public.get_activity_achievements(text,integer) FROM PUBLIC,anon,authenticated;

DO $$ DECLARE v_def text; v_marker text:='    SELECT count(*) INTO v_rare_badges_earned FROM jsonb_array_elements(v_achievements)'; v_before jsonb; v_after jsonb; v_old jsonb; v_sp numeric; v_sp_after numeric; v_t jsonb;
BEGIN
 SELECT public.get_player_achievements_season('shipitholla',1)->'achievements' INTO v_before;
 SELECT sum(amount) INTO v_sp FROM public.sp_events;
 v_def:=pg_get_functiondef('public.get_player_achievements_season(text,integer)'::regprocedure);
 IF strpos(v_def,v_marker)=0 THEN RAISE EXCEPTION 'Expected achievement insertion point not found'; END IF;
 IF strpos(v_def,'get_activity_achievements')>0 THEN RAISE EXCEPTION 'Activity achievements already appended'; END IF;
 v_def:=replace(v_def,v_marker,'    v_achievements := v_achievements || public.get_activity_achievements(p_player_key, p_season_id);'||chr(10)||v_marker);
 EXECUTE v_def;
 SELECT public.get_player_achievements_season('shipitholla',1)->'achievements' INTO v_after;
 SELECT jsonb_agg(e ORDER BY ord) INTO v_old FROM jsonb_array_elements(v_after) WITH ORDINALITY t(e,ord) WHERE ord<=jsonb_array_length(v_before);
 IF v_old IS DISTINCT FROM v_before OR jsonb_array_length(v_after)<>jsonb_array_length(v_before)+12 THEN RAISE EXCEPTION 'Existing achievement preservation failed'; END IF;
 SELECT sum(amount) INTO v_sp_after FROM public.sp_events;
 IF v_sp IS DISTINCT FROM v_sp_after THEN RAISE EXCEPTION 'SP changed'; END IF;
 v_t:=public.build_activity_achievement('test','Test','Test','Test','days',7,ARRAY[3,7,14,21],true);
 IF v_t->>'tier'<>'Gold' OR (v_t->'tiers'->1->>'is_unlocked')::boolean IS DISTINCT FROM true OR (v_t->'tiers'->2->>'is_unlocked')::boolean IS DISTINCT FROM false THEN RAISE EXCEPTION 'Next tier test failed'; END IF;
END $$;