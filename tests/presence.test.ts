import { describe, expect, it } from "vitest";
import { presenceOf } from "../src/lib/presence";
const now = Date.parse("2026-12-02T12:00:00Z");
const ago = (ms: number) => new Date(now - ms).toISOString();
describe("presenceOf", () => {
  it("online within 5 minutes", () => expect(presenceOf(ago(4 * 60_000), now).kind).toBe("online"));
  it("recent after 5 minutes", () => expect(presenceOf(ago(12 * 60_000), now).label).toBe("Active 12m ago"));
  it("offline after a day", () => expect(presenceOf(ago(3 * 86_400_000), now)).toEqual({ kind: "offline", label: "Last seen 3d ago" }));
  it("unknown without data", () => expect(presenceOf(null, now).kind).toBe("unknown"));
});
