import { describe, expect, it } from "vitest";
import { chunked, leaderNameFilter, normalizeLeaderName } from "@/lib/leader-data";

describe("leader page lookups", () => {
  it("builds a filter that matches stored spellings with quotes and apostrophes", () => {
    expect(leaderNameFilter(['Glossu "Beast" Rabban'])).toBe("leader_name.ilike.*glossu*beast*rabban*");
    expect(leaderNameFilter(["Muad'Dib"])).toBe("leader_name.ilike.*muad*dib*");
    expect(leaderNameFilter(["lady jessica", "reverend mother jessica"])).toBe(
      "leader_name.ilike.*lady*jessica*,leader_name.ilike.*reverend*mother*jessica*",
    );
    expect(normalizeLeaderName('"Princess" Yuna Moritani')).toBe("princess yuna moritani");
  });

  it("splits game ids into request-sized groups without losing any", () => {
    const ids = Array.from({ length: 250 }, (_, i) => `g${i}`);
    const groups = chunked(ids, 100);
    expect(groups.map((g) => g.length)).toEqual([100, 100, 50]);
    expect(groups.flat()).toEqual(ids);
  });
});
