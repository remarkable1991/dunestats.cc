import { describe, expect, it } from "vitest";
import { achievementScopeId, tierHolders, unlockDate, type AchievementDetail } from "../src/lib/achievement-detail";
import { apBreakdown } from "../src/lib/reward-sources";

const data = { holders: [
  { key: "historic", name: "Historic", sp: 0, tiers: [{ t: 1, v: 10, at: "2026-06-25T00:00:00Z", legacy: true }] },
  { key: "later", name: "Later", sp: 0, tiers: [{ t: 1, v: 10, at: "2026-11-10T10:00:00Z", legacy: false }] },
  { key: "first", name: "First", sp: 0, tiers: [{ t: 1, v: 10, at: "2026-11-03T10:00:00Z", legacy: false }] },
  { key: "locked", name: "Locked", sp: 0, tiers: [{ t: 1, v: 9, at: null, legacy: false }] },
] } as AchievementDetail;

describe("achievement detail views", () => {
  it("keeps lifetime and seasonal achievement IDs correctly paired", () => {
    expect(achievementScopeId("vol_games_season", false)).toBe("vol_games_lifetime");
    expect(achievementScopeId("vol_games_lifetime", true)).toBe("vol_games_season");
    expect(achievementScopeId("base_play", true)).toBe("base_play_season");
    expect(achievementScopeId("base_play_season", false)).toBe("base_play");
  });
  it("counts historic holders but never ranks them before dated unlocks", () => {
    expect(tierHolders(data,1).map((p) => p.key)).toEqual(["first","later","historic"]);
    expect(tierHolders(data,2)).toEqual([]);
  });
  it("filters a tier without including locked players", () => {
    expect(tierHolders(data,1,"FIRST").map((p) => p.key)).toEqual(["first"]);
    expect(tierHolders(data,1,"locked")).toEqual([]);
  });
  it("explicitly labels unknown historic dates and displays reliable dates in UTC", () => {
    expect(unlockDate(data.holders[0]?.tiers[0])).toBe("Historic · date unavailable");
    expect(unlockDate(data.holders[2]?.tiers[0])).toContain("03 Nov 2026");
    expect(unlockDate(data.holders[2]?.tiers[0])).toContain("10:00 UTC");
    expect(unlockDate(undefined)).toBe("Not yet earned");
  });
  it("adds requirements to AP sources without changing rewards or counting locked tiers", () => {
    const result = apBreakdown([{ id: "vol_games_season", title: "Seasonal Grinder", is_seasonal: true, tiers: [
      { tier: "Bronze", is_unlocked: true, sp_reward: 25, req: "5 seasonal games", description: "Play 5 games this season." },
      { tier: "Silver", is_unlocked: false, sp_reward: 50, req: "20 seasonal games" },
    ] }], true);
    expect(result.total).toBe(25);
    expect(result.sources[0]?.requirement).toBe("Bronze: 5 seasonal games — Play 5 games this season.");
    expect(result.sources[0]?.id).toBe("vol_games_season");
  });
});
