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
  leader_name: string | null;
  points: number | null;
  placement: number | null;
};

export type OverdueStats = { leader_name: string | null; points: number | null; placement: number | null };

/** Once anyone uploaded Game History, the game clearly happened: "not played" is no longer an option. */
export function notPlayedLocked(reports: Pick<OverdueReport, "action">[]): boolean {
  return reports.some((r) => r.action === "history");
}

const norm = (s: string) => s.trim().toLowerCase();

/** Latest reported leader/VP/rank per player (only from Game History answers). */
export function latestStatsByPlayer(reports: (Pick<OverdueReport, "action" | "player_name" | "created_at"> & OverdueStats)[]): Map<string, OverdueStats> {
  const out = new Map<string, OverdueStats>();
  for (const r of [...reports].sort((a, b) => a.created_at.localeCompare(b.created_at))) {
    if (r.action !== "history") continue;
    if (!r.leader_name && r.points == null && r.placement == null) continue;
    out.set(norm(r.player_name), { leader_name: r.leader_name, points: r.points, placement: r.placement });
  }
  return out;
}

/** Prefill manual result rows with reported stats; rows are re-sorted by reported rank when ranks don't collide. */
export function prefillRows<T extends { placement: number; player_name: string; leader_name: string; points: number }>(rows: T[], stats: Map<string, OverdueStats>): T[] {
  const filled = rows.map((r) => {
    const s = stats.get(norm(r.player_name));
    if (!s) return r;
    return { ...r, ...(s.leader_name ? { leader_name: s.leader_name } : {}), ...(s.points != null ? { points: s.points } : {}), ...(s.placement != null ? { placement: s.placement } : {}) };
  });
  const ranks = filled.map((r) => r.placement);
  if (new Set(ranks).size !== ranks.length) return rows.map((r, i) => ({ ...filled[i]!, placement: r.placement }));
  return filled.sort((a, b) => a.placement - b.placement);
}

/** Count players whose leader, VP and rank are all recorded. */
export function completeStatsCount(stats: Map<string, OverdueStats>): number {
  return [...stats.values()].filter((s) => s.leader_name && s.points != null && s.placement != null).length;
}

/** The seat an admin picked, matched on the shown name or the player's key; unresolved seats never match. */
export function findSeatByName<T extends { name: string; playerKey: string | null }>(seats: T[], name: string): T | undefined {
  const k = norm(name);
  if (!k || k === "unknown player name") return undefined;
  return seats.find((s) => norm(s.name) === k || (!!s.playerKey && norm(s.playerKey) === k));
}
