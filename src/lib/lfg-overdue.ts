/** League lobbies count as overdue once started this long ago without a linked result. */
export const OVERDUE_MS = 3 * 60 * 60_000;

export type OverdueCandidate = {
  is_league: boolean | null;
  status: string;
  linked_game_id?: string | null;
  started_at?: string | null;
  created_at: string;
};

/** Only started, unlinked League games older than 3 hours need a "played or not" report. Casual games never do. */
export function isOverdueLeague(row: OverdueCandidate, now = Date.now()): boolean {
  if (!row.is_league || row.status !== "started" || row.linked_game_id) return false;
  const start = Date.parse(row.started_at ?? row.created_at);
  return Number.isFinite(start) && now - start >= OVERDUE_MS;
}

export type OverdueReport = {
  id: string;
  lobby_id: number;
  player_name: string;
  action: "not_played" | "history";
  submitted_by_name: string | null;
  on_behalf: boolean;
  created_at: string;
  image_url: string | null;
};
