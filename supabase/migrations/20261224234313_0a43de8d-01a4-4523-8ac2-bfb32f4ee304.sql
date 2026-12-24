CREATE OR REPLACE FUNCTION public.get_league_star_inputs(p_season integer DEFAULT NULL)
RETURNS TABLE(player_key text, season integer, games jsonb)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path=public,pg_temp AS $$
 WITH selected AS MATERIALIZED (
  SELECT d.game_id,d.player_key,d.season,d.won FROM public.league_match_rating_deltas d WHERE p_season IS NULL OR d.season=p_season
 ), rosters AS (
  SELECT game_id,season,array_agg(player_key ORDER BY player_key) AS players FROM selected GROUP BY game_id,season
 )
 SELECT d.player_key,d.season,jsonb_agg(jsonb_build_object(
  'gameId',d.game_id,'startedAt',floor(extract(epoch FROM COALESCE(l.started_at,g.created_at))*1000),
  'won',d.won,'leader',r.leader_name,'opponents',array_remove(ro.players,d.player_key)
 ) ORDER BY g.created_at,g.id)
 FROM selected d JOIN public.games g ON g.id=d.game_id
 JOIN rosters ro ON ro.game_id=d.game_id AND ro.season=d.season
 LEFT JOIN public.active_async_matches l ON l.linked_game_id=d.game_id
 LEFT JOIN LATERAL (SELECT leader_name FROM public.game_results WHERE game_id=d.game_id AND lower(player_name)=d.player_key ORDER BY id LIMIT 1) r ON true
 GROUP BY d.player_key,d.season ORDER BY d.player_key,d.season
$$;
REVOKE ALL ON FUNCTION public.get_league_star_inputs(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_league_star_inputs(integer) TO anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION public.get_achievement_points_ledger(p_season_id integer DEFAULT NULL)
RETURNS TABLE(player_key text, ap bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
 WITH bounds AS (
  SELECT starts_at,ends_at FROM public.sp_seasons WHERE id=p_season_id
 ), template AS MATERIALIZED (
  SELECT a->>'id' AS id, t AS tier
  FROM jsonb_array_elements(public.get_player_achievements_season(NULL,p_season_id)->'achievements') a
  CROSS JOIN LATERAL jsonb_array_elements(a->'tiers') t
  WHERE COALESCE((a->>'is_seasonal')::boolean,false)=(p_season_id IS NOT NULL) AND t ? 'sp_reward'
 ), results AS MATERIALIZED (
  SELECT lower(trim(r.player_name)) AS key,r.id,r.game_id,r.leader_name,r.placement,r.points,g.created_at,
   g.board_version,g.has_rise_of_ix,g.has_immortality,g.has_epic_mode
  FROM public.game_results r JOIN public.games g ON g.id=r.game_id
  WHERE r.player_name IS NOT NULL AND (p_season_id IS NULL OR EXISTS(SELECT 1 FROM bounds b WHERE g.created_at>=b.starts_at AND g.created_at<b.ends_at))
 ), volume AS (
  SELECT key,count(*) AS games,count(*) FILTER(WHERE board_version='base') AS base,
   count(*) FILTER(WHERE has_rise_of_ix) AS ix,count(*) FILTER(WHERE board_version='uprising') AS upr,
   count(*) FILTER(WHERE has_immortality) AS immo,count(*) FILTER(WHERE has_epic_mode) AS epic,
   count(*) FILTER(WHERE placement=1 AND points>=15) AS vp15 FROM results GROUP BY key
 ), leader_counts AS MATERIALIZED (
  SELECT key,leader_name,count(*) AS played,count(*) FILTER(WHERE placement=1) AS won FROM results GROUP BY key,leader_name
 ), opponent_counts AS (
  SELECT r.key,lower(trim(o.player_name)) AS opponent,count(*) AS n
  FROM results r JOIN public.game_results o ON o.game_id=r.game_id AND o.id<>r.id AND lower(trim(o.player_name))<>r.key
  GROUP BY r.key,lower(trim(o.player_name))
 ), opponent_rank AS (
  SELECT *,row_number() OVER(PARTITION BY key ORDER BY n DESC,opponent) AS rn FROM opponent_counts
 ), social AS (
  SELECT key,count(*) AS opponents,sum(n) FILTER(WHERE rn<=3) AS rivals FROM opponent_rank GROUP BY key
 ), ordered AS (
  SELECT key,placement,row_number() OVER(PARTITION BY key ORDER BY created_at,game_id) AS rn FROM results
 ), streak_rows AS (
  SELECT key,'wins' AS kind,rn-row_number() OVER(PARTITION BY key ORDER BY rn) AS grp FROM ordered WHERE placement=1
  UNION ALL SELECT key,'top2',rn-row_number() OVER(PARTITION BY key ORDER BY rn) FROM ordered WHERE placement<=2
 ), streak_lengths AS (
  SELECT key,kind,grp,count(*) AS n FROM streak_rows GROUP BY key,kind,grp
 ), streaks AS (
  SELECT key,max(n) FILTER(WHERE kind='wins') AS wins,max(n) FILTER(WHERE kind='top2') AS top2 FROM streak_lengths GROUP BY key
 ), events AS (
  SELECT lower(trim(e.player_key)) AS key,
   count(*) FILTER(WHERE action_type='daily_check_in' AND (p_season_id IS NULL OR EXISTS(SELECT 1 FROM bounds b WHERE e.created_at>=b.starts_at AND e.created_at<b.ends_at))) AS checkins,
   count(DISTINCT ref_tournament_num) FILTER(WHERE action_type='tournament_semifinals_reached') AS semis,
   count(DISTINCT ref_tournament_num) FILTER(WHERE action_type='tournament_grand_finals_reached') AS finals,
   count(DISTINCT ref_tournament_num) FILTER(WHERE action_type='tournament_grand_finals_won') AS titles
  FROM public.sp_events e WHERE e.player_key IS NOT NULL GROUP BY lower(trim(e.player_key))
 ), tournaments AS (
  SELECT lower(trim(player_name)) AS key,count(DISTINCT tournament_num) AS entered FROM public.tournament_matches WHERE player_name IS NOT NULL GROUP BY lower(trim(player_name))
 ), keys AS (
  SELECT key FROM volume UNION SELECT key FROM events UNION SELECT key FROM tournaments
 ), metrics AS (
  SELECT k.key,jsonb_build_object(
   'vol_games_lifetime',COALESCE(v.games,0),'vol_games',COALESCE(v.games,0),
   'mode_base_games',COALESCE(v.base,0),'mode_ix_games',COALESCE(v.ix,0),'mode_upr_games',COALESCE(v.upr,0),
   'mode_immo',COALESCE(v.immo,0),'mode_epic',COALESCE(v.epic,0),'vp_score_15',COALESCE(v.vp15,0),
   'soc_opponents',COALESCE(s.opponents,0),'soc_rivals',COALESCE(s.rivals,0),
   'sp_checkins',COALESCE(e.checkins,0),'streak_wins',COALESCE(st.wins,0),'streak_top2',COALESCE(st.top2,0),
   'tourney_enter',COALESCE(t.entered,0),'tourney_champ',COALESCE(e.titles,0)
  ) AS values,e.semis,e.finals
  FROM keys k LEFT JOIN volume v ON v.key=k.key LEFT JOIN social s ON s.key=k.key
  LEFT JOIN events e ON e.key=k.key LEFT JOIN streaks st ON st.key=k.key LEFT JOIN tournaments t ON t.key=k.key
 ), scores AS (
  SELECT m.key,sum(CASE WHEN
   CASE
    WHEN regexp_replace(t.id,'_season$','') IN ('base_play','ix_play','upr_play','base_win','ix_win','upr_win') THEN
     (SELECT count(*) FROM leader_counts lc WHERE lc.key=m.key
       AND lc.leader_name IN (SELECT jsonb_array_elements_text(t.tier->'missing_items'))
       AND CASE WHEN t.id LIKE '%_win%' THEN lc.won ELSE lc.played END >= split_part(t.tier->>'req',' ',1)::integer
     ) >= (t.tier->>'target')::integer
    WHEN t.id='tourney_stage' THEN
     CASE WHEN t.tier->>'tier'='Silver' THEN GREATEST(COALESCE(m.semis,0),COALESCE(m.finals,0)) ELSE COALESCE(m.finals,0) END >= (t.tier->>'target')::integer
    ELSE COALESCE((m.values->>regexp_replace(t.id,'_season$',''))::bigint,0)>=(t.tier->>'target')::integer
   END THEN (t.tier->>'sp_reward')::bigint ELSE 0 END)::bigint AS total
  FROM metrics m CROSS JOIN template t GROUP BY m.key
 ) SELECT key,total FROM scores WHERE total>0 ORDER BY key
$$;
REVOKE ALL ON FUNCTION public.get_achievement_points_ledger(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_achievement_points_ledger(integer) TO anon,authenticated,service_role;