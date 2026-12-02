/** Presence thresholds: online within 5 minutes, "recent" within 24 hours. */
export const ONLINE_MS = 5 * 60_000;
export type PresenceState = { kind: "online" | "recent" | "offline" | "unknown"; label: string };

export function presenceOf(lastSeen: string | null | undefined, now = Date.now()): PresenceState {
  if (!lastSeen) return { kind: "unknown", label: "Not seen yet" };
  const diff = Math.max(0, now - new Date(lastSeen).getTime());
  if (diff < ONLINE_MS) return { kind: "online", label: "Online now" };
  const m = Math.floor(diff / 60_000);
  if (m < 60) return { kind: "recent", label: `Active ${m}m ago` };
  const h = Math.floor(m / 60);
  if (h < 24) return { kind: "recent", label: `Active ${h}h ago` };
  const d = Math.floor(h / 24);
  return { kind: "offline", label: d === 1 ? "Last seen yesterday" : `Last seen ${d}d ago` };
}
