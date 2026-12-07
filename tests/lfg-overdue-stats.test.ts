import { describe, expect, it } from "vitest";
import { completeStatsCount, latestStatsByPlayer, notPlayedLocked, prefillRows } from "@/lib/lfg-overdue";

const rep = (player_name: string, action: "history" | "not_played", s: Partial<{ leader_name: string; points: number; placement: number }> = {}, created_at = "2026-12-06T10:00:00Z") =>
  ({ player_name, action, created_at, leader_name: s.leader_name ?? null, points: s.points ?? null, placement: s.placement ?? null });

describe("overdue League stats", () => {
  it("locks 'not played' once any Game History exists", () => {
    expect(notPlayedLocked([rep("A", "not_played")])).toBe(false);
    expect(notPlayedLocked([rep("A", "history")])).toBe(true);
  });
  it("prefills reported players and keeps others", () => {
    const stats = latestStatsByPlayer([rep("Bob", "history", { leader_name: "Paul Atreides", points: 11, placement: 1 })]);
    const rows = [{ placement: 1, player_name: "Ann", leader_name: "", points: 0 }, { placement: 2, player_name: "bob", leader_name: "", points: 0 }];
    const out = prefillRows(rows, stats);
    expect(out.find((r) => r.player_name === "bob")).toMatchObject({ leader_name: "Paul Atreides", points: 11 });
    expect(out.find((r) => r.player_name === "Ann")?.leader_name).toBe("");
  });
  it("counts only fully recorded players", () => {
    const stats = latestStatsByPlayer([rep("A", "history", { leader_name: "X", points: 9, placement: 2 }), rep("B", "history", { points: 5 })]);
    expect(completeStatsCount(stats)).toBe(1);
  });
});

describe("admin seat lookup", () => {
  const seats = [{ name: "shipitholla", playerKey: "shipitholla" }, { name: "Miguel", playerKey: "miguel el grande" }, { name: "Unknown player name", playerKey: null }];
  it("finds a seat by its shown name or player key", async () => {
    const { findSeatByName } = await import("@/lib/lfg-overdue");
    expect(findSeatByName(seats, " MIGUEL ")?.name).toBe("Miguel");
    expect(findSeatByName(seats, "miguel el grande")?.name).toBe("Miguel");
  });
  it("never matches an unresolved seat", async () => {
    const { findSeatByName } = await import("@/lib/lfg-overdue");
    expect(findSeatByName(seats, "Unknown player name")).toBeUndefined();
    expect(findSeatByName(seats, "nobody")).toBeUndefined();
  });
});
