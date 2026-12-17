import { beforeAll, describe, expect, it } from "vitest";
import { mergeStep, providersToReconnect, readPendingMerge, shouldKeepOther } from "../src/lib/account-merge";
import { MERGE_TOKEN_MINUTES, signMergeToken, verifyMergeToken } from "../src/lib/account-merge.server";

const NOW = 1_800_000_000_000;
const pending = { token: "t.s", userId: "first", expiresAt: NOW + 1000 };

describe("account merge steps", () => {
  it("only reaches the confirmation while signed in to a different account", () => {
    expect(mergeStep("first", null)).toBe("start");
    expect(mergeStep(null, pending)).toBe("sign-in");
    expect(mergeStep("first", pending)).toBe("same-account");
    expect(mergeStep("second", pending)).toBe("confirm");
  });

  it("forgets a stored merge request once it has expired or is malformed", () => {
    expect(readPendingMerge(JSON.stringify(pending), NOW)).toEqual(pending);
    expect(readPendingMerge(JSON.stringify(pending), NOW + 1000)).toBeNull();
    expect(readPendingMerge("{bad", NOW)).toBeNull();
    expect(readPendingMerge(JSON.stringify({ token: "t" }), NOW)).toBeNull();
  });

  it("suggests keeping the account with a password, because a password cannot be moved", () => {
    expect(shouldKeepOther({ hasPassword: false }, { hasPassword: true })).toBe(true);
    expect(shouldKeepOther({ hasPassword: true }, { hasPassword: true })).toBe(false);
    expect(shouldKeepOther({ hasPassword: true }, { hasPassword: false })).toBe(false);
  });

  it("offers to reconnect only the closed account's Discord or Google sign-in", () => {
    expect(providersToReconnect(["email"], ["discord", "email"])).toEqual(["discord"]);
    expect(providersToReconnect(["email", "google"], ["google", "discord"])).toEqual(["discord"]);
    expect(providersToReconnect(["discord"], ["email"])).toEqual([]);
  });
});

describe("account merge proof", () => {
  beforeAll(() => { process.env["SUPABASE_SERVICE_ROLE_KEY"] ||= "test-secret"; });

  it("names the account it was issued for until it expires", async () => {
    const { token, expiresAt } = await signMergeToken("user-a", NOW);
    expect(expiresAt).toBe(NOW + MERGE_TOKEN_MINUTES * 60_000);
    expect(await verifyMergeToken(token, NOW + 60_000)).toBe("user-a");
    expect(await verifyMergeToken(token, expiresAt)).toBeNull();
  });

  it("rejects a proof that was edited to name another account", async () => {
    const { token } = await signMergeToken("user-a", NOW);
    const [, sig] = token.split(".");
    const forged = btoa(JSON.stringify({ u: "user-b", exp: NOW + 9e9 })).replace(/=+$/, "");
    expect(await verifyMergeToken(`${forged}.${sig}`, NOW)).toBeNull();
    expect(await verifyMergeToken("nonsense", NOW)).toBeNull();
  });
});
