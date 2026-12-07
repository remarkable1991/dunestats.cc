import { describe, expect, it } from "vitest";
import { duplicateLeaders } from "@/lib/duplicate-leaders";
import { UNKNOWN_LEADER, isCanonicalLeader, isUnknownLeader, leaderForSave } from "@/lib/leader-translate";

describe("unknown leader", () => {
  it("is saved without a leader so it counts toward no leader's stats", () => {
    expect(leaderForSave(UNKNOWN_LEADER)).toBe("");
    expect(leaderForSave(" unknown LEADER ")).toBe("");
    expect(leaderForSave("Paul Atreides")).toBe("Paul Atreides");
    expect(isCanonicalLeader(UNKNOWN_LEADER)).toBe(false);
    expect(isUnknownLeader("Paul Atreides")).toBe(false);
  });
  it("may be picked by several players without a duplicate warning", () => {
    expect(duplicateLeaders([UNKNOWN_LEADER, UNKNOWN_LEADER, UNKNOWN_LEADER, UNKNOWN_LEADER])).toEqual([]);
    expect(duplicateLeaders([UNKNOWN_LEADER, UNKNOWN_LEADER, "Paul Atreides", "Paul Atreides"])).toEqual(["Paul Atreides"]);
  });
});
