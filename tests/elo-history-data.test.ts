import { describe, expect, it } from "vitest";
import { fetchHistoryBatches } from "@/lib/elo-history-data";

describe("profile history loading", () => {
  it("loads a small profile in one request without a count lookup", async () => {
    const ids = Array.from({ length: 80 }, (_, i) => `g${i}`);
    const requests: string[][] = [];
    const result = await fetchHistoryBatches(ids, async (batch) => {
      requests.push(batch);
      return { data: batch, error: null };
    });
    expect(requests).toEqual([ids]);
    expect(result).toEqual(ids);
  });

  it("loads all 730 games of a large profile with at most 100 ids per request", async () => {
    const ids = Array.from({ length: 730 }, (_, i) => `g${i}`);
    const requests: string[][] = [];
    const result = await fetchHistoryBatches([...ids, "g0"], async (batch) => {
      requests.push(batch);
      return { data: batch, error: null };
    });
    expect(requests.map((batch) => batch.length)).toEqual([100, 100, 100, 100, 100, 100, 100, 30]);
    expect(result).toEqual(ids);
  });

  it("does not query an empty profile", async () => {
    let calls = 0;
    expect(await fetchHistoryBatches([], async () => {
      calls++;
      return { data: [], error: null };
    })).toEqual([]);
    expect(calls).toBe(0);
  });

  it("reports failed reads instead of presenting incomplete history as no games", async () => {
    await expect(fetchHistoryBatches(["g1"], async () => ({ data: null, error: new Error("Read failed") })))
      .rejects.toThrow("Read failed");
  });
});