import { totalLeagueStars, starRank, type LeagueStarCounts, type StarFormatRow, type StarRank } from "./league-stars";

export type StarInput = LeagueStarCounts & { player_key: string; season: number };
export type RewardRankingRow = { player_key: string; display_name: string; value: number; rank: number; tier: StarRank | null };

/** Lifetime stars add the existing seasonal totals, without moving season rank thresholds. */
export function starTotals(inputs: readonly StarInput[], formats: readonly StarFormatRow[]) {
  const totals = new Map<string, { value: number; tier: StarRank | null }>();
  for (const input of inputs) {
    const stars = totalLeagueStars(input, formats, input.season);
    const previous = totals.get(input.player_key);
    totals.set(input.player_key, { value: (previous?.value ?? 0) + stars, tier: starRank(stars) });
  }
  return totals;
}

/** Competition ranks are assigned before search/claim filters, and ties share the same rank. */
export function rankRewardRows(rows: readonly Omit<RewardRankingRow, "rank">[]): RewardRankingRow[] {
  const sorted = rows.filter((row) => row.value > 0).sort((a, b) => b.value - a.value || a.player_key.localeCompare(b.player_key));
  let rank = 0;
  return sorted.map((row, index) => {
    if (index === 0 || row.value !== sorted[index - 1]?.value) rank = index + 1;
    return { ...row, rank };
  });
}