import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { apBreakdown, spBreakdown, type SpSources } from "./reward-sources";
import type { Achievement } from "@/components/AchievementBadge";

export const getRewardSources = createServerFn({ method: "GET" })
  .inputValidator(z.object({ playerKey: z.string().min(1).max(200), kind: z.enum(["sp", "ap"]), seasonId: z.number().int().nullable() }))
  .handler(async ({ data }) => {
    const key = process.env["SUPABASE_PUBLISHABLE_KEY"]!;
    const headers = new Headers({ apikey: key, "Content-Type": "application/json" });
    if (!key.startsWith("sb_")) headers.set("Authorization", `Bearer ${key}`);
    const response = await fetch(`${process.env["SUPABASE_URL"]!}/rest/v1/rpc/${data.kind === "sp" ? "get_player_sp_sources" : "get_player_achievements_season"}`, {
      method: "POST", headers,
      body: JSON.stringify({ p_player_key: data.playerKey.trim().toLowerCase(), p_season_id: data.seasonId }),
    });
    if (!response.ok) throw new Error("The point sources could not be loaded. Please try again.");
    if (data.kind === "sp") return spBreakdown(await response.json() as SpSources);
    const result = await response.json() as { achievements?: Achievement[] };
    return apBreakdown(result.achievements ?? [], data.seasonId !== null);
  });