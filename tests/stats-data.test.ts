import { describe, expect, it } from "vitest";
import { remainingPageStarts } from "../src/lib/paged-fetch";
import { statsSelect } from "../src/lib/stats-data";

describe("stats data loading", () => {
  it("requests every remaining page exactly once", () => {
    expect(remainingPageStarts(21516, 1000)).toHaveLength(21);
    expect(remainingPageStarts(21516, 1000).at(-1)).toBe(21000);
    expect(remainingPageStarts(2000, 1000)).toEqual([1000]);
    expect(remainingPageStarts(1000, 1000)).toEqual([]);
    expect(remainingPageStarts(640, 640)).toEqual([]);
  });

  it("keeps resource and faction columns out of Basic Stats", () => {
    expect(statsSelect(false)).not.toContain("fremen_level");
    expect(statsSelect(false)).toContain("has_base_leaders");
    expect(statsSelect(true)).toContain("fremen_level");
    expect(statsSelect(true)).toContain("ai_scan_status");
  });
});
