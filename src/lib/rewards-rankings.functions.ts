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
      publicRankingRead<StarInput[]>("rpc/get_league_star_inputs", { p_season: data.seasonId }),
      publicRankingRead<StarFormatRow[]>("league_presets?select=id,name,start_date,end_date,board_type,expansions&order=start_date.asc"),
    ]);
    return { inputs, formats };
  });

export const getApRanking = createServerFn({ method: "GET" })
  .inputValidator(rankingInput)
  .handler(async ({ data }) => {
    // The first request includes an exact count; page the summarized leaderboard, not raw matches.
    const key = process.env["SUPABASE_PUBLISHABLE_KEY"]!;
    const headers = new Headers({ apikey: key, "Content-Type": "application/json", Prefer: "count=exact", Range: "0-999" });
    if (!key.startsWith("sb_")) headers.set("Authorization", `Bearer ${key}`);
    const response = await fetch(`${process.env["SUPABASE_URL"]!}/rest/v1/rpc/get_achievement_points_ledger`, {
      method: "POST", headers, body: JSON.stringify({ p_season_id: data.seasonId }),
    });
    if (!response.ok) throw new Error("The achievement ranking could not be loaded. Please try again.");
    const rows = await response.json() as { player_key: string; ap: number }[];
    const total = Number(response.headers.get("Content-Range")?.split("/")[1] ?? rows.length);
    // Sequential summarized pages keep one request well below the worker's outbound limit.
    for (let offset = 1000; offset < total; offset += 1000) {
      headers.set("Range", `${offset}-${offset + 999}`);
      const next = await fetch(`${process.env["SUPABASE_URL"]!}/rest/v1/rpc/get_achievement_points_ledger`, {
        method: "POST", headers, body: JSON.stringify({ p_season_id: data.seasonId }),
      });
      if (!next.ok) throw new Error("The achievement ranking could not be fully loaded. Please try again.");
      rows.push(...await next.json() as { player_key: string; ap: number }[]);
    }
    return rows;
  });