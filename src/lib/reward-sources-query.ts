import { queryOptions } from "@tanstack/react-query";
import { getRewardSources } from "./reward-sources.functions";

export function rewardSourcesOptions(playerKey: string, kind: "sp" | "ap", seasonId: number | null) {
  return queryOptions({
    queryKey: ["reward-sources", playerKey, kind, seasonId],
    queryFn: () => getRewardSources({ data: { playerKey, kind, seasonId } }),
    staleTime: 5 * 60_000,
  });
}