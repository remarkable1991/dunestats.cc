import { leaguePresetSeason } from "./elo-history";
import { LEADERS } from "./leaders";
import { leagueFormatAt, leagueFormatLeaders, leagueGameStart, type LeaderGroup } from "./league-formats";

export type StarTierName = "Bronze" | "Silver" | "Gold" | "Platinum";
export type StarTier = { tier: StarTierName; at: number; stars: number };

export type StarRank = "Bronze" | "Silver" | "Gold" | "Platinum" | "Diamond";
/** Season rank thresholds in stars, lowest first. */
export const STAR_RANKS: readonly { rank: StarRank; at: number }[] = [
  { rank: "Bronze", at: 5 },
  { rank: "Silver", at: 10 },
  { rank: "Gold", at: 40 },
  { rank: "Platinum", at: 80 },
  { rank: "Diamond", at: 120 },
];
/** One big star on the rank meter stands for this many stars. */
export const BIG_STAR = 5;

const tiers = (names: StarTierName[], at: number[], stars: number[]): StarTier[] =>
  names.map((tier, i) => ({ tier, at: at[i] ?? 0, stars: stars[i] ?? 0 }));
const FOUR: StarTierName[] = ["Bronze", "Silver", "Gold", "Platinum"];
const STARS = [1, 3, 5, 10];

export const FORMAT_PLAYED_TIERS = tiers(FOUR, [1, 5, 10, 20], STARS);
export const FORMAT_WIN_TIERS = tiers(FOUR, [1, 3, 6, 12], STARS);
export const OPPONENT_TIERS = tiers(FOUR, [12, 30, 60, 85], STARS);
export const RIVAL_TIERS = tiers(FOUR, [5, 10, 20, 35], STARS);
export const ACTIVE_DAY_TIERS = tiers(FOUR, [3, 10, 25, 45], STARS);
export const STREAK_TIERS = tiers(FOUR, [3, 7, 14, 21], STARS);
const leaderPlayTiers = (n: number) => tiers(["Silver", "Gold", "Platinum"], [n, 2 * n, 3 * n], [3, 5, 10]);
const leaderWinTiers = (n: number) => tiers(["Gold", "Platinum"], [n, 2 * n], [5, 10]);

/**
 * Stars for a progress value: every tier pays out gradually on the way to its target,
 * so a 10-star tier that runs from 10 to 20 games is one star per game.
 */
export function starsFor(value: number, goalTiers: readonly StarTier[]): number {
  let total = 0;
  let from = 0;
  for (const tier of goalTiers) {
    const span = tier.at - from;
    const done = span <= 0 ? (value >= tier.at ? 1 : 0) : Math.min(1, Math.max(0, (value - from) / span));
    total += Math.floor(tier.stars * done + 1e-9);
    from = tier.at;
  }
  return total;
}

export type StarGoal = {
  id: string;
  title: string;
  hint: string;
  /** Singular noun for what one step of progress is, such as "game". */
  unit: string;
  value: number;
  tiers: StarTier[];
  stars: number;
  maxStars: number;
  /** Highest tier fully reached, or null. */
  tier: StarTierName | null;
  /** Progress still needed for the next star, or null when the goal is complete. */
  toNextStar: number | null;
};

function goal(id: string, title: string, hint: string, unit: string, value: number, goalTiers: StarTier[]): StarGoal {
  const stars = starsFor(value, goalTiers);
  const maxStars = goalTiers.reduce((sum, tier) => sum + tier.stars, 0);
  const top = goalTiers[goalTiers.length - 1]?.at ?? 0;
  let toNextStar: number | null = null;
  if (stars < maxStars) {
    for (let next = Math.floor(value) + 1; next <= top; next++) {
      if (starsFor(next, goalTiers) > stars) {
        toNextStar = next - value;
        break;
      }
    }
  }
  return {
    id, title, hint, unit, value, tiers: goalTiers, stars, maxStars, toNextStar,
    tier: [...goalTiers].reverse().find((tier) => value >= tier.at)?.tier ?? null,
  };
}

export type StarGame = {
  gameId: string;
  /** When the League game started (lobby start, else upload time); null when unknown. */
  startedAt: number | null;
  won: boolean;
  leader: string | null;
  /** Player keys of everyone else at the table. */
  opponents: string[];
};

export type StarFormatRow = { id: number; name: string; start_date: string; end_date: string; board_type?: string; expansions?: string[] | null };

export type StarFormat = {
  id: number;
  label: string;
  start: string;
  end: string;
  status: "past" | "active" | "upcoming";
  games: number;
  wins: number;
  played: StarGoal;
  won: StarGoal;
};

export type StarLeaderSet = {
  group: LeaderGroup;
  label: string;
  leaders: { name: string; plays: number; wins: number }[];
  played: StarGoal;
  won: StarGoal;
};

export type LeagueStars = {
  stars: number;
  maxStars: number;
  rank: StarRank | null;
  next: { rank: StarRank; at: number; missing: number } | null;
  games: number;
  formats: StarFormat[];
  leaderSets: StarLeaderSet[];
  community: StarGoal[];
  rivals: { key: string; games: number }[];
  daily: { goals: StarGoal[]; activeDays: number; bestStreak: number; currentStreak: number };
  tips: { name: string; plays: number; wins: number }[];
  activeFormat: string | null;
};

/** Multiple games in one UTC day count once. Yesterday keeps a streak alive until today ends. */
export function leagueDaily(games: readonly StarGame[], now: number) {
  const dayMs = 86_400_000;
  const today = Math.floor(now / dayMs);
  const days = [...new Set(games.flatMap((game) => game.startedAt !== null && Number.isFinite(game.startedAt) && game.startedAt <= now
    ? [Math.floor(game.startedAt / dayMs)] : []))].sort((a, b) => a - b);
  let bestStreak = 0;
  let run = 0;
  let previous: number | null = null;
  for (const day of days) {
    run = previous !== null && day === previous + 1 ? run + 1 : 1;
    bestStreak = Math.max(bestStreak, run);
    previous = day;
  }
  const currentStreak = previous === today || previous === today - 1 ? run : 0;
  return { activeDays: days.length, bestStreak, currentStreak };
}

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

/** Leaders that earn stars, per home set. The two sides of Jessica count as one leader. */
export const STAR_LEADERS: Record<LeaderGroup, string[]> = {
  base: [...LEADERS.base],
  ix: [...LEADERS.ix],
  uprising: LEADERS.uprising.filter((name) => name !== "Reverend Mother Jessica"),
};
const SET_LABEL: Record<LeaderGroup, string> = { base: "Base leaders", ix: "Rise of Ix leaders", uprising: "Uprising leaders" };
const LEADER_KEY = new Map<string, string>([
  ...Object.values(STAR_LEADERS).flat().map((name) => [norm(name), name] as const),
  [norm("Reverend Mother Jessica"), "Lady Jessica"],
]);

export type LeagueStarCounts = {
  formats: { id: number; plays: number; wins: number }[];
  leaders: { name: string; plays: number; wins: number }[];
  opponents: number;
  rivals: number;
  days: number;
  streak: number;
};

/** Shared scoring for public profile detail and compact ledger summaries. */
export function totalLeagueStars(counts: LeagueStarCounts, formats: readonly StarFormatRow[], season: number): number {
  const seasonalIds = new Set(seasonStarFormats(formats, season).map((f) => f.id));
  let total = counts.formats.filter((f) => seasonalIds.has(f.id)).reduce((sum, f) =>
    sum + starsFor(f.plays, FORMAT_PLAYED_TIERS) + starsFor(f.wins, FORMAT_WIN_TIERS), 0);
  const leaders = new Map<string, { plays: number; wins: number }>();
  for (const entry of counts.leaders) {
    const name = LEADER_KEY.get(norm(entry.name));
    if (!name) continue;
    const previous = leaders.get(name);
    leaders.set(name, { plays: (previous?.plays ?? 0) + entry.plays, wins: (previous?.wins ?? 0) + entry.wins });
  }
  for (const group of ["base", "ix", "uprising"] as const) {
    const names = STAR_LEADERS[group];
    const played = names.reduce((sum, name) => sum + Math.min(3, leaders.get(name)?.plays ?? 0), 0);
    const won = names.reduce((sum, name) => sum + Math.min(2, leaders.get(name)?.wins ?? 0), 0);
    total += starsFor(played, leaderPlayTiers(names.length)) + starsFor(won, leaderWinTiers(names.length));
  }
  return total + starsFor(counts.opponents, OPPONENT_TIERS) + starsFor(counts.rivals, RIVAL_TIERS)
    + starsFor(counts.days, ACTIVE_DAY_TIERS) + starsFor(counts.streak, STREAK_TIERS);
}

export function starRank(stars: number): StarRank | null {
  return [...STAR_RANKS].reverse().find((item) => stars >= item.at)?.rank ?? null;
}

export type RankMeter = {
  rank: StarRank | null;
  /** Rank being worked toward; null once the top rank is reached. */
  next: StarRank | null;
  from: number;
  to: number;
  /** Stars earned inside this stretch, at most to - from. */
  filled: number;
  /** Size in stars of each big star of the stretch. */
  slots: number[];
  /** Stars beyond the top rank; stars keep counting after it. */
  extra: number;
};

/** The stretch from the current rank to the next one, cut into big stars of BIG_STAR stars. */
export function rankMeter(stars: number): RankMeter {
  const value = Math.max(0, Math.floor(stars));
  const upcoming = STAR_RANKS.findIndex((item) => value < item.at);
  const index = upcoming === -1 ? STAR_RANKS.length - 1 : upcoming;
  const to = STAR_RANKS[index]?.at ?? 0;
  const from = index > 0 ? STAR_RANKS[index - 1]?.at ?? 0 : 0;
  const slots: number[] = [];
  for (let left = to - from; left > 0; left -= BIG_STAR) slots.push(Math.min(BIG_STAR, left));
  return {
    rank: starRank(value),
    next: upcoming === -1 ? null : STAR_RANKS[upcoming]?.rank ?? null,
    from, to, slots,
    filled: Math.min(value, to) - from,
    extra: upcoming === -1 ? value - to : 0,
  };
}

/** The season's formats in start order, labelled Format 1, Format 2, … */
export function seasonStarFormats<T extends StarFormatRow>(rows: readonly T[], season: number): T[] {
  return rows
    .filter((row) => leaguePresetSeason(row.name) === season)
    .sort((a, b) => a.start_date.localeCompare(b.start_date) || a.id - b.id);
}

/**
 * Seasonal League stars. Only League games of the season count; daily check-ins never do.
 * Each format has its own played and win goals, so spreading games over formats pays more
 * than grinding one. Leaders count for their home set whatever format they were played in.
 */
export function leagueStars(games: readonly StarGame[], formatRows: readonly StarFormatRow[], season: number, now: number): LeagueStars {
  const rows = seasonStarFormats(formatRows, season);
  const perFormat = new Map<number, { games: number; wins: number }>();
  const leaderCount = new Map<string, { plays: number; wins: number }>();
  const opponentGames = new Map<string, number>();

  for (const game of games) {
    const format = game.startedAt === null ? null : leagueFormatAt(rows, game.startedAt);
    if (format) {
      const entry = perFormat.get(format.id) ?? { games: 0, wins: 0 };
      entry.games += 1;
      if (game.won) entry.wins += 1;
      perFormat.set(format.id, entry);
    }
    const leader = game.leader ? LEADER_KEY.get(norm(game.leader)) : undefined;
    if (leader) {
      const entry = leaderCount.get(leader) ?? { plays: 0, wins: 0 };
      entry.plays += 1;
      if (game.won) entry.wins += 1;
      leaderCount.set(leader, entry);
    }
    for (const key of new Set(game.opponents)) opponentGames.set(key, (opponentGames.get(key) ?? 0) + 1);
  }

  const formats: StarFormat[] = rows.map((row, index) => {
    const count = perFormat.get(row.id) ?? { games: 0, wins: 0 };
    const label = `Format ${index + 1}`;
    const start = Date.parse(row.start_date);
    const end = Date.parse(row.end_date);
    return {
      id: row.id, label, start: row.start_date, end: row.end_date,
      status: now >= end ? "past" : now < start ? "upcoming" : "active",
      games: count.games, wins: count.wins,
      played: goal(`format-${row.id}-played`, `${label} games`, "League games started during this format", "game", count.games, FORMAT_PLAYED_TIERS),
      won: goal(`format-${row.id}-wins`, `${label} wins`, "League wins during this format", "win", count.wins, FORMAT_WIN_TIERS),
    };
  });

  const leaderSets: StarLeaderSet[] = (["base", "ix", "uprising"] as const).map((group) => {
    const leaders = STAR_LEADERS[group].map((name) => ({ name, plays: leaderCount.get(name)?.plays ?? 0, wins: leaderCount.get(name)?.wins ?? 0 }));
    const n = leaders.length;
    return {
      group, label: SET_LABEL[group], leaders,
      played: goal(`${group}-played`, "Play every leader", "Up to 3 games per leader count", "counting game", leaders.reduce((sum, l) => sum + Math.min(3, l.plays), 0), leaderPlayTiers(n)),
      won: goal(`${group}-wins`, "Win with every leader", "Up to 2 wins per leader count", "counting win", leaders.reduce((sum, l) => sum + Math.min(2, l.wins), 0), leaderWinTiers(n)),
    };
  });

  const rivals = [...opponentGames.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 3)
    .map(([key, count]) => ({ key, games: count }));
  const community = [
    goal("opponents", "Different opponents", "Unique players faced in League this season", "new opponent", opponentGames.size, OPPONENT_TIERS),
    goal("rivals", "Rivalries", "Games against your three most-faced opponents", "rival game", rivals.reduce((sum, r) => sum + r.games, 0), RIVAL_TIERS),
  ];

  const dailyCounts = leagueDaily(games, now);
  const daily = { ...dailyCounts, goals: [
    goal("active-days", "Days played", "Distinct UTC days with a League game started this season", "day played", dailyCounts.activeDays, ACTIVE_DAY_TIERS),
    goal("daily-streak", "Daily streak", "Your longest run of consecutive UTC days with a League game", "streak day", dailyCounts.bestStreak, STREAK_TIERS),
  ] };
  const activeRow = leagueFormatAt(rows, now);
  const legal = activeRow?.board_type ? new Set(leagueFormatLeaders({ board_type: activeRow.board_type, expansions: activeRow.expansions ?? null })
    .flatMap((set) => set.leaders).map((name) => LEADER_KEY.get(norm(name))).filter((name) => name !== undefined)) : new Set<string>();
  const tips = leaderSets.flatMap((set) => set.leaders)
    .filter((leader) => legal.has(leader.name) && (leader.plays < 3 || leader.wins < 2))
    .sort((a, b) => Math.min(a.plays, 3) - Math.min(b.plays, 3) || Math.min(a.wins, 2) - Math.min(b.wins, 2) || a.name.localeCompare(b.name))
    .slice(0, 3);
  const all = [...formats.flatMap((f) => [f.played, f.won]), ...leaderSets.flatMap((s) => [s.played, s.won]), ...community, ...daily.goals];
  const stars = totalLeagueStars({
    formats: [...perFormat].map(([id, count]) => ({ id, plays: count.games, wins: count.wins })),
    leaders: [...leaderCount].map(([name, count]) => ({ name, ...count })),
    opponents: opponentGames.size,
    rivals: rivals.reduce((sum, r) => sum + r.games, 0),
    days: dailyCounts.activeDays,
    streak: dailyCounts.bestStreak,
  }, formatRows, season);
  const upcoming = STAR_RANKS.find((item) => stars < item.at) ?? null;
  return {
    stars,
    maxStars: all.reduce((sum, g) => sum + g.maxStars, 0),
    rank: starRank(stars),
    next: upcoming ? { rank: upcoming.rank, at: upcoming.at, missing: upcoming.at - stars } : null,
    games: games.length,
    formats, leaderSets, community, rivals, daily, tips,
    activeFormat: formats.find((format) => format.id === activeRow?.id)?.label ?? null,
  };
}

export type StarDeltaRow = { game_id: string; player_key: string; won: boolean };
export type StarSeatRow = { game_id: string; player_name: string; leader_name: string | null };

/** Joins the raw rows into one entry per League game of the player. */
export function starGames(
  playerKey: string,
  deltas: readonly StarDeltaRow[],
  seats: readonly StarSeatRow[],
  uploadedAt: Readonly<Record<string, string>>,
  lobbies: Readonly<Record<string, { started_at: string | null; created_at: string | null }>>,
): StarGame[] {
  const key = playerKey.toLowerCase();
  const leaderByGame = new Map<string, string | null>();
  for (const seat of seats) if (seat.player_name.toLowerCase() === key) leaderByGame.set(seat.game_id, seat.leader_name);
  const opponents = new Map<string, string[]>();
  for (const row of deltas) {
    if (row.player_key.toLowerCase() === key) continue;
    opponents.set(row.game_id, [...(opponents.get(row.game_id) ?? []), row.player_key.toLowerCase()]);
  }
  return deltas
    .filter((row) => row.player_key.toLowerCase() === key)
    .map((row) => ({
      gameId: row.game_id,
      startedAt: leagueGameStart(lobbies[row.game_id], uploadedAt[row.game_id]),
      won: row.won,
      leader: leaderByGame.get(row.game_id) ?? null,
      opponents: opponents.get(row.game_id) ?? [],
    }));
}
