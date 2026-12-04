import { describe, expect, it } from "vitest";
import { needsVoidVote, voidRoster } from "../src/lib/league-void";

describe("league void roster", () => {
  it("shows each roster player's vote and marks the rest as awaiting", () => {
    const r = voidRoster(["Re Markable", "Tomson", "24601"], [
      { player_key: "remarkable", player_name: "ReMarkable", vote: "agree" },
      { player_key: "tomson", player_name: "tomson", vote: "disagree" },
    ]);
    expect(r).toEqual([
      { name: "Re Markable", vote: "agree" },
      { name: "Tomson", vote: "disagree" },
      { name: "24601", vote: null },
    ]);
  });

  it("asks a user to vote only until they have voted", () => {
    const votes = [{ player_key: "a", player_name: "A", vote: "agree" as const, user_id: "u1" }];
    expect(needsVoidVote(votes, "u1")).toBe(false);
    expect(needsVoidVote(votes, "u2")).toBe(true);
    expect(needsVoidVote(votes, null)).toBe(false);
  });
});
