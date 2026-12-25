import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { StarInput } from "./rewards-rankings";
import type { StarFormatRow } from "./league-stars";

async function publicRankingRead<T>(path: string, body?: object): Promise<T> {
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"]!;
  const headers = new Headers({ apikey: key, "Content-Type": "application/json" });
  if (!key.startsWith("sb_")) headers.set("Authorization", `Bearer ${key}`);
  const response = await fetch(`${process.env["SUPABASE_URL"]!}/rest/v1/${path}`, {
    headers,
    ...(body ? { method: "POST", body: JSON.stringify(body) } : {}),
  });
  if (!response.ok) throw new Error("The rewards ranking could not be loaded. Please try again.");
  return await response.json() as T;
}

const rankingInput = z.object({ seasonId: z.number().int().nullable() });

/** Anonymous public reads only: no session storage, service access or SP writes. */
export const getStarRanking = createServerFn({ method: "GET" })
  .inputValidator(rankingInput)
  .handler(async ({ data }) => {
    const [inputs, formats] = await Promise.all([
      publicRankingRead<StarInput[]>("rpc/get_league_star_summary", { p_season: data.seasonId }),
      publicRankingRead<StarFormatRow[]>("league_presets?select=id,name,start_date,end_date,board_type,expansions&order=start_date.asc"),
    ]);
    return { inputs, formats };
  });

export const getApRanking = createServerFn({ method: "GET" })
  .inputValidator(rankingInput)
  .handler(async ({ data }) => {
    // A JSON summary avoids the API's 1,000-row cap without downloading raw matches or rewards.
    return publicRankingRead<{ player_key: string; ap: number }[]>("rpc/get_achievement_points_summary", { p_season_id: data.seasonId });
  });