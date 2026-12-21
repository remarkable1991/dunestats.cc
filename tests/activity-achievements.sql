-- Read-only regression checks; every row must pass.
WITH payload AS (
 SELECT public.get_player_achievements_season('shipitholla',1)->'achievements' AS items
), tracks AS (
 SELECT e FROM payload,jsonb_array_elements(items) e
), expected(id,targets) AS (VALUES
 ('league_active_days','[10,25,50,100]'::jsonb),('league_active_days_season','[3,10,25,45]'::jsonb),
 ('league_daily_streak','[3,7,14,28]'::jsonb),('league_daily_streak_season','[3,7,14,21]'::jsonb),
 ('league_unique_formats','[2,4,6,8]'::jsonb),('league_unique_formats_season','[1,2,3,4]'::jsonb),
 ('league_format_specialist','[10,25,50,100]'::jsonb),('league_format_specialist_season','[5,10,20,35]'::jsonb),
 ('async_lobbies','[2,5,15,30]'::jsonb),('async_lobbies_season','[1,3,6,10]'::jsonb),
 ('async_weeks','[2,5,10,15]'::jsonb),('async_weeks_season','[1,3,6,10]'::jsonb)
), league_days AS (
 SELECT DISTINCT (COALESCE(l.started_at,g.created_at) AT TIME ZONE 'UTC')::date AS day
 FROM public.league_match_rating_deltas d JOIN public.games g ON g.id=d.game_id
 LEFT JOIN LATERAL (SELECT started_at FROM public.active_async_matches WHERE linked_game_id=g.id ORDER BY started_at ASC NULLS LAST,id LIMIT 1)l ON true
 JOIN public.sp_seasons s ON s.id=1
 WHERE d.player_key='shipitholla' AND d.season=1 AND COALESCE(l.started_at,g.created_at)>=s.starts_at AND COALESCE(l.started_at,g.created_at)<s.ends_at AND COALESCE(l.started_at,g.created_at)<=now()
), islands AS (
 SELECT day-(row_number() OVER (ORDER BY day))::integer AS grp FROM league_days
), streaks AS (SELECT count(*) AS n FROM islands GROUP BY grp)
SELECT id AS test,COALESCE((SELECT jsonb_agg(t->'target' ORDER BY ord) FROM tracks,jsonb_array_elements(e->'tiers') WITH ORDINALITY x(t,ord) WHERE e->>'id'=expected.id)=targets,false) AS passed FROM expected
UNION ALL SELECT '48 tracks',jsonb_array_length(items)=48 FROM payload
UNION ALL SELECT 'new tracks do not promise SP',NOT EXISTS(SELECT 1 FROM tracks WHERE e->>'id' IN (SELECT id FROM expected) AND EXISTS(SELECT 1 FROM jsonb_array_elements(e->'tiers')t WHERE t ? 'sp_reward'))
UNION ALL SELECT 'empty player has zero progress',NOT EXISTS(SELECT 1 FROM jsonb_array_elements(public.get_player_achievements_season('__achievement_empty_test__',1)->'achievements')e WHERE e->>'id' IN (SELECT id FROM expected) AND (e->>'current')::integer<>0)
UNION ALL SELECT 'season daily days match source', (SELECT (e->'tiers'->3->>'current')::integer FROM tracks WHERE e->>'id'='league_active_days_season')=LEAST((SELECT count(*) FROM league_days),45)
UNION ALL SELECT 'season best streak matches source', (SELECT (e->'tiers'->3->>'current')::integer FROM tracks WHERE e->>'id'='league_daily_streak_season')=LEAST(COALESCE((SELECT max(n) FROM streaks),0),21)
UNION ALL SELECT 'lifetime endpoint includes additions',jsonb_array_length(public.get_player_achievements('shipitholla')->'achievements')=48;