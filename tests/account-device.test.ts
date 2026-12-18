import { describe, expect, it } from "vitest";
import { dismissMergeHint, mergeHint, nextDeviceAccount, readDeviceAccount, readDismissals } from "../src/lib/account-device";

const NOW = 1_800_000_000_000;
const DAY = 86_400_000;
const device = { userId: "claimed", name: "Shipitholla", seenAt: NOW };

describe("same-device merge suggestion", () => {
  it("suggests merging when an account without a claimed name signs in where a claimed one was used", () => {
    expect(mergeHint({ userId: "other", claimedNames: [], device, dismissals: {}, now: NOW })).toBe("Shipitholla");
  });

  it("stays quiet for the same account, an account with a name, a signed-out visitor or an unknown claim state", () => {
    expect(mergeHint({ userId: "claimed", claimedNames: [], device, dismissals: {}, now: NOW })).toBeNull();
    expect(mergeHint({ userId: "other", claimedNames: ["Jamil"], device, dismissals: {}, now: NOW })).toBeNull();
    expect(mergeHint({ userId: null, claimedNames: [], device, dismissals: {}, now: NOW })).toBeNull();
    expect(mergeHint({ userId: "other", claimedNames: null, device, dismissals: {}, now: NOW })).toBeNull();
    expect(mergeHint({ userId: "other", claimedNames: [], device: null, dismissals: {}, now: NOW })).toBeNull();
  });

  it("hides for 14 days after Not now, and for good after Don't ask again", () => {
    const snoozed = dismissMergeHint({}, "other", NOW, false);
    expect(mergeHint({ userId: "other", claimedNames: [], device, dismissals: snoozed, now: NOW + 13 * DAY })).toBeNull();
    expect(mergeHint({ userId: "other", claimedNames: [], device, dismissals: snoozed, now: NOW + 15 * DAY })).toBe("Shipitholla");
    const never = dismissMergeHint(snoozed, "other", NOW, true);
    expect(mergeHint({ userId: "other", claimedNames: [], device, dismissals: never, now: NOW + 999 * DAY })).toBeNull();
    expect(mergeHint({ userId: "third", claimedNames: [], device, dismissals: never, now: NOW })).toBe("Shipitholla");
  });

  it("remembers only accounts with a claimed name and keeps the earlier one otherwise", () => {
    expect(nextDeviceAccount(null, "claimed", ["Shipitholla"], NOW)).toEqual(device);
    expect(nextDeviceAccount(device, "other", [], NOW + 5)).toEqual(device);
    expect(nextDeviceAccount(null, "other", [], NOW)).toBeNull();
  });

  it("forgets a remembered account after 90 days and ignores damaged storage", () => {
    expect(readDeviceAccount(JSON.stringify(device), NOW + 89 * DAY)).toEqual(device);
    expect(readDeviceAccount(JSON.stringify(device), NOW + 91 * DAY)).toBeNull();
    expect(readDeviceAccount("{bad", NOW)).toBeNull();
    expect(readDeviceAccount(JSON.stringify({ userId: "x" }), NOW)).toBeNull();
    expect(readDismissals("[1]")).toEqual({});
    expect(readDismissals(JSON.stringify({ a: null, b: 5, c: "x" }))).toEqual({ a: null, b: 5 });
  });
});
