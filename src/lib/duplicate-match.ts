import { supabase } from "@/integrations/supabase/client";
import { resolveUploaderNames } from "@/lib/uploader-names";

export const DUPLICATE_SEARCH_DAYS = 60;
export const STRONG_DUPLICATE_DAYS = 14;

export type DuplicateResultRow = {
  placement: number;
  player_name: string;
  leader_name: string | null;
  points: number;
};

export type DuplicateGame = {
  id: string;
  public_match_id: string | null;
  created_at: string;
  created_by: string | null;
  game_results: DuplicateResultRow[];
};

export type DuplicateMatch = {
  game: DuplicateGame;
  uploaderName: string | null;
  matchCount: number;
  playerCount: number;
  sharedNames: string[];
  exactScorecard: boolean;
  strength: "all_players" | "strong_candidate";
};

/** A forgiving comparison key for case, accents, spacing and common OCR glyphs. */
export function duplicateNameKey(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/rn/g, "m")
    .replace(/vv/g, "w")
    .replace(/[li1|!\]\[]/g, "i")
    .replace(/[o0]/g, "o")
    .replace(/[^a-z0-9]/g, "");
}

function matchedPlayers(a: DuplicateResultRow[], b: DuplicateResultRow[]) {
  const remaining = [...b];
  const pairs: Array<{ a: DuplicateResultRow; b: DuplicateResultRow }> = [];
  for (const row of a) {
    const key = duplicateNameKey(row.player_name);
    if (!key) continue;
    const index = remaining.findIndex((candidate) => duplicateNameKey(candidate.player_name) === key);
    if (index < 0) continue;
    const [other] = remaining.splice(index, 1);
    if (other) pairs.push({ a: row, b: other });
  }
  return pairs;
}

/**
 * Definite: the same complete normalized lineup, even when leaders or VP differ.
 * Strong: exactly one different player in a four-player game, with the same
 * winner and identical placements/VP for the three shared players, within 14 days.
 */
export function comparePotentialDuplicate(a: DuplicateGame, b: DuplicateGame): DuplicateMatch | null {
  if (a.id === b.id || a.game_results.length !== b.game_results.length) return null;
  const playerCount = a.game_results.length;
  if (playerCount < 3 || playerCount > 4) return null;
  const pairs = matchedPlayers(a.game_results, b.game_results);
  const matchCount = pairs.length;
  const allPlayers = matchCount === playerCount;
  const withinStrongWindow = Math.abs(new Date(a.created_at).getTime() - new Date(b.created_at).getTime()) <= STRONG_DUPLICATE_DAYS * 24 * 60 * 60 * 1000;
  if (!allPlayers && !(playerCount === 4 && matchCount === 3 && withinStrongWindow)) return null;

  const winnerA = a.game_results.find((row) => row.placement === 1);
  const winnerB = b.game_results.find((row) => row.placement === 1);
  const sameWinner = !!winnerA && !!winnerB && duplicateNameKey(winnerA.player_name) === duplicateNameKey(winnerB.player_name);
  const sameSharedPlacementsAndPoints = pairs.every(({ a: left, b: right }) => left.placement === right.placement && Number(left.points) === Number(right.points));
  if (!allPlayers && (!sameWinner || !sameSharedPlacementsAndPoints)) return null;

  const sortedA = [...a.game_results].sort((left, right) => left.placement - right.placement);
  const sortedB = [...b.game_results].sort((left, right) => left.placement - right.placement);
  const exactScorecard = sortedA.every((row, index) => {
    const other = sortedB[index];
    return !!other && duplicateNameKey(row.player_name) === duplicateNameKey(other.player_name)
      && row.placement === other.placement
      && (row.leader_name ?? "").trim().toLowerCase() === (other.leader_name ?? "").trim().toLowerCase()
      && Number(row.points) === Number(other.points);
  });

  return {
    game: b,
    uploaderName: null,
    matchCount,
    playerCount,
    sharedNames: pairs.sort((left, right) => left.b.placement - right.b.placement).map(({ b: row }) => row.player_name),
    exactScorecard,
    strength: allPlayers ? "all_players" : "strong_candidate",
  };
}

function betterDuplicate(candidate: DuplicateMatch, current: DuplicateMatch | null): boolean {
  if (!current) return true;
  if (candidate.exactScorecard !== current.exactScorecard) return candidate.exactScorecard;
  if (candidate.matchCount !== current.matchCount) return candidate.matchCount > current.matchCount;
  return new Date(candidate.game.created_at).getTime() > new Date(current.game.created_at).getTime();
}

/** Find every duplicate pair without comparing every game with every other game. */
export function findDuplicatePairs<T extends DuplicateGame>(games: T[]): Map<string, DuplicateMatch> {
  const byName = new Map<string, number[]>();
  const shared = new Map<string, number>();
  for (let index = 0; index < games.length; index++) {
    const game = games[index];
    if (!game) continue;
    const keys = [...new Set(game.game_results.map((row) => duplicateNameKey(row.player_name)).filter(Boolean))];
    for (const key of keys) {
      const previous = byName.get(key) ?? [];
      for (const other of previous) {
        if (games[other]?.game_results.length !== game.game_results.length) continue;
        const pairKey = `${other}:${index}`;
        shared.set(pairKey, (shared.get(pairKey) ?? 0) + 1);
      }
      previous.push(index);
      byName.set(key, previous);
    }
  }

  const best = new Map<string, DuplicateMatch>();
  for (const [pairKey, matchCount] of shared) {
    if (matchCount < 3) continue;
    const [leftText, rightText] = pairKey.split(":");
    const left = games[Number(leftText)];
    const right = games[Number(rightText)];
    if (!left || !right) continue;
    const rightMatch = comparePotentialDuplicate(left, right);
    if (rightMatch && betterDuplicate(rightMatch, best.get(left.id) ?? null)) best.set(left.id, rightMatch);
    const leftMatch = comparePotentialDuplicate(right, left);
    if (leftMatch && betterDuplicate(leftMatch, best.get(right.id) ?? null)) best.set(right.id, leftMatch);
  }
  return best;
}

function playerFilter(name: string): string {
  return name.trim().replace(/[%,()*]/g, " ").replace(/\s+/g, " ").trim();
}

/** Player-keyed lookup: only recent games containing at least one typed player are read. */
export async function findDuplicateMatches(
  rows: DuplicateResultRow[],
  options: { excludeGameId?: string } = {},
): Promise<DuplicateMatch[]> {
  const names = [...new Set(rows.map((row) => playerFilter(row.player_name)).filter(Boolean))];
  if (rows.length < 3 || !names.length) return [];
  const cutoff = new Date(Date.now() - DUPLICATE_SEARCH_DAYS * 24 * 60 * 60 * 1000).toISOString();
  let query = supabase
    .from("games")
    .select("id, public_match_id, created_at, created_by, game_results(placement, player_name, leader_name, points), hit:game_results!inner(player_name)")
    .gte("created_at", cutoff)
    .order("created_at", { ascending: false })
    .limit(1000);
  query = query.or(names.map((name) => `player_name.ilike.${name}`).join(","), { referencedTable: "hit" });
  const { data, error } = await query;
  if (error) throw new Error(error.message);

  const candidate: DuplicateGame = {
    id: "upload-candidate",
    public_match_id: null,
    created_at: new Date().toISOString(),
    created_by: null,
    game_results: rows,
  };
  const matches = ((data ?? []) as unknown as DuplicateGame[])
    .filter((game) => game.id !== options.excludeGameId)
    .map((game) => comparePotentialDuplicate(candidate, game))
    .filter((match): match is DuplicateMatch => !!match)
    .sort((a, b) => {
      if (a.exactScorecard !== b.exactScorecard) return a.exactScorecard ? -1 : 1;
      if (a.matchCount !== b.matchCount) return b.matchCount - a.matchCount;
      return new Date(b.game.created_at).getTime() - new Date(a.game.created_at).getTime();
    });
  if (!matches.length) return matches;

  const ids = [...new Set(matches.map((match) => match.game.created_by).filter((id): id is string => !!id))];
  if (!ids.length) return matches;
  const [{ data: ratings }, { data: mappings }, { data: profiles }] = await Promise.all([
    supabase.from("player_ratings").select("claimed_by, display_name, games_played").in("claimed_by", ids),
    supabase.from("player_discord_map").select("claimed_by, display_name, player_key").in("claimed_by", ids),
    supabase.from("profiles").select("id, username").in("id", ids),
  ]);
  const uploaders = resolveUploaderNames(ratings ?? [], mappings ?? [], profiles ?? []);
  return matches.map((match) => ({ ...match, uploaderName: match.game.created_by ? uploaders[match.game.created_by] ?? null : null }));
}

export async function findBestDuplicate(
  rows: DuplicateResultRow[],
  options: { excludeGameId?: string } = {},
): Promise<DuplicateMatch | null> {
  return (await findDuplicateMatches(rows, options))[0] ?? null;
}
