/** Shared LFG quick chat options, labels and seat-change helpers (browser-safe). */
export const QUICK_CHATS = [
  { code: "room_up", emoji: "🎮", label: "Room is up!" },
  { code: "on_my_way", emoji: "🚀", label: "On my way" },
  { code: "in_lobby", emoji: "🎮", label: "I'm in the in-game lobby" },
  { code: "need_5", emoji: "⏳", label: "Need 5 mins" },
  { code: "lobby_name_ask", emoji: "❓", label: "Can't find the room — what's the lobby name?" },
  { code: "password_ask", emoji: "🔑", label: "What's the password?" },
  { code: "ign_ask", emoji: "🙋", label: "What is your in-game name?" },
] as const;

/** Options offered right after taking a seat. */
export const JOIN_PROMPT_CODES = ["on_my_way", "in_lobby", "need_5", "lobby_name_ask"] as const;

export const CHAT_LABEL: Record<string, string> = {
  ...Object.fromEntries(QUICK_CHATS.map((q) => [q.code, `${q.emoji} ${q.label}`])),
  ping: "📣 Pinged the LFG role",
  start_3p_ask: "🎮 Start with three players?",
  agree_3p: "✅ Agreed to start with three players",
};

const selfLeft = new Set<number>();
/** Record that the current user left this lobby themselves, so no "removed" notice appears. */
export function markSelfLeft(id: number) { selfLeft.add(id); }
export function consumeSelfLeft(id: number) { const had = selfLeft.has(id); selfLeft.delete(id); return had; }

/** True when a seat loss should be explained as a removal by someone else. */
export function isRemoval(prevSeated: boolean | null, seated: boolean, status: string | null | undefined, leftSelf: boolean) {
  if (prevSeated !== true || seated) return false;
  if (leftSelf) return false;
  return status !== "cancelled" && status !== "expired" && status !== "completed";
}
