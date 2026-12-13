import { describe, expect, it } from "vitest";
import { statsMatchList, type StatsMatchRow, type StatsLobbyTimes } from "../src/lib/stats-match-list";

const row = (id: string, player: string, date: string): StatsMatchRow => ({
  player_name: player, placement: 2, points: 10,
  games: { id, created_at: date, is_league: true },
});

describe("Stats contributing match list", () => {
  it("shows only supplied contributing rows, keeping the player, rank and VP", () => {
    const selected = row("selected-format", "Alice", "2026-12-12T08:00:00Z");
    expect(statsMatchList([selected], new Map())).toEqual([
      { id: "selected-format", player: "Alice", placement: 2, points: 10, at: Date.parse("2026-12-12T08:00:00Z"), timeLabel: "Reported" },
    ]);
  });

  it("sorts League games by start time instead of a late report", () => {
    const starts: StatsLobbyTimes = new Map([["late-report", { started_at: "2026-12-12T05:00:00Z", created_at: null }]]);
    const list = statsMatchList([
      row("late-report", "Alice", "2026-12-13T08:00:00Z"),
      row("newer-game", "Bob", "2026-12-12T08:00:00Z"),
    ], starts);
    expect(list.map((match) => match.id)).toEqual(["newer-game", "late-report"]);
    expect(list[1]?.timeLabel).toBe("Started");
  });

  it("uses the public match code for inspection links while resolving start times by internal ID", () => {
    const result = row("internal-id", "Alice", "2026-12-13T08:00:00Z");
    result.games = { ...result.games!, public_match_id: "MEEKER-CHOAM-7705" };
    const starts: StatsLobbyTimes = new Map([["internal-id", { started_at: "2026-12-12T05:00:00Z", created_at: null }]]);
    expect(statsMatchList([result], starts)[0]).toMatchObject({ id: "MEEKER-CHOAM-7705", at: Date.parse("2026-12-12T05:00:00Z"), timeLabel: "Started" });
  });

  it("retains separate picks from the same match instead of hiding a duplicate leader report", () => {
    expect(statsMatchList([row("same-game", "Alice", "2026-12-12"), row("same-game", "Bob", "2026-12-12")], new Map()).map((match) => match.player)).toEqual(["Alice", "Bob"]);
  });

  it("handles missing dates without dropping an inspectable match", () => {
    const result = row("unknown-date", "Alice", "invalid");
    expect(statsMatchList([result], new Map())[0]?.at).toBeNull();
  });
});