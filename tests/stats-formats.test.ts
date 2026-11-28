import { describe, expect, it } from "vitest";
import { statsFormats, statsFormatSearch, selectedStatsFormat } from "../src/lib/stats-formats";

const formats = statsFormats([
  { id: 6, name: "Season 1 Part 2", board_type: "Uprising", start_date: "2026-11-22", expansions: ["Rise of IX", "Immortality to 11"] },
  { id: 5, name: "Season 1 Part 1", board_type: "Uprising", start_date: "2024-01-01", expansions: ["Immortality to 11"] },
]);

describe("Stats format shortcuts", () => {
  it("sets Season 1 Format 1 to Uprising with Immortality and without Ix", () => {
    expect(formats[0]).toMatchObject({ key: "5", version: "uprising", immortality: "true", riseOfIx: "false", baseLeaders: "false" });
  });

  it("sets Season 1 Format 2 to Uprising with both Immortality and Ix", () => {
    expect(formats[1]).toMatchObject({ key: "6", version: "uprising", immortality: "true", riseOfIx: "true", baseLeaders: "false" });
  });

  it.each([true, false])("preserves League-only selection %s and unrelated filters", (leagueOnly) => {
    const format = formats[1];
    if (!format) throw new Error("Missing Format 2");
    expect(statsFormatSearch({ leagueOnly, personal: true, player: "ReMarkable", epic: "true" }, format)).toEqual({
      leagueOnly, personal: true, player: "ReMarkable", immortality: "true", riseOfIx: "true", baseLeaders: "false",
    });
  });

  it("resets only format settings, leaving the selected match pool untouched", () => {
    expect(statsFormatSearch({ leagueOnly: true, sort: "wins", immortality: "true", riseOfIx: "true", baseLeaders: "false", epic: "true" }, null)).toEqual({ leagueOnly: true, sort: "wins" });
  });

  it("recognizes shared URLs but deselects a shortcut after a manual settings change", () => {
    const filters = { version: "uprising" as const, immortality: "true", riseOfIx: "true", baseLeaders: "false", epic: "any" };
    expect(selectedStatsFormat(formats, filters)).toBe("6");
    expect(selectedStatsFormat(formats, { ...filters, immortality: "false" })).toBe("");
  });
});