CREATE INDEX IF NOT EXISTS game_results_achievement_player_idx ON public.game_results (lower(trim(player_name)), leader_name, game_id);
CREATE INDEX IF NOT EXISTS sp_events_achievement_player_idx ON public.sp_events (lower(trim(player_key)), action_type, created_at);
CREATE INDEX IF NOT EXISTS tournament_matches_achievement_player_idx ON public.tournament_matches (lower(trim(player_name)), tournament_num);
CREATE INDEX IF NOT EXISTS league_deltas_achievement_player_idx ON public.league_match_rating_deltas (player_key, season, game_id);