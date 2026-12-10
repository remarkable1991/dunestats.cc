import { createServerFn } from "@tanstack/react-start";
import type { LeagueFormatRow, LeagueSeasonRow } from "./league-formats";

async function publicRead<T>(path: string): Promise<T> {
  const url = process.env["SUPABASE_URL"]!;
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"]!;
  const headers = new Headers({ apikey: key });
  if (!key.startsWith("sb_")) headers.set("Authorization", `Bearer ${key}`);
  const response = await fetch(`${url}/rest/v1/${path}`, { headers });
  if (!response.ok) throw new Error("The format schedule could not be loaded.");
  return await response.json() as T;
}

/** Public League format schedule; read with the publishable key so SSR never touches browser sessions. */
export const getLeagueFormats = createServerFn({ method: "GET" }).handler(async () => {
  const [presets, seasons] = await Promise.all([
    publicRead<LeagueFormatRow[]>("league_presets?select=id,name,board_type,expansions,modules,mode,start_date,end_date,url&order=start_date.asc"),
    publicRead<LeagueSeasonRow[]>("sp_seasons?select=id,starts_at,ends_at&order=id.asc"),
  ]);
  return { presets, seasons, loadedAt: Date.now() };
});
