import { supabase } from "@/integrations/supabase/client";
import { fetchHistoryBatches } from "./elo-history-data";
import { fetchAllPages } from "./paged-fetch";
import { starGames, type StarDeltaRow, type StarFormatRow, type StarGame, type StarSeatRow } from "./league-stars";

export type LeagueStarsData = { games: StarGame[]; formats: StarFormatRow[] };

/** Everything the seasonal star card needs for one player; public League data only. */
export async function fetchLeagueStarsData(playerKey: string, season: number): Promise<LeagueStarsData> {
  const [mine, presets] = await Promise.all([
    fetchAllPages<{ game_id: string }>((from, to, withCount) =>
      supabase
        .from("league_match_rating_deltas")
        .select("game_id", withCount ? { count: "exact" } : {})
        .eq("player_key", playerKey)
        .eq("season", season)
        .order("game_id")
        .range(from, to)),
    supabase.from("league_presets").select("id, name, start_date, end_date, board_type, expansions").order("start_date"),
  ]);
  if (presets.error) throw presets.error;
  const ids = mine.map((row) => row.game_id);
  const [deltas, seats, games, lobbies] = await Promise.all([
    fetchHistoryBatches<StarDeltaRow>(ids, (batch) =>
      supabase.from("league_match_rating_deltas").select("game_id, player_key, won").eq("season", season).in("game_id", batch)),
    fetchHistoryBatches<StarSeatRow>(ids, (batch) =>
      supabase.from("game_results").select("game_id, player_name, leader_name").ilike("player_name", playerKey).in("game_id", batch)),
    fetchHistoryBatches<{ id: string; created_at: string }>(ids, (batch) =>
      supabase.from("games").select("id, created_at").in("id", batch)),
    fetchHistoryBatches<{ linked_game_id: string | null; started_at: string | null; created_at: string | null }>(ids, (batch) =>
      supabase.from("active_async_matches").select("linked_game_id, started_at, created_at").in("linked_game_id", batch)),
  ]);
  const uploadedAt: Record<string, string> = {};
  for (const game of games) uploadedAt[game.id] = game.created_at;
  const lobbyByGame: Record<string, { started_at: string | null; created_at: string | null }> = {};
  for (const lobby of lobbies) if (lobby.linked_game_id) lobbyByGame[lobby.linked_game_id] = lobby;
  return { games: starGames(playerKey, deltas, seats, uploadedAt, lobbyByGame), formats: presets.data ?? [] };
}
