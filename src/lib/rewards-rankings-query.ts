import { queryOptions } from "@tanstack/react-query";
import { getRewardsRanking } from "./rewards-rankings.functions";

export function rewardsRankingOptions(tab: "stars" | "ap", scope: "seasonal" | "lifetime", seasonId: number | null) {
  return queryOptions({
    queryKey: ["rewards-ranking", tab, scope, seasonId],
    queryFn: () => getRewardsRanking({ data: { tab, scope, seasonId } }),
    staleTime: 5 * 60_000,
  });
}