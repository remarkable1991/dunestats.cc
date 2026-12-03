import { describe, expect, it } from "vitest";
import { isOverdueLeague, OVERDUE_MS } from "../src/lib/lfg-overdue";

const now = Date.parse("2026-12-03T12:00:00Z");
const base = { is_league: true, status: "started", linked_game_id: null, created_at: "2026-12-03T00:00:00Z" };
const started = (msAgo: number) => new Date(now - msAgo).toISOString();

describe("isOverdueLeague", () => {
  it("flags a started unlinked League game after 3 hours", () => {
    expect(isOverdueLeague({ ...base, started_at: started(OVERDUE_MS + 1) }, now)).toBe(true);
  });
  it("waits until 3 hours have passed", () => {
    expect(isOverdueLeague({ ...base, started_at: started(OVERDUE_MS - 60_000) }, now)).toBe(false);
  });
  it("never flags casual games", () => {
    expect(isOverdueLeague({ ...base, is_league: false, started_at: started(OVERDUE_MS * 3) }, now)).toBe(false);
  });
  it("ignores games that already have a result or were cancelled", () => {
    expect(isOverdueLeague({ ...base, linked_game_id: "g", started_at: started(OVERDUE_MS * 2) }, now)).toBe(false);
    expect(isOverdueLeague({ ...base, status: "cancelled", started_at: started(OVERDUE_MS * 2) }, now)).toBe(false);
  });
});
