CREATE OR REPLACE FUNCTION public.get_achievement_points_summary(p_season_id integer DEFAULT NULL) RETURNS jsonb
LANGUAGE sql STABLE SECURITY INVOKER SET search_path=public,pg_temp AS $$
 SELECT COALESCE(jsonb_agg(jsonb_build_object('player_key',player_key,'ap',ap) ORDER BY player_key),'[]'::jsonb) FROM public.get_achievement_points_ledger(p_season_id)
$$;
REVOKE ALL ON FUNCTION public.get_achievement_points_summary(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_achievement_points_summary(integer) TO anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION public.get_league_star_summary(p_season integer DEFAULT NULL) RETURNS jsonb
LANGUAGE sql STABLE SECURITY INVOKER SET search_path=public,pg_temp AS $$
 WITH selected AS MATERIALIZED (
  SELECT d.game_id,d.player_key,d.season,d.won,COALESCE(l.started_at,g.created_at) AS played_at,r.leader_name
  FROM public.league_match_rating_deltas d JOIN public.games g ON g.id=d.game_id
  LEFT JOIN public.active_async_matches l ON l.linked_game_id=d.game_id
  LEFT JOIN LATERAL (SELECT leader_name FROM public.game_results WHERE game_id=d.game_id AND lower(player_name)=d.player_key ORDER BY id LIMIT 1)r ON true
  WHERE p_season IS NULL OR d.season=p_season
 ), keys AS (SELECT DISTINCT player_key,season FROM selected),
 format_counts AS (
  SELECT d.player_key,d.season,f.id,count(*) AS plays,count(*) FILTER(WHERE d.won) AS wins
  FROM selected d JOIN LATERAL (
   SELECT id FROM public.league_presets WHERE d.played_at>=start_date AND d.played_at<end_date AND substring(name from '(?i)^Season\s+(\d+)\y')::integer=d.season ORDER BY start_date DESC,id DESC LIMIT 1
  ) f ON true GROUP BY d.player_key,d.season,f.id
 ), formats AS (SELECT player_key,season,jsonb_agg(jsonb_build_object('id',id,'plays',plays,'wins',wins) ORDER BY id) AS counts FROM format_counts GROUP BY player_key,season),
 leader_counts AS (SELECT player_key,season,leader_name,count(*) AS plays,count(*) FILTER(WHERE won) AS wins FROM selected WHERE leader_name IS NOT NULL GROUP BY player_key,season,leader_name),
 leaders AS (SELECT player_key,season,jsonb_agg(jsonb_build_object('name',leader_name,'plays',plays,'wins',wins) ORDER BY leader_name) AS counts FROM leader_counts GROUP BY player_key,season),
 opponent_counts AS (
  SELECT d.player_key,d.season,o.player_key AS opponent,count(*) AS n FROM selected d JOIN selected o ON o.game_id=d.game_id AND o.season=d.season AND o.player_key<>d.player_key GROUP BY d.player_key,d.season,o.player_key
 ), opponent_rank AS (SELECT *,row_number() OVER(PARTITION BY player_key,season ORDER BY n DESC,opponent) AS rn FROM opponent_counts),
 social AS (SELECT player_key,season,count(*) AS opponents,sum(n) FILTER(WHERE rn<=3) AS rivals FROM opponent_rank GROUP BY player_key,season),
 days AS (SELECT DISTINCT player_key,season,(played_at AT TIME ZONE 'UTC')::date AS day FROM selected WHERE played_at<=now()),
 islands AS (SELECT *,day-row_number() OVER(PARTITION BY player_key,season ORDER BY day)::integer AS grp FROM days),
 runs AS (SELECT player_key,season,grp,count(*) AS n FROM islands GROUP BY player_key,season,grp),
 daily AS (SELECT player_key,season,sum(n) AS days,max(n) AS streak FROM runs GROUP BY player_key,season)
 SELECT COALESCE(jsonb_agg(jsonb_build_object('player_key',k.player_key,'season',k.season,
  'formats',COALESCE(f.counts,'[]'::jsonb),'leaders',COALESCE(l.counts,'[]'::jsonb),
  'opponents',COALESCE(s.opponents,0),'rivals',COALESCE(s.rivals,0),'days',COALESCE(d.days,0),'streak',COALESCE(d.streak,0)
 ) ORDER BY k.player_key,k.season),'[]'::jsonb)
 FROM keys k LEFT JOIN formats f USING(player_key,season) LEFT JOIN leaders l USING(player_key,season) LEFT JOIN social s USING(player_key,season) LEFT JOIN daily d USING(player_key,season)
$$;
REVOKE ALL ON FUNCTION public.get_league_star_summary(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_league_star_summary(integer) TO anon,authenticated,service_role;
DROP FUNCTION public.get_league_star_inputs(integer);
