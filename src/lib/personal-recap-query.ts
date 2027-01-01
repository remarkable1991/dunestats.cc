import { queryOptions } from "@tanstack/react-query";
import { getPersonalRecap } from "./personal-recap.functions";
export const personalRecapOptions = (player: string) => queryOptions({
  queryKey: ["personal-recap",2026,player.trim().toLowerCase()],
  queryFn: () => getPersonalRecap({ data: { player } }), staleTime: 10 * 60_000,
});
