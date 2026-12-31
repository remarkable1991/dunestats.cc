export type DetailTier = { tier: string; target: number; req: string | null; description: string | null; sp_reward: number | null };
export type HolderTier = { t: number; v: number; at: string | null; legacy: boolean };
export type AchievementHolder = { key: string; name: string; sp: number | null; tiers: HolderTier[] };
export type AchievementDetail = {
  achievement: { id: string; title: string; category: string; rarity: string; is_seasonal: boolean; tags: string[]; tiers: DetailTier[] };
  season_id: number | null; players: number; holders: AchievementHolder[]; closest: AchievementHolder[];
};
export function achievementScopeId(id: string, seasonal: boolean): string {
  const base = id.replace(/_season$/, "");
  if (base === "vol_games" || base === "vol_games_lifetime") return seasonal ? "vol_games_season" : "vol_games_lifetime";
  return seasonal ? `${base}_season` : base;
}
export function holderTier(p: AchievementHolder, tier: number) { return p.tiers.find((t) => t.t === tier); }
export function tierHolders(data: AchievementDetail, tier: number, query = "") {
  return data.holders.filter((p) => holderTier(p, tier)?.at && `${p.name} ${p.key}`.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => {
      const x = holderTier(a, tier); const y = holderTier(b, tier);
      if (Boolean(x?.legacy) !== Boolean(y?.legacy)) return x?.legacy ? 1 : -1;
      return (x?.at ?? "").localeCompare(y?.at ?? "") || a.key.localeCompare(b.key);
    });
}
export function unlockDate(t: HolderTier | undefined) {
  if (!t?.at) return "Not yet earned";
  if (t.legacy) return "Historic · date unavailable";
  return new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", year: "numeric", month: "short", day: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(t.at)) + " UTC";
}
