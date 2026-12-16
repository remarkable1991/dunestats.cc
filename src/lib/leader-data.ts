import { supabase } from "@/integrations/supabase/client";
import type { GameVersion } from "@/lib/game-version";
import { fetchAllPages } from "./paged-fetch";

export type LeaderSeatRow = {
  placement: number;
  points: number;
  leader_name: string | null;
  player_name?: string | null;
  spice?: number | null;
  solaris?: number | null;
  water?: number | null;
  turn_order?: number | null;
  player_slot?: number | null;
  has_high_council?: boolean | null;
  has_swordmaster?: boolean | null;
  emperor_level?: number | null;
  emperor_alliance?: boolean | null;
  spacing_guild_level?: number | null;
  spacing_guild_alliance?: boolean | null;
  bene_gesserit_level?: number | null;
  bene_gesserit_alliance?: boolean | null;
  fremen_level?: number | null;
  fremen_alliance?: boolean | null;
  games: {
    id: string;
    game_version: GameVersion;
    has_immortality: boolean;
    has_epic_mode: boolean;
    has_rise_of_ix: boolean;
    ai_scan_status?: string | null;
  } | null;
};

const SEAT_SELECT =
  "placement, points, leader_name, player_name, spice, solaris, water, turn_order, player_slot, has_high_council, has_swordmaster, emperor_level, emperor_alliance, spacing_guild_level, spacing_guild_alliance, bene_gesserit_level, bene_gesserit_alliance, fremen_level, fremen_alliance, games!inner(id, game_version, has_immortality, has_epic_mode, has_rise_of_ix, ai_scan_status)";

/** Games have at most 8 seats, so 100 games always fit in one 1000-row response. */
const GAME_CHUNK = 100;

export function normalizeLeaderName(s: string) {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Database-side filter that finds every stored spelling of a leader: the words of each
 * normalized alias in order, with anything between them (quotes, apostrophes, hyphens).
 * It can match slightly too much, so callers still compare normalized names exactly.
 */
export function leaderNameFilter(aliases: string[]): string {
  return aliases
    .map((alias) => normalizeLeaderName(alias).split(" ").filter(Boolean))
    .filter((words) => words.length > 0)
    .map((words) => `leader_name.ilike.*${words.join("*")}*`)
    .join(",");
}

export function chunked<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

/**
 * Every seat of every game the leader played in. Only that leader's games are downloaded:
 * first the game ids, then the full tables for those games, all chunks at once.
 */
export async function fetchLeaderGameSeats(aliases: string[]): Promise<LeaderSeatRow[]> {
  const filter = leaderNameFilter(aliases);
  if (!filter) return [];
  const normalized = aliases.map(normalizeLeaderName);
  const picks = await fetchAllPages<{ game_id: string; leader_name: string | null }>((from, to, withCount) =>
    supabase
      .from("game_results")
      .select("game_id, leader_name", withCount ? { count: "exact" } : undefined)
      .or(filter)
      .order("id")
      .range(from, to),
  );
  const gameIds = [
    ...new Set(
      picks
        .filter((p) => p.leader_name && normalized.includes(normalizeLeaderName(p.leader_name)))
        .map((p) => p.game_id),
    ),
  ];
  const pages = await Promise.all(
    chunked(gameIds, GAME_CHUNK).map(async (ids) => {
      const { data, error } = await supabase.from("game_results").select(SEAT_SELECT).in("game_id", ids).order("id");
      if (error) throw error;
      return (data ?? []) as unknown as LeaderSeatRow[];
    }),
  );
  return pages.flat();
}

export async function fetchSeatTotals(): Promise<Record<string, number | null>> {
  const versions: GameVersion[] = ["overall", "base", "ix", "uprising"];
  const entries = await Promise.all(
    versions.map(async (v) => {
      let q = supabase.from("game_results").select("id, games!inner(game_version)", { count: "exact", head: true });
      if (v !== "overall") q = q.eq("games.game_version", v);
      const { count } = await q;
      return [v, count ?? null] as const;
    }),
  );
  return Object.fromEntries(entries);
}
