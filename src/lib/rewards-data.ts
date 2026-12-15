import { supabase } from "@/integrations/supabase/client";
import { fetchAllPages } from "@/lib/paged-fetch";

export type SpRow = {
  player_key: string;
  display_name: string;
  lifetime_sp: number;
  seasonal_sp: number;
  season_id: number;
  is_claimed: boolean;
};

export type RewardsSeason = { id: number; name: string; starts_at: string; ends_at: string };

export type RewardsLedger = {
  rows: SpRow[];
  /** Current display name per player key, from the overall rating list. */
  names: Record<string, string>;
  lifetimeSp: Record<string, number>;
};

/** The overall rating list holds the current spelling of a name; the SP ledger can lag behind it. */
export function buildRewardsLedger(
  sp: SpRow[],
  ratingNames: { player_key: string; display_name: string }[],
): RewardsLedger {
  const names: Record<string, string> = {};
  for (const r of ratingNames) names[r.player_key] = r.display_name;
  const lifetimeSp: Record<string, number> = {};
  const rows = sp.map((r) => {
    lifetimeSp[r.player_key] = Math.max(lifetimeSp[r.player_key] ?? 0, r.lifetime_sp ?? 0);
    return { ...r, display_name: names[r.player_key] ?? r.display_name };
  });
  return { rows, names, lifetimeSp };
}

export const REWARDS_LEDGER_KEY = ["rewards-ledger"] as const;

export async function fetchRewardsLedger(): Promise<RewardsLedger> {
  const [sp, ratingNames] = await Promise.all([
    fetchAllPages<SpRow>((from, to, withCount) =>
      supabase
        .from("player_sp")
        .select(
          "player_key, display_name, lifetime_sp, seasonal_sp, season_id, is_claimed",
          withCount ? { count: "exact" } : {},
        )
        .order("player_key")
        .range(from, to),
    ),
    fetchAllPages<{ player_key: string; display_name: string }>((from, to, withCount) =>
      supabase
        .from("player_ratings")
        .select("player_key, display_name", withCount ? { count: "exact" } : {})
        .eq("game_version", "overall")
        .order("player_key")
        .range(from, to),
    ),
  ]);
  return buildRewardsLedger(sp, ratingNames);
}

export async function fetchRewardsSeasons(): Promise<RewardsSeason[]> {
  const { data, error } = await supabase.from("sp_seasons").select("*").order("id");
  if (error) throw error;
  return (data ?? []) as RewardsSeason[];
}

export async function fetchSeasonSp(seasonId: number): Promise<Map<string, number>> {
  const rows = await fetchAllPages<{ player_key: string; seasonal_sp: number }>((from, to, withCount) =>
    supabase
      .from("player_season_sp")
      .select("player_key, seasonal_sp", withCount ? { count: "exact" } : {})
      .eq("season_id", seasonId)
      .order("player_key")
      .range(from, to),
  );
  return new Map(rows.map((r) => [r.player_key, r.seasonal_sp]));
}
