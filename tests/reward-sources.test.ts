import { describe, expect, it } from "vitest";
import { apBreakdown, spBreakdown } from "../src/lib/reward-sources";

describe("reward source breakdowns", () => {
  it("keeps recorded SP, counts and negative reversals, sorted largest first", () => {
    const result = spBreakdown({ total: 120, event_total: 120, other: 0, sources: [
      { action_type: "substitution_revert", events: 1, sp: -50 },
      { action_type: "match_start_base", events: 3, sp: 150 },
      { action_type: "match_participation", events: 1, sp: 20 },
    ] });
    expect(result.sources.map((s) => s.amount)).toEqual([150, 20, -50]);
    expect(result.sources[0]?.label).toBe("Match start");
    expect(result.sources.reduce((sum, s) => sum + s.amount, 0)).toBe(result.total);
  });
  it("includes legacy amounts once and labels unexplained balance adjustments", () => {
    const result = spBreakdown({ total: 70, event_total: 80, other: -10, sources: [{ action_type: "match_participation", is_legacy: true, events: 4, sp: 80 }] });
    expect(result.sources[0]).toMatchObject({ label: "Legacy · Match participation", amount: 80, count: 4 });
    expect(result.sources[1]).toMatchObject({ label: "Other adjustments", amount: -10 });
    expect(result.sources.reduce((sum, s) => sum + s.amount, 0)).toBe(70);
  });
  const achievements = [
    { id: "one", title: "One", is_seasonal: false, tiers: [{ tier: "Bronze", is_unlocked: true, sp_reward: 50 }, { tier: "Gold", is_unlocked: false, sp_reward: 250 }, { tier: "Silver", is_unlocked: true, sp_reward: 100 }] },
    { id: "season", title: "Season", is_seasonal: true, tiers: [{ tier: "Bronze", is_unlocked: true, sp_reward: 25 }] },
    { id: "unpaid", title: "No reward", tiers: [{ tier: "Bronze", is_unlocked: true }] },
  ];
  it("groups lifetime AP by achievement using only unlocked rewarded tiers", () => {
    expect(apBreakdown(achievements, false)).toMatchObject({ total: 150, sources: [{ id: "one", count: 2, amount: 150 }] });
  });
  it("keeps seasonal AP separate from lifetime and does not pay actual SP", () => {
    expect(apBreakdown(achievements, true)).toMatchObject({ total: 25, sources: [{ id: "season", count: 1, amount: 25 }] });
    expect(achievements[0]?.tiers[0]?.sp_reward).toBe(50);
  });
});