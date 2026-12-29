import { describe, expect, it, vi } from "vitest";
import { resolveEventText, seatedUuidNames, settle, titleKeys, unresolvedEventUuids, withTimeout } from "@/lib/lfg-lobby-load";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";

describe("lobby page loading", () => {
  it("gives up on a stalled request instead of waiting forever", async () => {
    vi.useFakeTimers();
    const stalled = withTimeout(new Promise<number>(() => {}), 1000);
    const check = expect(stalled).rejects.toThrow("took too long");
    await vi.advanceTimersByTimeAsync(1000);
    await check;
    vi.useRealTimers();
  });

  it("passes a finished request through and throws a returned database error", async () => {
    await expect(withTimeout(Promise.resolve(7), 1000)).resolves.toBe(7);
    await expect(settle(Promise.resolve({ data: [1], error: null }))).resolves.toEqual([1]);
    await expect(settle(Promise.resolve({ data: null, error: { message: "denied" } }))).rejects.toThrow("denied");
  });

  it("looks up only account ids the seated players do not explain", () => {
    const known = seatedUuidNames({ web_player_ids: [A.toUpperCase(), null], web_player_names: [" Paul ", "x"] });
    expect(known).toEqual({ [A]: "Paul" });
    const events = [
      { actor_name: A, detail: `${B.toUpperCase()} joined` },
      { actor_name: null, detail: `${B} left` },
    ];
    expect(unresolvedEventUuids(events, known)).toEqual([B]);
    expect(resolveEventText(`${A} kicked ${B}`, { ...known, [B]: "Jessica" })).toBe("Paul kicked Jessica");
    expect(resolveEventText(`${B} left`, known)).toBe(`${B} left`);
  });

  it("asks for title colors of the listed players only, once each", () => {
    expect(titleKeys([" Sethiak98 ", "sethiak98", null, "", "Bee"])).toEqual(["bee", "sethiak98"]);
  });
});
