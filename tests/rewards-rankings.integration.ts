/** Read-only public-data regression: bun tests/rewards-rankings.integration.ts */
import { fetchLeagueStarsData } from "../src/lib/league-stars-data";
import { leagueStars } from "../src/lib/league-stars";
import { starTotals, type StarInput } from "../src/lib/rewards-rankings";

const url = process.env["SUPABASE_URL"];
const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
if (!url || !key) throw new Error("Public Supabase settings are required.");
const headers = new Headers({ apikey: key, "Content-Type": "application/json" });
if (!key.startsWith("sb_")) headers.set("Authorization", `Bearer ${key}`);
async function read<T>(name: string, args: object): Promise<T> {
  const result = await fetch(`${url}/rest/v1/rpc/${name}`, { method: "POST", headers, body: JSON.stringify(args) });
  if (!result.ok) throw new Error(`${name} failed (${result.status}): ${await result.text()}`);
  return await result.json() as T;
}
type Tier = { sp_reward?: number; is_unlocked: boolean };
type Achievement = { is_seasonal?: boolean; tiers?: Tier[] };
const sample = ["shipitholla", "equality", "sethiak98", "curty", "muaddib", "muaddib (lkchehade)", "alutacontinua", "riven", "mercury"];
for (const season of [1, null]) {
  const start = Date.now();
  const rows = await read<{ player_key: string; ap: number }[]>("get_achievement_points_summary", { p_season_id: season });
  const byPlayer = new Map(rows.map((r) => [r.player_key, r.ap]));
  const checked = [...new Set([...sample, ...rows.slice(0, 20).map((r) => r.player_key), ...rows.slice(-20).map((r) => r.player_key)])];
  for (let offset = 0; offset < checked.length; offset += 4) {
    await Promise.all(checked.slice(offset, offset + 4).map(async (player) => {
      const response = await read<{ achievements: Achievement[] }>("get_player_achievements_season", { p_player_key: player, p_season_id: 1 });
      const expected = response.achievements.filter((a) => Boolean(a.is_seasonal) === (season !== null))
        .reduce((sum, a) => sum + (a.tiers ?? []).filter((t) => t.is_unlocked).reduce((s, t) => s + (t.sp_reward ?? 0), 0), 0);
      if ((byPlayer.get(player) ?? 0) !== expected) throw new Error(`AP mismatch for ${player}, scope ${season}: ${byPlayer.get(player) ?? 0} vs ${expected}`);
    }));
  }
  console.log(`AP ${season === null ? "lifetime" : "seasonal"}: ${checked.length} profile totals agree; ${rows.length} ranked players; ${Date.now() - start}ms including comparisons.`);
}
const inputs = await read<StarInput[]>("get_league_star_summary", { p_season: 1 });
for (let offset = 0; offset < sample.length; offset += 3) {
  await Promise.all(sample.slice(offset, offset + 3).map(async (player) => {
    const profile = await fetchLeagueStarsData(player, 1);
    const expected = leagueStars(profile.games, profile.formats, 1, Date.now()).stars;
    const actual = starTotals(inputs.filter((r) => r.player_key === player), profile.formats).get(player)?.value ?? 0;
    if (actual !== expected) throw new Error(`Star mismatch for ${player}: ${actual} vs ${expected}`);
  }));
}
console.log(`Stars: ${sample.length} profile totals agree, including all three shared-name profiles.`);