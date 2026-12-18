import { describe, expect, it } from "vitest";
import { discordLinkedPlayer, mergeSuggestion, dismissMergeHint, mergeHint, nextDeviceAccount, readDeviceAccount, readDismissals } from "../src/lib/account-device";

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

  it("suggests merging on any device when the Discord sign-in is linked to a player another account claimed", () => {
    const maps = [{ player_key: "jamil", display_name: "Jamil", claimed_by: null }];
    const ratings = [
      { player_key: "jamil", display_name: "Jamil", claimed_by: "main", games_played: 40 },
      { player_key: "someone", display_name: "Someone", claimed_by: "x", games_played: 900 },
    ];
    const player = discordLinkedPlayer("other", maps, ratings);
    expect(player).toBe("Jamil");
    expect(mergeSuggestion({ userId: "other", claimedNames: [], device: null, dismissals: {}, now: NOW, discordPlayer: player })).toEqual({ name: "Jamil", source: "discord" });
    expect(mergeSuggestion({ userId: "other", claimedNames: [], device, dismissals: {}, now: NOW, discordPlayer: player })).toEqual({ name: "Jamil", source: "discord" });
    expect(mergeSuggestion({ userId: "other", claimedNames: [], device, dismissals: {}, now: NOW, discordPlayer: null })).toEqual({ name: "Shipitholla", source: "device" });
  });

  it("does not suggest a Discord merge for an unclaimed player, the account's own player, or a dismissed reminder", () => {
    const maps = [{ player_key: "jamil", display_name: "Jamil", claimed_by: null }];
    expect(discordLinkedPlayer("other", maps, [])).toBeNull();
    expect(discordLinkedPlayer("other", maps, [{ player_key: "jamil", display_name: "Jamil", claimed_by: null, games_played: 3 }])).toBeNull();
    expect(discordLinkedPlayer("main", maps, [{ player_key: "jamil", display_name: "Jamil", claimed_by: "main", games_played: 3 }])).toBeNull();
    expect(discordLinkedPlayer("other", [], [{ player_key: "jamil", display_name: "Jamil", claimed_by: "main", games_played: 3 }])).toBeNull();
    const never = dismissMergeHint({}, "other", NOW, true);
    expect(mergeSuggestion({ userId: "other", claimedNames: [], device: null, dismissals: never, now: NOW, discordPlayer: "Jamil" })).toBeNull();
    expect(mergeSuggestion({ userId: "other", claimedNames: ["Jamil"], device: null, dismissals: {}, now: NOW, discordPlayer: "Jamil" })).toBeNull();
  });
});
