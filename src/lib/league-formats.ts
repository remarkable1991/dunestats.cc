import { leaguePresetSeason } from "./elo-history";
import { LEADERS } from "./leaders";
import { statsFormats, type StatsFormat } from "./stats-formats";

export type LeagueFormatRow = {
  id: number;
  name: string;
  board_type: string;
  expansions: string[] | null;
  modules: string[] | null;
  mode: string | null;
  start_date: string;
  end_date: string;
  url: string | null;
};

export type LeagueSeasonRow = { id: number; starts_at: string; ends_at: string };
export type LeagueFormatStatus = "past" | "active" | "upcoming";
export type LeaderGroup = "base" | "ix" | "uprising";

export type LeagueFormatInfo = {
  id: number;
  name: string;
  /** Short label such as "S1 Format 3"; falls back to the preset name. */
  label: string;
  season: number | null;
  board: string;
  /** Expansions, modules and mode as display chips, without duplicates. */
  extras: string[];
  start: string;
  end: string;
  status: LeagueFormatStatus;
  /** Whole days until the format ends (active) or starts (upcoming); null when past. */
  days: number | null;
  /** Legal leaders grouped by the set they come from, in display order. */
  leaderGroups: { group: LeaderGroup; leaders: string[] }[];
  leaderCount: number;
  url: string | null;
  /** The matching Stats shortcut, when the format maps onto a stats view. */
  stats: StatsFormat | null;
};

const DAY = 86_400_000;

export function leagueFormatBoard(boardType: string): "uprising" | "base" {
  return boardType.trim().toLowerCase() === "uprising" ? "uprising" : "base";
}

function extrasOf(row: LeagueFormatRow): string[] {
  const raw = [...(row.expansions ?? []), ...(row.modules ?? []), ...(row.mode?.trim() ? [row.mode.trim()] : [])];
  const seen = new Set<string>();
  return raw.filter((item) => {
    const key = item.trim().toLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Leaders legal in a format: the board's own set plus the sets its expansions add. */
export function leagueFormatLeaders(row: Pick<LeagueFormatRow, "board_type" | "expansions">): { group: LeaderGroup; leaders: string[] }[] {
  const expansions = (row.expansions ?? []).join(" ").toLowerCase();
  const hasIx = /rise of ix/.test(expansions);
  const groups: LeaderGroup[] = leagueFormatBoard(row.board_type) === "uprising"
    ? ["uprising", ...(/base leaders/.test(expansions) ? ["base" as const] : []), ...(hasIx ? ["ix" as const] : [])]
    : ["base", ...(hasIx ? ["ix" as const] : [])];
  return groups.map((group) => ({ group, leaders: [...LEADERS[group]] }));
}

/** Describes every League format in start order; a format's start never precedes its season. */
export function leagueFormatInfos(rows: readonly LeagueFormatRow[], seasons: readonly LeagueSeasonRow[], now: number): LeagueFormatInfo[] {
  const shortcuts = new Map(statsFormats(rows).map((format) => [format.key, format]));
  return [...rows]
    .sort((a, b) => a.start_date.localeCompare(b.start_date) || a.id - b.id)
    .map((row) => {
      const season = leaguePresetSeason(row.name);
      const seasonStart = seasons.find((item) => item.id === season)?.starts_at;
      const startMs = Math.max(Date.parse(row.start_date), seasonStart ? Date.parse(seasonStart) : -Infinity);
      const endMs = Date.parse(row.end_date);
      const status: LeagueFormatStatus = now >= endMs ? "past" : now < startMs ? "upcoming" : "active";
      const stats = shortcuts.get(String(row.id)) ?? null;
      const leaderGroups = leagueFormatLeaders(row);
      return {
        id: row.id,
        name: row.name,
        label: stats?.label ?? row.name,
        season,
        board: leagueFormatBoard(row.board_type) === "uprising" ? "Uprising" : "Base game",
        extras: extrasOf(row),
        start: new Date(startMs).toISOString(),
        end: new Date(endMs).toISOString(),
        status,
        days: status === "past" ? null : Math.max(0, Math.ceil(((status === "active" ? endMs : startMs) - now) / DAY)),
        leaderGroups,
        leaderCount: leaderGroups.reduce((sum, item) => sum + item.leaders.length, 0),
        url: row.url,
        stats,
      };
    });
}

const DATE_FORMAT = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const TIME_FORMAT = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "UTC" });

/** Fixed UTC wording so the server and every visitor's browser print the same text. */
export function formatUtcDay(iso: string): string {
  const date = new Date(iso);
  return `${DATE_FORMAT.format(date)}, ${TIME_FORMAT.format(date)} UTC`;
}

type FormatWindow = Pick<LeagueFormatRow, "id" | "start_date" | "end_date">;

/** The format in force at a moment: start inclusive, end exclusive; the latest start wins an overlap. */
export function leagueFormatAt<T extends FormatWindow>(rows: readonly T[], at: number): T | null {
  return [...rows]
    .filter((row) => Date.parse(row.start_date) <= at && at < Date.parse(row.end_date))
    .sort((a, b) => b.start_date.localeCompare(a.start_date) || b.id - a.id)[0] ?? null;
}

/** When a League game counts as played: the lobby's start, else the lobby's creation, else the upload time. */
export function leagueGameStart(
  lobby: { started_at?: string | null; created_at?: string | null } | undefined,
  uploadedAt: string | null | undefined,
): number | null {
  const iso = lobby?.started_at ?? lobby?.created_at ?? uploadedAt ?? null;
  const ms = iso ? Date.parse(iso) : NaN;
  return Number.isNaN(ms) ? null : ms;
}

/** A game with an unknown time is never excluded from a format. */
export function inFormatWindow(row: Pick<LeagueFormatRow, "start_date" | "end_date">, at: number | null): boolean {
  return at === null || (Date.parse(row.start_date) <= at && at < Date.parse(row.end_date));
}

export type LeagueFormatDraft = Omit<LeagueFormatRow, "id"> & { id: number | null };

/** Reasons a format cannot be saved; formats may touch but never overlap. */
export function leagueFormatProblems(draft: LeagueFormatDraft, existing: readonly Pick<LeagueFormatRow, "id" | "name" | "start_date" | "end_date">[]): string[] {
  const problems: string[] = [];
  const start = Date.parse(draft.start_date);
  const end = Date.parse(draft.end_date);
  if (!draft.name.trim()) problems.push("Give the format a name.");
  if (Number.isNaN(start) || Number.isNaN(end)) problems.push("Set both a start and an end time.");
  else if (end <= start) problems.push("The end must be after the start.");
  else {
    for (const other of existing) {
      if (other.id === draft.id) continue;
      if (start < Date.parse(other.end_date) && Date.parse(other.start_date) < end) problems.push(`The dates overlap with ${other.name}.`);
    }
  }
  return problems;
}
