-- Read-only source checks for async counting and format assignment.
WITH async_lobbies AS (
 SELECT l.id,COALESCE(l.started_at,min(e.created_at)) AS played_at
 FROM public.sp_events e JOIN public.active_async_matches l ON l.id::text=e.metadata->>'match_id'
 WHERE e.player_key='riven' AND e.action_type='match_start_base' AND l.mode='async' AND l.status IN ('started','completed')
 GROUP BY l.id,l.started_at
), eligible AS (
 SELECT a.* FROM async_lobbies a JOIN public.sp_seasons s ON s.id=1 WHERE played_at>=s.starts_at AND played_at<s.ends_at AND played_at<=now()
), async_tracks AS (
 SELECT e FROM jsonb_array_elements(public.get_player_achievements_season('riven',1)->'achievements')e
), format_counts AS (
 SELECT f.id,count(DISTINCT d.game_id) AS n
 FROM public.league_match_rating_deltas d JOIN public.games g ON g.id=d.game_id
 LEFT JOIN LATERAL (SELECT started_at FROM public.active_async_matches WHERE linked_game_id=g.id ORDER BY started_at ASC NULLS LAST,id LIMIT 1)l ON true
 JOIN public.sp_seasons s ON s.id=1
 JOIN LATERAL (SELECT id FROM public.league_presets WHERE COALESCE(l.started_at,g.created_at)>=start_date AND COALESCE(l.started_at,g.created_at)<end_date ORDER BY start_date DESC,id DESC LIMIT 1)f ON true
 WHERE d.player_key='shipitholla' AND d.season=1 AND COALESCE(l.started_at,g.created_at)>=s.starts_at AND COALESCE(l.started_at,g.created_at)<s.ends_at AND COALESCE(l.started_at,g.created_at)<=now()
 GROUP BY f.id
), format_tracks AS (
 SELECT e FROM jsonb_array_elements(public.get_player_achievements_season('shipitholla',1)->'achievements')e
)
SELECT 'season async lobbies match source' AS test,(SELECT (e->'tiers'->3->>'current')::integer FROM async_tracks WHERE e->>'id'='async_lobbies_season')=LEAST((SELECT count(*) FROM eligible),10) AS passed
UNION ALL SELECT 'season async weeks match source',(SELECT (e->'tiers'->3->>'current')::integer FROM async_tracks WHERE e->>'id'='async_weeks_season')=LEAST((SELECT count(DISTINCT date_trunc('week',played_at AT TIME ZONE 'UTC')) FROM eligible),10)
UNION ALL SELECT 'season unique formats match source',(SELECT (e->'tiers'->3->>'current')::integer FROM format_tracks WHERE e->>'id'='league_unique_formats_season')=LEAST((SELECT count(*) FROM format_counts),4)
UNION ALL SELECT 'season format specialist matches source',(SELECT (e->'tiers'->3->>'current')::integer FROM format_tracks WHERE e->>'id'='league_format_specialist_season')=LEAST(COALESCE((SELECT max(n) FROM format_counts),0),35);