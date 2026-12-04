export const VOID_PREFILL = "I would like this game result to be voided because ";

export type VoidVote = { player_key: string; player_name: string; vote: "agree" | "disagree"; user_id?: string };
export type VoidProposal = { id: string; lobby_id: number; game_id: string; reason: string; proposed_by_name: string; created_at: string };
export type VoidRosterEntry = { name: string; vote: "agree" | "disagree" | null };

const loose = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Pairs each roster player with their vote (or null when still awaiting); votes from names not on the roster are appended. */
export function voidRoster(roster: string[], votes: VoidVote[]): VoidRosterEntry[] {
  const used = new Set<VoidVote>();
  const out: VoidRosterEntry[] = roster.map((name) => {
    const v = votes.find((x) => !used.has(x) && (loose(x.player_key) === loose(name) || loose(x.player_name) === loose(name)));
    if (v) used.add(v);
    return { name, vote: v?.vote ?? null };
  });
  for (const v of votes) if (!used.has(v)) out.push({ name: v.player_name, vote: v.vote });
  return out;
}

/** True when this signed-in user has not voted yet on the proposal. */
export function needsVoidVote(votes: VoidVote[], userId: string | null) {
  return !!userId && !votes.some((v) => v.user_id === userId);
}
