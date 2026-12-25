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

const rankingInput = z.object({ tab: z.enum(["stars", "ap"]), scope: z.enum(["seasonal", "lifetime"]), seasonId: z.number().int().nullable() });

/** Anonymous public reads only: no session storage, service access or SP writes. */
export const getRewardsRanking = createServerFn({ method: "GET" })
  .inputValidator(rankingInput)
  .handler(async ({ data }) => {
    const seasons = await publicRankingRead<{ id: number; name: string; starts_at: string; ends_at: string }[]>("sp_seasons?select=id,name,starts_at,ends_at&order=id.asc");
    const now = Date.now();
    const current = seasons.find((s) => Date.parse(s.starts_at) <= now && now < Date.parse(s.ends_at));
    const selected = seasons.find((s) => s.id === data.seasonId) ?? current ?? seasons[0];
    const seasonId = data.scope === "lifetime" ? null : selected?.id ?? 1;
    let inputs: StarInput[] = [];
    let formats: StarFormatRow[] = [];
    let ap: { player_key: string; ap: number }[] = [];
    if (data.tab === "stars") {
      [inputs, formats] = await Promise.all([
        publicRankingRead<StarInput[]>("rpc/get_league_star_summary", { p_season: seasonId }),
        publicRankingRead<StarFormatRow[]>("league_presets?select=id,name,start_date,end_date,board_type,expansions&order=start_date.asc"),
      ]);
    } else {
      ap = await publicRankingRead<{ player_key: string; ap: number }[]>("rpc/get_achievement_points_summary", { p_season_id: seasonId });
    }
    return { inputs, formats, ap, seasons, seasonId };
  });