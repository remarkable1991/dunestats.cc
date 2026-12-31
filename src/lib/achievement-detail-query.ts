import { queryOptions } from "@tanstack/react-query";
import { getAchievementDetail } from "./achievement-detail.functions";
export const achievementDetailOptions = (id: string, season: number | null) => queryOptions({
  queryKey: ["achievement-detail", id, season],
  queryFn: () => getAchievementDetail({ data: { id, season } }),
  staleTime: 5 * 60_000,
});
