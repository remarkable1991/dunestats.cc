export type RewardSource = { id: string; label: string; count: number; amount: number; detail?: string; requirement?: string };
export type RewardBreakdown = { total: number; sources: RewardSource[] };
export type SpSources = { total: number; event_total: number; other: number; sources: { action_type: string; is_legacy?: boolean; events: number; sp: number }[] };
type RewardAchievement = { id: string; title: string; is_seasonal?: boolean | null; tiers?: { is_unlocked: boolean; sp_reward?: number | null; tier: string; req?: string | null; description?: string | null }[] | null };

const SP_LABELS: Record<string, string> = {
  match_participation: "Match participation", match_start_base: "Match start",
  first_live_game: "First live game of the day", first_weekly_async: "First async game of the week",
  daily_first_message: "Daily first message", daily_check_in: "Daily check-in",
  image_upload: "Screenshot uploads", referral_signup: "Referral sign-ups",
  referral_signup_new_user: "Referred player sign-up", referral_jackpot: "Referral milestones",
  tournament_completion: "Tournament completion", tournament_round_win: "Tournament round wins",
  tournament_semifinals_reached: "Tournament semi-finals", tournament_grand_finals_reached: "Tournament grand finals",
  tournament_grand_finals_won: "Tournament victories", substitution_revert: "Substitution reversal",
};

export function sortRewardSources(sources: RewardSource[]): RewardSource[] {
  return [...sources].sort((a, b) => b.amount - a.amount || a.label.localeCompare(b.label));
}

export function spBreakdown(data: SpSources): RewardBreakdown {
  const sources: RewardSource[] = data.sources.map((s) => ({
    id: `${s.is_legacy ? "legacy:" : ""}${s.action_type}`,
    label: `${s.is_legacy ? "Legacy · " : ""}${SP_LABELS[s.action_type] ?? s.action_type.replaceAll("_", " ").replace(/^./, (c) => c.toUpperCase())}`,
    count: Number(s.events), amount: Number(s.sp),
    ...(s.is_legacy ? { detail: "Historical award amount as recorded, already including any legacy weighting." } : {}),
  }));
  if (Number(data.other) !== 0) sources.push({ id: "other", label: "Other adjustments", count: 0, amount: Number(data.other), detail: "Difference between the recorded balance and the available award history; not an additional award." });
  return { total: Number(data.total), sources: sortRewardSources(sources) };
}

export function apBreakdown(achievements: RewardAchievement[], seasonal: boolean): RewardBreakdown {
  const sources = achievements.filter((a) => Boolean(a.is_seasonal) === seasonal).flatMap((a) => {
    const tiers = (a.tiers ?? []).filter((t) => t.is_unlocked && t.sp_reward != null && Number(t.sp_reward) > 0);
    if (!tiers.length) return [];
    return [{ id: a.id, label: a.title, count: tiers.length,
      amount: tiers.reduce((sum, t) => sum + Number(t.sp_reward), 0),
      requirement: tiers.map((t) => `${t.tier}: ${[t.req, t.description].filter(Boolean).join(" — ")}`).filter((text) => !text.endsWith(": ")).join(" · "),
      detail: tiers.map((t) => `${t.tier}: ${Number(t.sp_reward).toLocaleString()} AP`).join(" · ") }];
  });
  return { total: sources.reduce((sum, s) => sum + s.amount, 0), sources: sortRewardSources(sources) };
}