/** Browser-safe pieces of the "merge my two accounts" flow. */
export const MERGE_STORAGE_KEY = "dune-account-merge";
export const MERGE_PATH = "/merge-account";

/** Proof, kept in this browser, that the player was signed in to their first account. */
export type PendingMerge = { token: string; userId: string; expiresAt: number };

export type MergeAccountSummary = {
  email: string | null;
  username: string | null;
  providers: string[];
  hasPassword: boolean;
  names: string[];
  lifetimeSp: number;
};

export function readPendingMerge(raw: string | null, now: number): PendingMerge | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<PendingMerge> | null;
    if (!value || typeof value.token !== "string" || typeof value.userId !== "string" || typeof value.expiresAt !== "number") return null;
    if (value.expiresAt <= now) return null;
    return { token: value.token, userId: value.userId, expiresAt: value.expiresAt };
  } catch {
    return null;
  }
}

export type MergeStep = "start" | "sign-in" | "same-account" | "confirm";

/** A merge may only be confirmed while signed in to a different account than the one that started it. */
export function mergeStep(userId: string | null, pending: PendingMerge | null): MergeStep {
  if (!pending) return "start";
  if (!userId) return "sign-in";
  return userId === pending.userId ? "same-account" : "confirm";
}

/** A password cannot be carried over, so the account that has one is the better one to keep. */
export function shouldKeepOther(keep: Pick<MergeAccountSummary, "hasPassword">, close: Pick<MergeAccountSummary, "hasPassword">) {
  return close.hasPassword && !keep.hasPassword;
}

const LINKABLE = ["discord", "google"] as const;
export type LinkableProvider = (typeof LINKABLE)[number];

/** Sign-ins of the closed account that can be connected to the kept one afterwards. */
export function providersToReconnect(keepProviders: string[], closedProviders: string[]): LinkableProvider[] {
  return LINKABLE.filter((p) => closedProviders.includes(p) && !keepProviders.includes(p));
}

export function providerLabel(provider: string) {
  if (provider === "email") return "Email + password";
  if (provider === "discord") return "Discord";
  if (provider === "google") return "Google";
  return provider;
}
