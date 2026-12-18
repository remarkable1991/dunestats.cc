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

type HintInput = {
  userId: string | null;
  claimedNames: string[] | null;
  device: DeviceAccount | null;
  dismissals: MergeHintDismissals;
  now: number;
};

/** True when the signed-in account has no claimed name and has not hidden the reminder. */
function mayHint({ userId, claimedNames, dismissals, now }: HintInput): boolean {
  if (!userId || !claimedNames || claimedNames.length > 0) return false;
  if (userId in dismissals) {
    const until = dismissals[userId];
    if (until == null || until > now) return false;
  }
  return true;
}

/** The remembered in-game name to suggest merging with, or null when no suggestion applies. */
export function mergeHint(input: HintInput): string | null {
  const { userId, device } = input;
  if (!mayHint(input) || !device || device.userId === userId) return null;
  return device.name;
}

export type DiscordMapRow = { player_key: string | null; display_name: string | null; claimed_by: string | null };
export type ClaimedRatingRow = { player_key: string; display_name: string | null; claimed_by: string | null; games_played: number | null };

/**
 * The player this account's Discord sign-in is linked to when another account has claimed that
 * player. Only the Discord account id links them; a matching Discord handle never does.
 */
export function discordLinkedPlayer(userId: string, maps: DiscordMapRow[], ratings: ClaimedRatingRow[]): string | null {
  const keys = new Set(maps.map((m) => m.player_key).filter((k): k is string => !!k));
  const claimed = ratings
    .filter((r) => keys.has(r.player_key) && !!r.claimed_by)
    .sort((a, b) => (b.games_played ?? 0) - (a.games_played ?? 0));
  // Already claimed by this account: one person, one account, nothing to merge.
  if (claimed.some((r) => r.claimed_by === userId) || maps.some((m) => m.claimed_by === userId)) return null;
  const rating = claimed[0];
  if (rating) return rating.display_name?.trim() || rating.player_key;
  const map = maps.find((m) => !!m.claimed_by && (m.display_name?.trim() || m.player_key));
  return map ? map.display_name?.trim() || map.player_key : null;
}

export type MergeSuggestionReason = { name: string; source: "discord" | "device" };

/** Which merge suggestion to show: a Discord link to a claimed player works on any device and wins over the same-device memory. */
export function mergeSuggestion(input: HintInput & { discordPlayer: string | null }): MergeSuggestionReason | null {
  if (!mayHint(input)) return null;
  if (input.discordPlayer) return { name: input.discordPlayer, source: "discord" };
  const name = mergeHint(input);
  return name ? { name, source: "device" } : null;
}

export function dismissMergeHint(dismissals: MergeHintDismissals, userId: string, now: number, forever: boolean): MergeHintDismissals {
  return { ...dismissals, [userId]: forever ? null : now + MERGE_HINT_SNOOZE_DAYS * DAY };
}
