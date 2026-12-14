import { supabase } from "@/integrations/supabase/client";

const PAGE = 1000;
const BASIC = "placement, leader_name, player_name, points";
const DETAIL = `${BASIC}, spice, solaris, water, has_high_council, has_swordmaster, turn_order, player_slot, emperor_level, emperor_alliance, spacing_guild_level, spacing_guild_alliance, bene_gesserit_level, bene_gesserit_alliance, fremen_level, fremen_alliance`;
const GAME_BASIC = "id, public_match_id, is_league, created_at, game_version, has_rise_of_ix, has_epic_mode, has_immortality, has_base_leaders";
const GAME_DETAIL = `${GAME_BASIC}, ai_scan_status, end_round, conflict_title`;

/** Basic Stats needs four result columns; only Advanced Stats pays for the resource and faction columns. */
export function statsSelect(detail: boolean) {
  return `${detail ? DETAIL : BASIC}, games!inner(${detail ? GAME_DETAIL : GAME_BASIC})`;
}

/** Start offsets of the pages still to fetch once the first page and the total are known. */
export function remainingPageStarts(total: number, firstPageLength: number, size = PAGE) {
  if (firstPageLength < size) return [];
  const starts: number[] = [];
  for (let from = size; from < total; from += size) starts.push(from);
  return starts;
}

function statsPage(version: string, detail: boolean, from: number, withCount: boolean) {
  let query = supabase.from("game_results").select(statsSelect(detail), withCount ? { count: "exact" } : {});
  if (version !== "overall") query = query.eq("games.game_version", version as "base" | "ix" | "uprising");
  return query.order("id", { ascending: true }).range(from, from + PAGE - 1);
}

/** Loads only the selected board's results, with every page after the first requested at once. */
export async function fetchStatsRows<T>(version: string, detail: boolean): Promise<T[]> {
  const first = await statsPage(version, detail, 0, true);
  if (first.error) throw first.error;
  const out = [...(first.data ?? [])];
  const rest = await Promise.all(
    remainingPageStarts(first.count ?? 0, out.length).map((from) => statsPage(version, detail, from, false)),
  );
  for (const page of rest) {
    if (page.error) throw page.error;
    out.push(...(page.data ?? []));
  }
  return out as unknown as T[];
}

export type StatsLobbyStarts = Map<string, { started_at: string | null; created_at: string | null }>;

export async function fetchLeagueLobbyStarts(): Promise<StatsLobbyStarts> {
  const starts: StatsLobbyStarts = new Map();
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase.from("active_async_matches")
      .select("linked_game_id, started_at, created_at").eq("is_league", true).not("linked_game_id", "is", null)
      .order("id", { ascending: true }).range(from, from + PAGE - 1);
    if (error) throw error;
    for (const lobby of data) if (lobby.linked_game_id) starts.set(lobby.linked_game_id, { started_at: lobby.started_at, created_at: lobby.created_at });
    if (data.length < PAGE) break;
  }
  return starts;
}

export async function fetchLeaguePresets() {
  const { data, error } = await supabase.from("league_presets")
    .select("id, name, board_type, start_date, end_date, expansions, modules, mode, url")
    .order("start_date", { ascending: true });
  if (error) throw error;
  return data;
}
