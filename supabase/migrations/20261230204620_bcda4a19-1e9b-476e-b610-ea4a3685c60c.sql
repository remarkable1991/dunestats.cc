CREATE OR REPLACE FUNCTION private.achievement_results(p_season_id integer)
RETURNS TABLE(key text, id uuid, game_id uuid, leader_name text, placement integer, points integer, created_at timestamptz, board_version text, has_rise_of_ix boolean, has_immortality boolean, has_epic_mode boolean, legacy boolean)
LANGUAGE sql STABLE SET search_path=public,pg_temp AS $$
 SELECT lower(trim(r.player_name)), r.id, r.game_id, r.leader_name, r.placement, r.points, g.created_at,
  g.board_version, g.has_rise_of_ix, g.has_immortality, g.has_epic_mode, g.source='csv_seed'
 FROM public.game_results r JOIN public.games g ON g.id=r.game_id
 WHERE r.player_name IS NOT NULL
  AND (p_season_id IS NULL OR EXISTS (SELECT 1 FROM public.sp_seasons b WHERE b.id=p_season_id AND g.created_at>=b.starts_at AND g.created_at<b.ends_at))
$$;
REVOKE ALL ON FUNCTION private.achievement_results(integer) FROM PUBLIC;

-- One row per progress step: the player's value for the achievement's metric right after the event at "at".
-- A tier is reached at the earliest row whose value meets its target. "tier" is set only where tiers measure different things.
CREATE OR REPLACE FUNCTION private.achievement_unlock_series(p_metric text, p_season_id integer, p_template jsonb)
RETURNS TABLE(key text, tier text, at timestamptz, value bigint, legacy boolean)
LANGUAGE plpgsql STABLE SET search_path=public,pg_temp AS $$
#variable_conflict use_column
DECLARE v_seasonal boolean := p_season_id IS NOT NULL; v_start timestamptz; v_end timestamptz;
BEGIN
 SELECT b.starts_at, b.ends_at INTO v_start, v_end FROM public.sp_seasons b WHERE b.id=p_season_id;

 IF p_metric IN ('vol_games','vol_games_lifetime','mode_base_games','mode_ix_games','mode_upr_games','mode_immo','mode_epic','vp_score_15') THEN
  RETURN QUERY SELECT r.key, NULL::text, r.created_at,
    row_number() OVER (PARTITION BY r.key ORDER BY r.created_at, r.game_id, r.id), r.legacy
   FROM private.achievement_results(p_season_id) r
   WHERE CASE p_metric WHEN 'mode_base_games' THEN r.board_version='base' WHEN 'mode_ix_games' THEN r.has_rise_of_ix
    WHEN 'mode_upr_games' THEN r.board_version='uprising' WHEN 'mode_immo' THEN r.has_immortality
    WHEN 'mode_epic' THEN r.has_epic_mode WHEN 'vp_score_15' THEN r.placement=1 AND r.points>=15 ELSE true END;

 ELSIF p_metric IN ('soc_opponents','soc_rivals') THEN
  -- Rivals: the sum of the three highest per-opponent counts grows by one whenever an opponent is among
  -- the first three to reach a given number of shared games.
  RETURN QUERY WITH r AS MATERIALIZED (SELECT * FROM private.achievement_results(p_season_id)),
  pairs AS (SELECT r.key, lower(trim(o.player_name)) AS opp, r.created_at, r.game_id, r.legacy, o.id AS oid
   FROM r JOIN public.game_results o ON o.game_id=r.game_id AND o.id<>r.id AND lower(trim(o.player_name))<>r.key),
  ev AS (SELECT p.*, row_number() OVER (PARTITION BY p.key,p.opp ORDER BY p.created_at,p.game_id,p.oid) AS lvl FROM pairs p),
  pick AS (SELECT e.*, row_number() OVER (PARTITION BY e.key,e.lvl ORDER BY e.created_at,e.game_id,e.opp) AS rk FROM ev e)
  SELECT k.key, NULL::text, k.created_at,
   row_number() OVER (PARTITION BY k.key ORDER BY k.created_at,k.game_id,k.opp,k.lvl), k.legacy
  FROM pick k WHERE CASE WHEN p_metric='soc_opponents' THEN k.lvl=1 ELSE k.rk<=3 END;

 ELSIF p_metric='sp_checkins' THEN
  RETURN QUERY SELECT lower(trim(e.player_key)), NULL::text, e.created_at,
    row_number() OVER (PARTITION BY lower(trim(e.player_key)) ORDER BY e.created_at, e.id), COALESCE(e.is_legacy,false)
   FROM public.sp_events e
   WHERE e.player_key IS NOT NULL AND e.action_type='daily_check_in'
    AND (NOT v_seasonal OR (e.created_at>=v_start AND e.created_at<v_end));

 ELSIF p_metric IN ('streak_wins','streak_top2') THEN
  RETURN QUERY WITH o AS (SELECT r.key, r.placement, r.created_at, r.legacy,
    row_number() OVER (PARTITION BY r.key ORDER BY r.created_at, r.game_id) AS rn FROM private.achievement_results(p_season_id) r),
  h AS (SELECT o.*, o.rn - row_number() OVER (PARTITION BY o.key ORDER BY o.rn) AS grp FROM o
   WHERE CASE WHEN p_metric='streak_wins' THEN o.placement=1 ELSE o.placement<=2 END)
  SELECT h.key, NULL::text, h.created_at, row_number() OVER (PARTITION BY h.key, h.grp ORDER BY h.rn), h.legacy FROM h;

 ELSIF p_metric='tourney_enter' THEN
  RETURN QUERY SELECT t.key, NULL::text, t.at, row_number() OVER (PARTITION BY t.key ORDER BY t.at, t.n), false
   FROM (SELECT lower(trim(m.player_name)) AS key, m.tournament_num AS n, min(m.created_at) AS at
    FROM public.tournament_matches m WHERE m.player_name IS NOT NULL GROUP BY 1,2) t;

 ELSIF p_metric IN ('tourney_champ','tourney_stage') THEN
  RETURN QUERY WITH e AS (SELECT lower(trim(s.player_key)) AS key, s.action_type, s.ref_tournament_num AS n,
    min(s.created_at) AS at, bool_or(COALESCE(s.is_legacy,false)) AS legacy
   FROM public.sp_events s
   WHERE s.player_key IS NOT NULL AND s.ref_tournament_num IS NOT NULL
    AND s.action_type IN ('tournament_semifinals_reached','tournament_grand_finals_reached','tournament_grand_finals_won')
   GROUP BY 1,2,3)
  SELECT e.key, CASE WHEN e.action_type='tournament_semifinals_reached' THEN 'Silver' END, e.at,
   row_number() OVER (PARTITION BY e.key, e.action_type ORDER BY e.at, e.n), e.legacy
  FROM e WHERE CASE WHEN p_metric='tourney_champ' THEN e.action_type='tournament_grand_finals_won'
   ELSE e.action_type<>'tournament_grand_finals_won' END;

 ELSIF p_metric ~ '^(base|ix|upr)_(play|win)$' THEN
  RETURN QUERY WITH tt AS (SELECT t->>'tier' AS tier, split_part(t->>'req',' ',1)::integer AS n,
    ARRAY(SELECT jsonb_array_elements_text(t->'missing_items')) AS leaders FROM jsonb_array_elements(p_template->'tiers') t),
  lc AS (SELECT r.key, r.leader_name, r.created_at, r.game_id, r.legacy,
    row_number() OVER (PARTITION BY r.key, r.leader_name ORDER BY r.created_at, r.game_id, r.id) AS c
   FROM private.achievement_results(p_season_id) r
   WHERE r.leader_name IS NOT NULL AND (right(p_metric,5)='_play' OR r.placement=1))
  SELECT lc.key, tt.tier, lc.created_at,
   row_number() OVER (PARTITION BY tt.tier, lc.key ORDER BY lc.created_at, lc.game_id, lc.leader_name), lc.legacy
  FROM lc JOIN tt ON lc.c=tt.n AND lc.leader_name=ANY(tt.leaders);

 ELSIF p_metric IN ('league_active_days','league_daily_streak','league_unique_formats','league_format_specialist') THEN
  RETURN QUERY WITH lg AS (SELECT DISTINCT d.player_key AS key, d.game_id, COALESCE(l.started_at,g.created_at) AS played_at
   FROM public.league_match_rating_deltas d JOIN public.games g ON g.id=d.game_id
   LEFT JOIN LATERAL (SELECT a.started_at FROM public.active_async_matches a WHERE a.linked_game_id=g.id ORDER BY a.started_at ASC NULLS LAST, a.id LIMIT 1) l ON true
   WHERE NOT v_seasonal OR d.season=p_season_id),
  el AS (SELECT lg.* FROM lg WHERE lg.played_at<=now() AND (NOT v_seasonal OR (lg.played_at>=v_start AND lg.played_at<v_end))),
  days AS (SELECT el.key, (el.played_at AT TIME ZONE 'UTC')::date AS day, min(el.played_at) AS at FROM el GROUP BY 1,2),
  isl AS (SELECT d.key, d.day, d.at, d.day - (row_number() OVER (PARTITION BY d.key ORDER BY d.day))::integer AS grp FROM days d),
  fm AS (SELECT el.key, el.game_id, el.played_at, f.id AS fid FROM el JOIN LATERAL (
    SELECT p.id FROM public.league_presets p WHERE el.played_at>=p.start_date AND el.played_at<p.end_date ORDER BY p.start_date DESC, p.id DESC LIMIT 1) f ON true),
  ff AS (SELECT fm.key, fm.fid, min(fm.played_at) AS at FROM fm GROUP BY 1,2)
  SELECT x.key, NULL::text, x.at, x.value, false FROM (
   SELECT d.key, d.at, row_number() OVER (PARTITION BY d.key ORDER BY d.day) AS value FROM days d WHERE p_metric='league_active_days'
   UNION ALL SELECT i.key, i.at, row_number() OVER (PARTITION BY i.key, i.grp ORDER BY i.day) FROM isl i WHERE p_metric='league_daily_streak'
   UNION ALL SELECT ff.key, ff.at, row_number() OVER (PARTITION BY ff.key ORDER BY ff.at, ff.fid) FROM ff WHERE p_metric='league_unique_formats'
   UNION ALL SELECT fm.key, fm.played_at, row_number() OVER (PARTITION BY fm.key, fm.fid ORDER BY fm.played_at, fm.game_id) FROM fm WHERE p_metric='league_format_specialist'
  ) x;

 ELSIF p_metric IN ('async_lobbies','async_weeks') THEN
  RETURN QUERY WITH al AS (SELECT e.player_key AS key, l.id AS lobby_id, COALESCE(l.started_at, min(e.created_at)) AS played_at
   FROM public.sp_events e JOIN public.active_async_matches l ON l.id::text=e.metadata->>'match_id'
   WHERE e.player_key IS NOT NULL AND e.action_type='match_start_base' AND l.mode='async' AND l.status IN ('started','completed')
   GROUP BY e.player_key, l.id, l.started_at),
  el AS (SELECT al.* FROM al WHERE al.played_at<=now() AND (NOT v_seasonal OR (al.played_at>=v_start AND al.played_at<v_end))),
  wk AS (SELECT el.key, date_trunc('week', el.played_at AT TIME ZONE 'UTC') AS w, min(el.played_at) AS at FROM el GROUP BY 1,2)
  SELECT x.key, NULL::text, x.at, x.value, false FROM (
   SELECT el.key, el.played_at AS at, row_number() OVER (PARTITION BY el.key ORDER BY el.played_at, el.lobby_id) AS value FROM el WHERE p_metric='async_lobbies'
   UNION ALL SELECT wk.key, wk.at, row_number() OVER (PARTITION BY wk.key ORDER BY wk.w) FROM wk WHERE p_metric='async_weeks'
  ) x;
 END IF;
END $$;
REVOKE ALL ON FUNCTION private.achievement_unlock_series(text,integer,jsonb) FROM PUBLIC;

CREATE OR REPLACE FUNCTION public.get_achievement_detail(p_id text, p_season_id integer DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp SET jit=off AS $$
DECLARE v_season integer; v_ach jsonb; v_scope integer; v_out jsonb;
BEGIN
 IF p_id IS NULL OR p_id !~ '^[a-z0-9_]{1,60}$' THEN RETURN NULL; END IF;
 v_season := COALESCE(p_season_id, public.sp_season_for(now()), 1);
 IF NOT EXISTS (SELECT 1 FROM public.sp_seasons WHERE id=v_season) THEN RETURN NULL; END IF;
 SELECT a INTO v_ach FROM jsonb_array_elements(public.get_player_achievements_season(NULL, v_season)->'achievements') a WHERE a->>'id'=p_id LIMIT 1;
 IF v_ach IS NULL THEN RETURN NULL; END IF;
 v_scope := CASE WHEN COALESCE((v_ach->>'is_seasonal')::boolean,false) THEN v_season END;

 WITH tiers AS (
  SELECT t->>'tier' AS tier, (t->>'target')::integer AS target, ord::integer AS ord FROM jsonb_array_elements(v_ach->'tiers') WITH ORDINALITY x(t,ord)
 ), s AS MATERIALIZED (
  SELECT * FROM private.achievement_unlock_series(regexp_replace(p_id,'_season$',''), v_scope, v_ach)
 ), per AS (
  SELECT s.key, t.ord, t.target, max(s.value) AS value, min(s.at) FILTER (WHERE s.value>=t.target) AS at,
   (array_agg(s.legacy ORDER BY s.at, s.value) FILTER (WHERE s.value>=t.target))[1] AS legacy
  FROM s JOIN tiers t ON s.tier IS NULL OR s.tier=t.tier GROUP BY s.key,t.ord,t.target
 ), pl AS (
  SELECT p.key, count(p.at) AS unlocked, max(p.value::numeric/NULLIF(p.target,0)) AS ratio,
   jsonb_agg(jsonb_build_object('t',p.ord,'v',p.value,'at',p.at,'legacy',COALESCE(p.legacy,false)) ORDER BY p.ord) AS tiers
  FROM per p GROUP BY p.key
 ), named AS (
  SELECT pl.*, COALESCE(n.display_name,ps.display_name,pl.key) AS name, ps.lifetime_sp
  FROM pl LEFT JOIN LATERAL (SELECT r.display_name FROM public.player_ratings r WHERE r.player_key=pl.key ORDER BY (r.game_version='overall') DESC, r.games_played DESC LIMIT 1) n ON true
  LEFT JOIN public.player_sp ps ON ps.player_key=pl.key
 ), closest AS (
  SELECT * FROM named WHERE unlocked=0 ORDER BY ratio DESC NULLS LAST, key LIMIT 10
 )
 SELECT jsonb_build_object(
  'achievement', jsonb_build_object('id',v_ach->>'id','title',v_ach->>'title','category',v_ach->>'category','rarity',v_ach->>'rarity',
   'is_seasonal',v_scope IS NOT NULL,'tags',COALESCE(v_ach->'tags','[]'::jsonb),
   'tiers',(SELECT jsonb_agg(jsonb_build_object('tier',t->>'tier','target',(t->>'target')::integer,'req',t->>'req','description',t->>'description','sp_reward',t->'sp_reward') ORDER BY ord) FROM jsonb_array_elements(v_ach->'tiers') WITH ORDINALITY x(t,ord))),
  'season_id', v_scope,
  'players', (SELECT count(DISTINCT r.key) FROM private.achievement_results(v_scope) r),
  'holders', COALESCE((SELECT jsonb_agg(jsonb_build_object('key',key,'name',name,'sp',lifetime_sp,'tiers',tiers) ORDER BY key) FROM named WHERE unlocked>0),'[]'::jsonb),
  'closest', COALESCE((SELECT jsonb_agg(jsonb_build_object('key',key,'name',name,'sp',lifetime_sp,'tiers',tiers) ORDER BY ratio DESC NULLS LAST, key) FROM closest),'[]'::jsonb)
 ) INTO v_out;
 RETURN v_out;
END $$;
REVOKE ALL ON FUNCTION public.get_achievement_detail(text,integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_achievement_detail(text,integer) TO anon,authenticated,service_role;