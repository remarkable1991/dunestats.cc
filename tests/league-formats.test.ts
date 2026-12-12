import { describe, expect, it } from "vitest";
import { inFormatWindow, leagueFormatAt, leagueFormatInfos, leagueFormatProblems, leagueGameStart, type LeagueFormatRow } from "../src/lib/league-formats";
import { statsFormats, statsFormatSearch } from "../src/lib/stats-formats";

const row = (over: Partial<LeagueFormatRow> & Pick<LeagueFormatRow, "id" | "name">): LeagueFormatRow => ({
  board_type: "Uprising", expansions: [], modules: [], mode: null, start_date: "2026-11-22T07:00:00Z", end_date: "2026-12-13T06:00:00Z", url: null, ...over,
});
const rows = [
  row({ id: 5, name: "Season 1 Part 1", expansions: ["Immortality to 11"], mode: "CHOAM Module", start_date: "2024-01-01T00:00:00Z", end_date: "2026-11-22T07:00:00Z" }),
  row({ id: 6, name: "Season 1 Part 2", expansions: ["Rise of IX", "Immortality to 11"] }),
  row({ id: 7, name: "Season 1 Part 3", board_type: "Base game", expansions: ["Rise of IX", "Immortality to 11"], start_date: "2026-12-13T06:00:00Z", end_date: "2027-01-03T06:00:00Z" }),
];
const seasons = [{ id: 1, starts_at: "2026-11-01T07:00:00Z", ends_at: "2027-01-24T07:00:00Z" }];
const now = Date.parse("2026-12-10T18:00:00Z");

describe("League formats", () => {
  const infos = leagueFormatInfos(rows, seasons, now);

  it("marks past, active and upcoming formats with days remaining", () => {
    expect(infos.map((info) => [info.id, info.status, info.days])).toEqual([[5, "past", null], [6, "active", 3], [7, "upcoming", 3]]);
  });

  it("never starts a format before its season", () => {
    expect(infos[0]?.start).toBe("2026-11-01T07:00:00.000Z");
  });

  it("expects 14 leaders on the base board with Rise of Ix: 8 base and 6 Ix", () => {
    const part3 = infos[2];
    expect(part3?.leaderGroups.map((group) => [group.group, group.leaders.length])).toEqual([["base", 8], ["ix", 6]]);
    expect(part3?.leaderCount).toBe(14);
    expect(part3?.board).toBe("Base game");
  });

  it("gives the base board with Rise of Ix a shortcut to the Rise of Ix stats with Immortality", () => {
    const format = statsFormats(rows).find((item) => item.key === "7");
    expect(format).toMatchObject({ label: "S1 Format 3", version: "ix", immortality: "true" });
    expect(statsFormatSearch({}, format ?? null)).toEqual({ immortality: "true" });
  });

  it("lists CHOAM from the mode once beside the expansions", () => {
    expect(infos[0]?.extras).toEqual(["Immortality to 11", "CHOAM Module"]);
  });
});

describe("League game start decides the format", () => {
  const at = (iso: string) => leagueFormatAt(rows, Date.parse(iso))?.id ?? null;

  it("switches format exactly at the scheduled minute", () => {
    expect(at("2026-12-13T05:59:59Z")).toBe(6);
    expect(at("2026-12-13T06:00:00Z")).toBe(7);
    expect(at("2027-01-03T06:00:00Z")).toBeNull();
  });

  it("uses the lobby start, then lobby creation, then the upload time", () => {
    const upload = "2026-12-13T09:00:00Z";
    expect(leagueGameStart({ started_at: "2026-12-13T05:30:00Z", created_at: "2026-12-13T05:00:00Z" }, upload)).toBe(Date.parse("2026-12-13T05:30:00Z"));
    expect(leagueGameStart({ started_at: null, created_at: "2026-12-13T05:00:00Z" }, upload)).toBe(Date.parse("2026-12-13T05:00:00Z"));
    expect(leagueGameStart(undefined, upload)).toBe(Date.parse(upload));
    expect(leagueGameStart(undefined, null)).toBeNull();
  });

  it("keeps a game started before the switch in the old format even when reported later", () => {
    const started = leagueGameStart({ started_at: "2026-12-13T05:30:00Z" }, "2026-12-13T09:00:00Z");
    expect(inFormatWindow(rows[1]!, started)).toBe(true);
    expect(inFormatWindow(rows[2]!, started)).toBe(false);
    expect(inFormatWindow(rows[2]!, null)).toBe(true);
  });
});

describe("Saving a League format", () => {
  const draft = { ...rows[2]!, id: null, name: "Season 1 Part 4", start_date: "2027-01-03T06:00:00Z", end_date: "2027-01-24T07:00:00Z" };

  it("accepts a format that starts when the previous one ends", () => {
    expect(leagueFormatProblems(draft, rows)).toEqual([]);
  });

  it("rejects overlapping dates, but not against the format being edited", () => {
    expect(leagueFormatProblems({ ...draft, start_date: "2027-01-02T06:00:00Z" }, rows)).toEqual(["The dates overlap with Season 1 Part 3."]);
    expect(leagueFormatProblems({ ...rows[2]!, end_date: "2027-01-10T06:00:00Z" }, rows)).toEqual([]);
  });

  it("rejects an end before the start and a missing name", () => {
    expect(leagueFormatProblems({ ...draft, name: " ", end_date: draft.start_date }, rows)).toEqual(["Give the format a name.", "The end must be after the start."]);
  });
});
