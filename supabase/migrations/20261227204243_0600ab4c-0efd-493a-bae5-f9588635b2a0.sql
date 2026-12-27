CREATE OR REPLACE FUNCTION public.get_player_sp_sources(p_player_key text, p_season_id integer DEFAULT NULL)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
  WITH normalized AS (
    SELECT lower(trim(p_player_key)) AS key
  ), events AS (
    SELECT e.action_type, count(*)::bigint AS event_count, sum(e.amount)::bigint AS amount
    FROM public.sp_events e
    JOIN normalized n ON lower(trim(e.player_key)) = n.key
    WHERE p_season_id IS NULL OR (e.season_id = p_season_id AND NOT e.is_legacy)
    GROUP BY e.action_type
  ), event_total AS (
    SELECT COALESCE(sum(amount), 0)::bigint AS total FROM events
  ), recorded AS (
    SELECT CASE
      WHEN p_season_id IS NULL THEN (
        SELECT p.lifetime_sp::bigint
        FROM public.player_sp p
        JOIN normalized n ON p.player_key = n.key
      )
      ELSE (
        SELECT s.seasonal_sp::bigint
        FROM public.player_season_sp s
        JOIN normalized n ON s.player_key = n.key AND s.season_id = p_season_id
      )
    END AS total
  )
  SELECT jsonb_build_object(
    'total', COALESCE(r.total, e.total),
    'event_total', e.total,
    'other', COALESCE(r.total, e.total) - e.total,
    'sources', COALESCE(
      (SELECT jsonb_agg(jsonb_build_object(
        'action_type', ev.action_type,
        'events', ev.event_count,
        'sp', ev.amount
      ) ORDER BY ev.amount DESC, ev.action_type) FROM events ev),
      '[]'::jsonb
    )
  )
  FROM recorded r CROSS JOIN event_total e;
$$;

REVOKE ALL ON FUNCTION public.get_player_sp_sources(text, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_player_sp_sources(text, integer) TO anon, authenticated, service_role;