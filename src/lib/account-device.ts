/**
 * Same-device reminder for players who signed up twice. This browser remembers the last
 * account that had a claimed in-game name; signing in here with an account that has none
 * suggests merging. It is only a hint: merging still needs a sign-in to both accounts.
 */
export const DEVICE_ACCOUNT_KEY = "dune-device-account";
export const MERGE_HINT_DISMISS_KEY = "dune-merge-hint-dismissed";
export const DEVICE_ACCOUNT_DAYS = 90;
export const MERGE_HINT_SNOOZE_DAYS = 14;
const DAY = 86_400_000;

/** Only a public in-game name and the account id are kept; never an email or a session. */
export type DeviceAccount = { userId: string; name: string; seenAt: number };
/** Account id to the time the hint may show again; `null` means never on this device. */
export type MergeHintDismissals = Record<string, number | null>;

export function readDeviceAccount(raw: string | null, now: number): DeviceAccount | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<DeviceAccount> | null;
    if (!v || typeof v.userId !== "string" || typeof v.name !== "string" || typeof v.seenAt !== "number") return null;
    if (!v.userId || !v.name.trim() || now - v.seenAt > DEVICE_ACCOUNT_DAYS * DAY) return null;
    return { userId: v.userId, name: v.name, seenAt: v.seenAt };
  } catch {
    return null;
  }
}

export function readDismissals(raw: string | null): MergeHintDismissals {
  if (!raw) return {};
  try {
    const v = JSON.parse(raw) as unknown;
    if (!v || typeof v !== "object" || Array.isArray(v)) return {};
    const out: MergeHintDismissals = {};
    for (const [id, until] of Object.entries(v as Record<string, unknown>)) {
      if (until === null || typeof until === "number") out[id] = until;
    }
    return out;
  } catch {
    return {};
  }
}

/** What this browser should remember after seeing who is signed in; an account without a claimed name never replaces the remembered one. */
export function nextDeviceAccount(current: DeviceAccount | null, userId: string, claimedNames: string[], now: number): DeviceAccount | null {
  const name = claimedNames.find((n) => n.trim());
  return name ? { userId, name, seenAt: now } : current;
}

/** The remembered in-game name to suggest merging with, or null when no suggestion applies. */
export function mergeHint(input: {
  userId: string | null;
  claimedNames: string[] | null;
  device: DeviceAccount | null;
  dismissals: MergeHintDismissals;
  now: number;
}): string | null {
  const { userId, claimedNames, device, dismissals, now } = input;
  if (!userId || !claimedNames || claimedNames.length > 0) return null;
  if (!device || device.userId === userId) return null;
  if (userId in dismissals) {
    const until = dismissals[userId];
    if (until == null || until > now) return null;
  }
  return device.name;
}

export function dismissMergeHint(dismissals: MergeHintDismissals, userId: string, now: number, forever: boolean): MergeHintDismissals {
  return { ...dismissals, [userId]: forever ? null : now + MERGE_HINT_SNOOZE_DAYS * DAY };
}
