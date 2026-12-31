import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { AchievementDetail } from "./achievement-detail";

/** Service-only aggregate RPC returns only public player labels, SP title colours and achievement history. */
export const getAchievementDetail = createServerFn({ method: "GET" })
  .inputValidator(z.object({ id: z.string(), season: z.number().int().nullable() }))
  .handler(async ({ data }) => {
    if (!/^[a-z0-9_]{1,60}$/.test(data.id)) return null;
    const url = process.env["SUPABASE_URL"]!;
    const key = process.env["SUPABASE_SERVICE_ROLE_KEY"]!;
    const headers = { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" };
    const [response, seasonsResponse] = await Promise.all([
      fetch(`${url}/rest/v1/rpc/get_achievement_detail`, { method: "POST", headers, body: JSON.stringify({ p_id: data.id, p_season_id: data.season }), signal: AbortSignal.timeout(15000) }),
      fetch(`${url}/rest/v1/sp_seasons?select=id,name,starts_at&order=id.asc`, { headers, signal: AbortSignal.timeout(15000) }),
    ]);
    if (!response.ok || !seasonsResponse.ok) throw new Error("Achievement history could not be loaded. Please try again.");
    const detail = await response.json() as AchievementDetail | null;
    if (!detail) return null;
    const seasons = await seasonsResponse.json() as { id: number; name: string; starts_at: string }[];
    return { detail, seasons: seasons.filter((s) => Date.parse(s.starts_at) <= Date.now()) };
  });
