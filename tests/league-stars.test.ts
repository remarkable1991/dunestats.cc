import { describe, expect, it } from "vitest";
import { ACTIVE_DAY_TIERS, STREAK_TIERS, FORMAT_PLAYED_TIERS, STAR_LEADERS, leagueDaily, leagueStars, rankMeter, starGames, starRank, starsFor, type StarGame } from "../src/lib/league-stars";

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
    const result = leagueStars(spread, formats, 1, now);
    expect(result.formats.reduce((sum, format) => sum + format.played.stars, 0)).toBe(36);
    expect(total(spread)).toBeGreaterThan(total(many(50, at[0] ?? null)));
    expect(total(many(50, at[0] ?? null))).toBe(19);
  });

  it("counts a game for the format in force when it started and ignores other seasons' formats", () => {
    const result = leagueStars([game(at[2] ?? null, { won: true })], formats, 1, now);
    expect(result.formats.map((f) => [f.label, f.games, f.wins, f.status])).toEqual([
      ["Format 1", 0, 0, "past"], ["Format 2", 0, 0, "past"], ["Format 3", 1, 1, "active"], ["Format 4", 0, 0, "upcoming"],
    ]);
    expect(result.stars).toBe(2);
  });

  it("has 327 stars in a four-format season including two daily goals", () => {
    expect(leagueStars([], formats, 1, now).maxStars).toBe(327);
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
    expect(result.community.map((g) => [g.id, g.value, g.stars])).toEqual([["opponents", 5, 0], ["rivals", 13, 5]]);
    expect(result.rivals[0]).toEqual({ key: "a", games: 5 });
  });

  it("ranks at 5, 10, 40, 80 and 120 stars and keeps counting past the top rank", () => {
    expect([0, 4, 5, 9, 10, 39, 40, 79, 80, 119, 120, 300].map(starRank)).toEqual([
      null, null, "Bronze", "Bronze", "Silver", "Silver", "Gold", "Gold", "Platinum", "Platinum", "Diamond", "Diamond",
    ]);
    expect(leagueStars(many(20, at[0] ?? null), formats, 1, now).next).toEqual({ rank: "Gold", at: 40, missing: 21 });
    const top = leagueStars(at.flatMap((time) => many(20, time, { won: true })), formats, 1, Date.parse("2027-01-20T00:00:00Z"));
    expect([top.stars, top.rank, top.next]).toEqual([153, "Diamond", null]); // 4 x 38 format stars + 1 for four days played
  });

  it("needs 12, 30, 60 and 85 different opponents, matching the rivalry steps in difficulty", () => {
    const faced = (n: number) => leagueStars(Array.from({ length: n }, (_, i) => game(null, { opponents: [`o${i}`] })), formats, 1, now).community[0];
    expect([11, 12, 30, 60, 85, 150].map((n) => [faced(n)?.tier ?? null, faced(n)?.stars])).toEqual([
      [null, 0], ["Bronze", 1], ["Silver", 4], ["Gold", 9], ["Platinum", 19], ["Platinum", 19],
    ]);
  });

  it("shows one big star per 5 stars between the current rank and the next", () => {
    expect(rankMeter(0)).toEqual({ rank: null, next: "Bronze", from: 0, to: 5, filled: 0, slots: [5], extra: 0 });
    expect(rankMeter(7)).toEqual({ rank: "Bronze", next: "Silver", from: 5, to: 10, filled: 2, slots: [5], extra: 0 });
    const gold = rankMeter(52);
    expect([gold.rank, gold.next, gold.from, gold.to, gold.filled, gold.slots.length]).toEqual(["Gold", "Platinum", 40, 80, 12, 8]);
    expect(rankMeter(10).slots).toHaveLength(6);
    const top = rankMeter(253);
    expect([top.rank, top.next, top.filled, top.slots.length, top.extra]).toEqual(["Diamond", null, 40, 8, 133]);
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

  it("counts distinct UTC game-start days, not multiple games, unknown dates or future games", () => {
    const dates = ["2026-12-16T00:01:00Z", "2026-12-16T23:59:00Z", "2026-12-17T00:00:00Z", "2026-12-20T00:00:00Z"];
    const result = leagueDaily([...dates.map((date) => game(Date.parse(date))), game(null)], now);
    expect(result).toEqual({ activeDays: 2, bestStreak: 2, currentStreak: 0 });
  });

  it("keeps a current streak from yesterday and resets after a missed UTC day without losing the best", () => {
    const games = [16, 17, 18].map((day) => game(Date.parse(`2026-12-${day}T12:00:00Z`)));
    expect(leagueDaily(games, now)).toEqual({ activeDays: 3, bestStreak: 3, currentStreak: 3 });
    expect(leagueDaily(games, Date.parse("2026-12-20T00:00:00Z")).currentStreak).toBe(0);
    expect(leagueDaily([...games, game(now)], now)).toEqual({ activeDays: 4, bestStreak: 4, currentStreak: 4 });
  });

  it("awards active-day goals at 3/10/25/45 and streak goals at 3/7/14/21 with gradual 1/3/5/10 payouts", () => {
    expect([3, 10, 25, 45, 60].map((value) => starsFor(value, ACTIVE_DAY_TIERS))).toEqual([1, 4, 9, 19, 19]);
    expect([3, 7, 14, 21, 30].map((value) => starsFor(value, STREAK_TIERS))).toEqual([1, 4, 9, 19, 19]);
    const games = [16, 17, 18].map((day) => game(Date.parse(`2026-12-${day}T12:00:00Z`)));
    expect(leagueStars(games, formats, 1, now).daily.goals.map((goal) => goal.stars)).toEqual([1, 1]);
  });

  it("suggests only legal unfinished leaders in the current format, least-played first", () => {
    const rows = formats.map((format) => ({ ...format, board_type: "Base game", expansions: ["Rise of Ix"] }));
    const games = many(3, at[2] ?? null, { leader: "Paul Atreides", won: true });
    const result = leagueStars(games, rows, 1, now);
    expect(result.activeFormat).toBe("Format 3");
    expect(result.tips).toHaveLength(3);
    for (const tip of result.tips) {
      expect([...STAR_LEADERS.base, ...STAR_LEADERS.ix]).toContain(tip.name);
      expect(tip.plays).toBe(0);
      expect(tip.wins).toBe(0);
      expect(tip.name).not.toBe("Paul Atreides");
    }
    const full = [...STAR_LEADERS.base, ...STAR_LEADERS.ix].flatMap((leader) => many(3, at[2] ?? null, { leader, won: true }));
    expect(leagueStars(full, rows, 1, now).tips).toEqual([]);
    expect(leagueStars([], rows, 1, Date.parse("2027-01-03T06:30:00Z")).activeFormat).toBeNull();
  });
});
