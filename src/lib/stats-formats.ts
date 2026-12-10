import type { GameVersion } from "./game-version";
import { leaguePresetSeason } from "./elo-history";

export type StatsFormatPreset = {
  id: number;
  name: string;
  board_type: string;
  start_date: string;
  expansions: string[] | null;
};

export type StatsFormat = {
  key: string;
  label: string;
  version: GameVersion;
  immortality: "true" | "false";
  riseOfIx: "true" | "false";
  baseLeaders: "true" | "false";
};

/** Format shortcuts describe game settings, never the date or League membership. */
export function statsFormats(presets: readonly StatsFormatPreset[]): StatsFormat[] {
  return [...presets]
    .sort((a, b) => a.start_date.localeCompare(b.start_date) || a.id - b.id)
    .flatMap((preset) => {
      const season = leaguePresetSeason(preset.name);
      const part = preset.name.match(/\b(?:Part|Format)\s+(\d+)\b/i)?.[1];
      const board = preset.board_type.trim().toLowerCase();
      const expansions = (preset.expansions ?? []).join(" ").toLowerCase();
      // Base-board games with Rise of Ix are recorded under the Rise of Ix stats version.
      const version = board === "uprising" ? "uprising"
        : /^(rise of ix|ix)$/.test(board) ? "ix"
        : /^(base|base game|dune imperium)$/.test(board) ? (/rise of ix/.test(expansions) ? "ix" : "base")
        : null;
      if (season === null || !part || !version) return [];
      return [{
        key: String(preset.id),
        label: `S${season} Format ${part}`,
        version,
        immortality: expansions.includes("immortality") ? "true" : "false",
        riseOfIx: /rise of ix/.test(expansions) ? "true" : "false",
        baseLeaders: /base leaders/.test(expansions) ? "true" : "false",
      }];
    });
}

export function statsFormatSearch(previous: Record<string, unknown>, format: StatsFormat | null): Record<string, unknown> {
  const next = { ...previous };
  for (const key of ["immortality", "riseOfIx", "baseLeaders", "epic"]) delete next[key];
  if (format) {
    next['immortality'] = format.immortality;
    if (format.version === "uprising") {
      next['riseOfIx'] = format.riseOfIx;
      next['baseLeaders'] = format.baseLeaders;
    }
  }
  return next;
}

export function selectedStatsFormat(
  formats: readonly StatsFormat[],
  filters: { version: GameVersion; immortality: string; riseOfIx: string; baseLeaders: string; epic: string },
): string {
  if (filters.version === "overall" && [filters.immortality, filters.riseOfIx, filters.baseLeaders, filters.epic].every((value) => value === "any")) return "all";
  return formats.find((format) =>
    format.version === filters.version && format.immortality === filters.immortality &&
    (format.version !== "uprising" || (format.riseOfIx === filters.riseOfIx && format.baseLeaders === filters.baseLeaders)) &&
    filters.epic === "any",
  )?.key ?? "";
}