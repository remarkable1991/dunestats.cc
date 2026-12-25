import { describe, expect, it } from "vitest";
import { rankRewardRows, starTotals, type StarInput } from "../src/lib/rewards-rankings";
import { leagueStars, totalLeagueStars, type StarFormatRow } from "../src/lib/league-stars";

const formats: StarFormatRow[] = [
  { id: 1, name: "Season 1 Part 1", start_date: "2026-11-01T00:00:00Z", end_date: "2026-12-01T00:00:00Z" },
  { id: 2, name: "Season 2 Part 1", start_date: "2027-01-24T00:00:00Z", end_date: "2027-02-24T00:00:00Z" },
];
const input: StarInput = { player_key: "one", season: 1, formats: [{ id: 1, plays: 1, wins: 0 }], leaders: [], opponents: 0, rivals: 0, days: 1, streak: 1 };

describe("reward rankings", () => {
  it("gives the first League game its star, using the profile score", () => {
    const game = { gameId: "first", startedAt: Date.parse("2026-11-02T12:00:00Z"), won: false, leader: null, opponents: [] };
    const profile = leagueStars([game], formats, 1, Date.parse("2026-11-03T12:00:00Z"));
    expect(totalLeagueStars(input, formats, 1)).toBe(1);
    expect(starTotals([input], formats).get("one")?.value).toBe(profile.stars);
  });
  it("sums seasonal League stars for the lifetime view without merging goals", () => {
    const next = { ...input, season: 2, formats: [{ id: 2, plays: 1, wins: 0 }] };
    expect(starTotals([input, next], formats).get("one")?.value).toBe(2);
  });
  it("does not count formats from another season", () => {
    expect(totalLeagueStars(input, formats, 2)).toBe(0);
  });
  it("keeps stars beyond Diamond without capping the ranking", () => {
    const rich = { ...input, formats: [{ id: 1, plays: 50, wins: 25 }], opponents: 100, rivals: 100, days: 100, streak: 40 };
    expect(starTotals([rich], formats).get("one")?.value).toBe(114);
    const ranked = rankRewardRows([{ player_key: "one", display_name: "One", value: 210, tier: "Diamond" }]);
    expect(ranked[0]?.value).toBe(210);
  });
  it("uses shared competition ranks and stable tie ordering", () => {
    const rows = rankRewardRows([
      { player_key: "b", display_name: "B", value: 50, tier: null },
      { player_key: "a", display_name: "A", value: 50, tier: null },
      { player_key: "c", display_name: "C", value: 20, tier: null },
      { player_key: "zero", display_name: "Zero", value: 0, tier: null },
    ]);
    expect(rows.map((r) => [r.player_key, r.rank])).toEqual([["a", 1], ["b", 1], ["c", 3]]);
    expect(rows.filter((r) => r.player_key === "c")[0]?.rank).toBe(3);
  });
});