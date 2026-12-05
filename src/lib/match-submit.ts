import { supabase } from "@/integrations/supabase/client";
import { saveGame } from "@/lib/games.functions";
import { uploadToR2 } from "@/lib/storage-r2";
import { snapToKnownSpelling } from "@/lib/name-normalize";
import { findBestDuplicate, type DuplicateMatch } from "@/lib/duplicate-match";

export type SubmitMatchRow = {
  placement: number;
  player_name: string;
  leader_name: string | null;
  points: number;
};

export type SubmitMatchTournament = {
  num: number;
  round: string;
  table: string;
};

export type SubmitMatchInput = {
  userId: string;
  file: File | null;
  board: "base" | "uprising";
  hasIx: boolean;
  hasEpic: boolean;
  hasImmortality: boolean;
  hasBaseLeaders: boolean;
  rows: SubmitMatchRow[];
  tournament: SubmitMatchTournament | null;
  /**
   * When set, the match is saved globally and queued for admin approval as a
   * tournament game instead of being written into the tournament table.
   */
  pendingTournament?: {
    num: number;
    round: string | null;
    table: string | null;
    unmatched: Array<{ detected: string; suggested: string | null }>;
  } | null;
  /** Skip duplicate check (user confirmed the duplicate warning). */
  confirmDuplicate?: boolean;
  /** Optional Live / Async report. */
  playMode?: "live" | "async" | null;
};

export type SaveGameResult = Awaited<ReturnType<typeof saveGame>>;

export type SubmitMatchResult =
  | { status: "duplicate"; candidate: DuplicateMatch }
  | {
      status: "ok";
      saveResult: SaveGameResult;
      publicMatchId: string;
      tournamentApplied: boolean;
      pendingReview: boolean;
      /** A second lookup catches another uploader saving during our own save. */
      postSaveDuplicate: DuplicateMatch | null;
    };


/**
 * Unified upload pipeline used by /upload and /tournament.
 *
 * 1. Player-keyed duplicate check across the last 60 days. A complete normalized
 *    lineup always warns; 3/4 needs the same winner and shared scorecard.
 * 2. Upload screenshot directly to Cloudflare R2 (`match-screenshots`).
 * 3. Save game globally via `saveGame` (ELO + game_results rows).
 * 4. Fire-and-forget sandbox sync (never blocks).
 * 5. If a tournament slot is provided: upsert `tournament_table_screenshots`
 *    and update the matching `tournament_matches` rows for that table.
 * 6. Repeat the lookup after saving to catch simultaneous uploads.
 */
export async function submitMatch(input: SubmitMatchInput): Promise<SubmitMatchResult> {
  const rows = await snapToKnownSpelling(input.rows.map((r) => ({
    placement: r.placement,
    player_name: r.player_name.trim(),
    leader_name: r.leader_name?.trim() || null,
    points: Number(r.points) || 0,
  })));

  if (!input.confirmDuplicate) {
    const duplicate = await findBestDuplicate(rows).catch((error) => {
      console.error("Pre-upload duplicate check failed:", error);
      return null;
    });
    if (duplicate) return { status: "duplicate", candidate: duplicate };
  }

  // 1. Screenshot upload — Cloudflare R2 only (Supabase Storage no longer used)
  let screenshotPath: string | null = null;
  if (input.file) {
    const ext = (input.file.name.split(".").pop() || "png").toLowerCase();
    const path = `${input.userId}/${crypto.randomUUID()}.${ext}`;
    const contentType = input.file.type || "image/png";
    await uploadToR2("match-screenshots", path, contentType, input.file);
    screenshotPath = path;
  }


  // 2. Save globally
  const saveResult = await saveGame({
    data: {
      board_version: input.board,
      has_rise_of_ix: input.hasIx,
      has_epic_mode: input.hasEpic,
      has_immortality: input.hasImmortality,
      has_base_leaders: input.hasBaseLeaders,
      match_screenshot_url: screenshotPath,
      tournament_num: input.tournament?.num ?? null,
      results: rows,
    },
  });

  if (input.playMode) {
    const { error } = await supabase.rpc("set_game_play_mode" as never, {
      p_game_id: saveResult.game_id,
      p_mode: input.playMode,
    } as never);
    if (error) console.error("Play mode save failed:", error);
  }

  // 3. Fire-and-forget sandbox sync
  void supabase
    .rpc("sync_new_game_to_sandbox_by_id", { p_game_id: saveResult.game_id })
    .then(({ error }) => {
      if (error) console.error("Sandbox sync error:", error);
    });

  // 4. Fetch public_match_id
  const { data: g } = await supabase
    .from("games")
    .select("public_match_id")
    .eq("id", saveResult.game_id)
    .maybeSingle();
  const publicMatchId = g?.public_match_id ?? saveResult.game_id;

  // 5. Tournament writes
  //
  // A table is only written directly when EVERY detected player maps to a
  // roster slot for that table. A single mismatch (substitute player, renamed
  // account, OCR slip) means the table would end up half-filled, so the whole
  // match goes to admin approval instead.
  let tournamentApplied = false;
  let pending = input.pendingTournament ?? null;

  if (input.tournament) {
    const { num, round, table } = input.tournament;
    try {
      const { data: slot } = await supabase
        .from("tournament_matches")
        .select("id, player_name")
        .eq("tournament_num", num)
        .eq("round_type", round)
        .eq("table_identifier", table);
      const slotRows = slot ?? [];
      const usedSlotIds = new Set<string>();
      const pairs = rows.map((pr) => {
        const lower = pr.player_name.toLowerCase();
        const target = slotRows.find((r) => {
          if (usedSlotIds.has(r.id)) return false;
          const rn = (r.player_name ?? "").toLowerCase();
          return rn === lower || rn.includes(lower) || lower.includes(rn);
        });
        if (target) usedSlotIds.add(target.id);
        return { pr, target };
      });
      const leftover = slotRows.filter((r) => !usedSlotIds.has(r.id));
      const missed = pairs.filter((p) => !p.target);

      if (slotRows.length && (missed.length > 0 || leftover.length > 0)) {
        // Roster mismatch → route to approval instead of a partial write.
        pending = {
          num,
          round,
          table,
          unmatched: missed.map((m, i) => ({
            detected: m.pr.player_name,
            suggested: leftover[i]?.player_name ?? null,
          })),
        };
      } else {
        if (screenshotPath) {
          await supabase.from("tournament_table_screenshots").upsert(
            {
              tournament_num: num,
              round_type: round,
              table_identifier: table,
              image_url: screenshotPath,
              created_by: input.userId,
            },
            { onConflict: "tournament_num,round_type,table_identifier" },
          );
        }
        for (const { pr, target } of pairs) {
          if (!target) continue;
          await supabase
            .from("tournament_matches")
            .update({
              placement: pr.placement,
              points: pr.points,
              leader_name: pr.leader_name,
              updated_at: new Date().toISOString(),
            })
            .eq("id", target.id);
        }
        tournamentApplied = true;
      }
    } catch (e) {
      console.error("Tournament write failed:", e);
      tournamentApplied = false;
    }
  }

  // 6. Queue for admin approval instead of writing the tournament table
  let pendingReview = false;
  if (!tournamentApplied && pending) {
    const { error } = await supabase.from("tournament_pending_matches").insert({
      game_id: saveResult.game_id,
      tournament_num: pending.num,
      round_type: pending.round,
      table_identifier: pending.table,
      submitted_by: input.userId,
      detected_players: rows,
      unmatched: pending.unmatched,
    });
    if (error) console.error("Pending tournament review insert failed:", error);
    else pendingReview = true;
  }

  // Two players can both pass the first check before either save finishes.
  // Always check once more unless the uploader explicitly confirmed a warning.
  const postSaveDuplicate = input.confirmDuplicate
    ? null
    : await findBestDuplicate(rows, { excludeGameId: saveResult.game_id }).catch((error) => {
        console.error("Post-upload duplicate check failed:", error);
        return null;
      });

  return { status: "ok", saveResult, publicMatchId, tournamentApplied, pendingReview, postSaveDuplicate };
}


/** Look up which (round, table) inside a tournament matches a set of detected players. */
export async function detectTournamentTable(
  tournamentNum: number,
  detectedPlayers: string[],
): Promise<{ round: string; table: string } | null> {
  const keys = detectedPlayers
    .map((n) => n.toLowerCase().trim())
    .filter(Boolean);
  if (keys.length < 2) return null;
  const { data } = await supabase
    .from("tournament_matches")
    .select("round_type, table_identifier, player_name")
    .eq("tournament_num", tournamentNum);
  if (!data) return null;
  const groups = new Map<string, { round: string; table: string; players: string[] }>();
  for (const r of data) {
    const k = `${r.round_type}__${r.table_identifier}`;
    if (!groups.has(k))
      groups.set(k, { round: r.round_type, table: r.table_identifier, players: [] });
    groups.get(k)!.players.push((r.player_name ?? "").toLowerCase().trim());
  }
  let best: { round: string; table: string } | null = null;
  let bestScore = 0;
  for (const g of groups.values()) {
    const score = keys.reduce((acc, dk) => {
      const hit = g.players.some((p) => p === dk || p.includes(dk) || dk.includes(p));
      return acc + (hit ? 1 : 0);
    }, 0);
    if (score > bestScore) {
      bestScore = score;
      best = { round: g.round, table: g.table };
    }
  }
  return best && bestScore >= 2 ? best : null;
}
