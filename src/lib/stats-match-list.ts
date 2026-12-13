import { leagueGameStart } from "./league-formats";

export type StatsMatchRow = {
  player_name: string | null;
  placement: number;
  points: number;
  games: { id: string; public_match_id?: string | null; is_league?: boolean | null; created_at?: string | null } | null;
};

export type StatsLobbyTimes = Map<string, { started_at: string | null; created_at: string | null }>;

/** Receives only the rows that contributed to the displayed leader count. */
export function statsMatchList(rows: readonly StatsMatchRow[], starts: StatsLobbyTimes) {
  return rows.flatMap((row) => {
    if (!row.games) return [];
    const lobby = row.games.is_league ? starts.get(row.games.id) : undefined;
    return [{
      id: row.games.public_match_id ?? row.games.id,
      player: row.player_name,
      placement: row.placement,
      points: row.points,
      at: leagueGameStart(lobby, row.games.created_at),
      timeLabel: lobby?.started_at ? "Started" : lobby?.created_at ? "Lobby created" : "Reported",
    }];
  }).sort((a, b) => (b.at ?? -Infinity) - (a.at ?? -Infinity) || a.id.localeCompare(b.id) || a.placement - b.placement);
}