import { describe, expect, test } from "vitest";
import { comparePotentialDuplicate, duplicateNameKey, findDuplicatePairs, type DuplicateGame, type DuplicateResultRow } from "../src/lib/duplicate-match";

const players = [
  { placement: 1, player_name: "Lfcazn", leader_name: "Muad'Dib", points: 14 },
  { placement: 2, player_name: "Gatti", leader_name: "Gurney Halleck", points: 12 },
  { placement: 3, player_name: "eldercato", leader_name: "Staban Tuek", points: 12 },
  { placement: 4, player_name: "Mercury", leader_name: "Feyd-Rautha", points: 9 },
] satisfies DuplicateResultRow[];

function game(id: string, created_at: string, rows: DuplicateResultRow[] = players): DuplicateGame {
  return { id, public_match_id: id.toUpperCase(), created_at, created_by: null, game_results: rows };
}

describe("duplicate match detection", () => {
  test("4/4 normalized players warn even when leaders and VP differ", () => {
    const changed = players.map((row, index) => ({ ...row, leader_name: index === 0 ? "Different" : row.leader_name, points: row.points + 1 }));
    const match = comparePotentialDuplicate(game("new", "2026-12-05T10:05:00Z", changed), game("old", "2026-12-02T03:18:00Z"));
    expect(match?.strength).toBe("all_players");
    expect(match?.matchCount).toBe(4);
    expect(match?.exactScorecard).toBe(false);
  });

  test("accents, spacing and OCR-confusable glyphs normalize to the same player", () => {
    expect(duplicateNameKey(" Ámen hotep ")).toBe(duplicateNameKey("Amenhotep"));
    expect(duplicateNameKey("Ifcazn")).toBe(duplicateNameKey("lfcazn"));
    expect(duplicateNameKey("MERCURY")).toBe(duplicateNameKey("mercury"));
  });

  test("3/4 players require the same winner and shared placements and VP", () => {
    const changed = players.map((row, index) => index === 3 ? { ...row, player_name: "Guest Name" } : row);
    const match = comparePotentialDuplicate(game("new", "2026-12-05T10:05:00Z", changed), game("old", "2026-12-02T03:18:00Z"));
    expect(match?.strength).toBe("strong_candidate");
    expect(match?.matchCount).toBe(3);
  });

  test("3/4 players with different shared scores are not flagged", () => {
    const changed = players.map((row, index) => index === 1 ? { ...row, points: 10 } : index === 3 ? { ...row, player_name: "Guest Name" } : row);
    expect(comparePotentialDuplicate(game("new", "2026-12-05T10:05:00Z", changed), game("old", "2026-12-02T03:18:00Z"))).toBeNull();
  });

  test("3/4 candidates expire after fourteen days but complete lineups do not", () => {
    const changed = players.map((row, index) => index === 3 ? { ...row, player_name: "Guest Name" } : row);
    const older = game("old", "2026-11-01T03:18:00Z");
    expect(comparePotentialDuplicate(game("new", "2026-12-05T10:05:00Z", changed), older)).toBeNull();
    expect(comparePotentialDuplicate(game("new", "2026-12-05T10:05:00Z"), older)?.strength).toBe("all_players");
  });

  test("two shared players never make a duplicate candidate", () => {
    const changed = players.map((row, index) => index > 1 ? { ...row, player_name: `Guest ${index}` } : row);
    expect(comparePotentialDuplicate(game("new", "2026-12-05T10:05:00Z", changed), game("old", "2026-12-02T03:18:00Z"))).toBeNull();
  });

  test("both games in a detected pair link to each other", () => {
    const first = game("first", "2026-12-05T10:04:00Z");
    const second = game("second", "2026-12-05T10:05:00Z");
    const pairs = findDuplicatePairs([first, second]);
    expect(pairs.get(first.id)?.game.id).toBe(second.id);
    expect(pairs.get(second.id)?.game.id).toBe(first.id);
  });
});
