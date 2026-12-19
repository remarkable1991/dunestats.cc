import { describe, expect, it } from "vitest";
import { FORMAT_PLAYED_TIERS, STAR_LEADERS, leagueStars, starGames, starRank, starsFor, type StarGame } from "../src/lib/league-stars";

const formats = [
  { id: 5, name: "Season 1 Part 1", start_date: "2024-01-01T00:00:00Z", end_date: "2026-11-22T07:00:00Z" },
  { id: 6, name: "Season 1 Part 2", start_date: "2026-11-22T07:00:00Z", end_date: "2026-12-13T06:00:00Z" },
  { id: 7, name: "Season 1 Part 3", start_date: "2026-12-13T06:00:00Z", end_date: "2027-01-03T06:00:00Z" },
  { id: 8, name: "Season 1 Part 4", start_date: "2027-01-03T07:00:00Z", end_date: "2027-01-24T07:00:00Z" },
  { id: 9, name: "Season 2 Part 1", start_date: "2027-01-24T07:00:00Z", end_date: "2027-02-14T07:00:00Z" },
];
const now = Date.parse("2026-12-19T12:00:00Z");
const at = [Date.parse("2026-11-10T12:00:00Z"), Date.parse("2026-12-01T12:00:00Z"), Date.parse("2026-12-15T12:00:00Z"), Date.parse("2027-01-10T12:00:00Z")];
let seq = 0;
const game = (startedAt: number | null, over: Partial<StarGame> = {}): StarGame => ({ gameId: `g${seq++}`, startedAt, won: false, leader: null, opponents: [], ...over });
const many = (n: number, startedAt: number | null, over: Partial<StarGame> = {}) => Array.from({ length: n }, () => game(startedAt, over));
const total = (games: StarGame[]) => leagueStars(games, formats, 1, now).stars;

describe("League season stars", () => {
  it("gives the first star for the first League game", () => {
    expect(total([game(at[0] ?? null)])).toBe(1);
  });

  it("pays tiers of 1, 3, 5 and 10 stars gradually: one star per game from 10 to 20", () => {
    expect([0, 1, 5, 10, 11, 15, 20, 50].map((v) => starsFor(v, FORMAT_PLAYED_TIERS))).toEqual([0, 1, 4, 9, 10, 14, 19, 19]);
  });

  it("rewards 10 games in each format more than 50 games in one", () => {
    const spread = at.flatMap((time) => many(10, time));
    expect(total(spread)).toBe(36);
    expect(total(many(50, at[0] ?? null))).toBe(19);
  });

  it("counts a game for the format in force when it started and ignores other seasons' formats", () => {
    const result = leagueStars([game(at[2] ?? null, { won: true })], formats, 1, now);
    expect(result.formats.map((f) => [f.label, f.games, f.wins, f.status])).toEqual([
      ["Format 1", 0, 0, "past"], ["Format 2", 0, 0, "past"], ["Format 3", 1, 1, "active"], ["Format 4", 0, 0, "upcoming"],
    ]);
    expect(result.stars).toBe(2);
  });

  it("has 289 stars in a four-format season", () => {
    expect(leagueStars([], formats, 1, now).maxStars).toBe(289);
  });

  it("counts leaders for their own set, capped at 3 games and 2 wins per leader", () => {
    const base = STAR_LEADERS.base;
    const once = base.map((leader) => game(null, { leader }));
    expect(leagueStars(once, formats, 1, now).leaderSets[0]?.played.stars).toBe(3);
    const grind = many(30, null, { leader: base[0] ?? "", won: true });
    const set = leagueStars(grind, formats, 1, now).leaderSets[0];
    expect([set?.played.value, set?.won.value]).toEqual([3, 2]);
    const full = base.flatMap((leader) => many(3, null, { leader, won: true }));
    const done = leagueStars(full, formats, 1, now).leaderSets[0];
    expect([done?.played.stars, done?.won.stars]).toEqual([18, 15]);
  });

  it("treats both sides of Jessica as one of nine Uprising leaders", () => {
    expect(STAR_LEADERS.uprising).toHaveLength(9);
    const set = leagueStars([game(null, { leader: "Reverend Mother Jessica" }), game(null, { leader: "Lady Jessica" })], formats, 1, now).leaderSets[2];
    expect(set?.leaders.find((l) => l.name === "Lady Jessica")?.plays).toBe(2);
  });

  it("counts unique opponents and games against the three most-faced rivals", () => {
    const games = [...many(4, null, { opponents: ["a", "b", "c"] }), game(null, { opponents: ["a", "d", "e"] })];
    const result = leagueStars(games, formats, 1, now);
    expect(result.community.map((g) => [g.id, g.value, g.stars])).toEqual([["opponents", 5, 1], ["rivals", 13, 5]]);
    expect(result.rivals[0]).toEqual({ key: "a", games: 5 });
  });

  it("ranks at 25, 65, 120, 180 and 240 stars", () => {
    expect([0, 24, 25, 64, 65, 119, 120, 179, 180, 239, 240].map(starRank)).toEqual([
      null, null, "Bronze", "Bronze", "Silver", "Silver", "Gold", "Gold", "Platinum", "Platinum", "Diamond",
    ]);
    expect(leagueStars(many(20, at[0] ?? null), formats, 1, now).next).toEqual({ rank: "Bronze", at: 25, missing: 6 });
  });

  it("builds games from League rows, using the lobby start before the upload time", () => {
    const games = starGames(
      "Me",
      [{ game_id: "g", player_key: "me", won: true }, { game_id: "g", player_key: "Rival", won: false }],
      [{ game_id: "g", player_name: "ME", leader_name: "Paul Atreides" }],
      { g: "2026-12-14T00:00:00Z" },
      { g: { started_at: "2026-12-12T00:00:00Z", created_at: "2026-12-11T00:00:00Z" } },
    );
    expect(games).toEqual([{ gameId: "g", startedAt: Date.parse("2026-12-12T00:00:00Z"), won: true, leader: "Paul Atreides", opponents: ["rival"] }]);
  });
});
