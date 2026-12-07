import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { SELECT_COLS, UNKNOWN_NAME, isMember, leagueKey, seatsOf, type LfgRow } from "@/lib/lfg-seats";
import { resolveLobbyIdentities } from "@/lib/lfg-identities";
import { findSeatByName, isOverdueLeague, type OverdueReport } from "@/lib/lfg-overdue";

const MAX_BYTES = 8 * 1024 * 1024;

/**
 * A seated player (overdue League games only) or an LFG admin (any started League game, on behalf of a seat)
 * reports "not played" (auto-cancels with the SP plan) or attaches a Game History screenshot.
 */
export const reportOverdueLeague = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({
    lobbyId: z.number().int().positive(),
    action: z.enum(["not_played", "history"]),
    playerName: z.string().trim().min(1).max(80).optional(),
    imageBase64: z.string().max(Math.ceil(MAX_BYTES * 1.4)).optional(),
    contentType: z.enum(["image/png", "image/jpeg", "image/webp"]).optional(),
    leaderName: z.string().trim().min(1).max(80).optional(),
    points: z.number().int().min(0).max(99).optional(),
    placement: z.number().int().min(1).max(4).optional(),
  }).refine((d) => d.action !== "history" || (d.imageBase64 && d.contentType), "Attach a screenshot"))
  .handler(async ({ data, context }) => {
    const { userId } = context as { userId: string };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const db = supabaseAdmin as any;
    const [{ data: lobby }, { data: roles }, { data: maps }, { data: ratings }, { data: profile }] = await Promise.all([
      db.from("active_async_matches").select(SELECT_COLS).eq("id", data.lobbyId).maybeSingle(),
      db.from("user_roles").select("role").eq("user_id", userId),
      db.from("player_discord_map").select("player_key,discord_user_id").eq("claimed_by", userId),
      db.from("player_ratings").select("player_key").eq("claimed_by", userId),
      db.from("profiles").select("username").eq("id", userId).maybeSingle(),
    ]);
    if (!lobby) throw new Error("Lobby not found.");
    const row = lobby as LfgRow & { started_at: string | null };
    const staff = ((roles ?? []) as { role: string }[]).some((r) => r.role === "admin" || r.role === "lfg_admin");
    if (!row.is_league || row.status !== "started" || row.linked_game_id) throw new Error("This game no longer needs a report.");
    // Resolve Discord seats to their mapped names, exactly as the lobby page shows them.
    const seatIds = [...new Set([...(row.player_ids ?? []), row.host_id].filter((x): x is string => !!x))];
    let identities = resolveLobbyIdentities([], [], []);
    if (seatIds.length) {
      const { data: idMaps } = await db.from("player_discord_map").select("discord_user_id,player_key,display_name,discord_username").in("discord_user_id", seatIds);
      const missing = seatIds.filter((id) => !(idMaps ?? []).some((m: any) => m.discord_user_id === id && m.player_key));
      const { data: members } = missing.length
        ? await db.from("discord_guild_members").select("discord_user_id,suggested_player_key,display_name,discord_username,global_name").in("discord_user_id", missing)
        : { data: [] };
      identities = resolveLobbyIdentities(seatIds, idMaps ?? [], members ?? []);
    }
    const seats = seatsOf(row, identities.names, identities.keys, identities.handles, identities.verified);
    const discordIds: string[] = (maps ?? []).map((m: any) => m.discord_user_id).filter(Boolean);
    const igns: string[] = [...new Set<string>([...(maps ?? []), ...(ratings ?? [])].map((m: any) => m.player_key).filter(Boolean))];
    const member = (discordIds.length ? discordIds : [null]).some((discordId) =>
      (igns.length ? igns : [null]).some((ign) => isMember(row, seats, { userId, discordId, ign })));
    const myName = igns[0] ?? profile?.username ?? "Player";
    const mine = seats.find((s) => s.webUserId === userId || (s.discordId && discordIds.includes(s.discordId)) || igns.some((i) => leagueKey(i) === leagueKey(s.playerKey ?? s.name)));

    let playerName: string;
    let onBehalf = false;
    if (staff && data.playerName) {
      const seat = findSeatByName(seats, data.playerName);
      if (!seat) throw new Error("That player is not seated in this lobby.");
      playerName = seat.name;
      onBehalf = seat !== mine;
    } else {
      if (!member) throw new Error("Only seated players can report this game.");
      if (!isOverdueLeague(row)) throw new Error("You can report this once the game is 3 hours old.");
      playerName = mine && mine.name !== UNKNOWN_NAME ? mine.name : myName;
    }

    if (data.action === "not_played") {
      const { count } = await db.from("lfg_overdue_reports").select("id", { count: "exact", head: true }).eq("lobby_id", row.id).eq("action", "history");
      if ((count ?? 0) > 0) throw new Error("Someone already uploaded Game History for this game, so it was played. Upload yours or suggest voiding the result.");
    }

    let imagePath: string | null = null;
    if (data.action === "history") {
      const bytes = Buffer.from(data.imageBase64!, "base64");
      if (bytes.length > MAX_BYTES) throw new Error("Screenshot is too large (max 8 MB).");
      const ext = data.contentType === "image/png" ? "png" : data.contentType === "image/webp" ? "webp" : "jpg";
      imagePath = `overdue/${row.id}/${crypto.randomUUID()}.${ext}`;
      const { error } = await db.storage.from("match-screenshots").upload(imagePath, bytes, { contentType: data.contentType });
      if (error) throw new Error("Could not save the screenshot. Please try again.");
    }

    const actorName = igns[0] ?? profile?.username ?? null;
    const { error: insErr } = await db.from("lfg_overdue_reports").insert({
      lobby_id: row.id, player_name: playerName, action: data.action, image_path: imagePath,
      submitted_by: userId, submitted_by_name: actorName, on_behalf: onBehalf,
      ...(data.action === "history" ? { leader_name: data.leaderName ?? null, points: data.points ?? null, placement: data.placement ?? null } : {}),
    });
    if (insErr) throw new Error("Could not save your answer. Please try again.");
    const what = data.action === "not_played" ? "reported the game was not played (lobby cancelled)" : "uploaded a Game History screenshot";
    await db.from("lfg_lobby_events").insert({
      lobby_id: row.id, actor_name: onBehalf ? `${actorName ?? "Admin"} (admin, via Discord)` : null, kind: "overdue_report",
      detail: `${playerName} ${what}`,
    });

    if (data.action === "not_played") {
      const { error } = await db.rpc("lfg_cancel_sp_plan", { p_lobby_id: row.id, p_mode: "cancel", p_actor: userId });
      if (error) throw new Error("Your answer was saved, but the lobby could not be cancelled. An admin will check it.");
    }
    return { ok: true };
  });

/** Public: the answers given for a lobby, with short-lived screenshot links. */
export const listOverdueReports = createServerFn({ method: "GET" })
  .inputValidator(z.object({ lobbyId: z.number().int().positive() }))
  .handler(async ({ data }): Promise<OverdueReport[]> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const db = supabaseAdmin as any;
    const { data: rows } = await db.from("lfg_overdue_reports")
      .select("id,lobby_id,player_name,action,image_path,submitted_by_name,on_behalf,created_at,leader_name,points,placement")
      .eq("lobby_id", data.lobbyId).order("created_at", { ascending: true });
    return Promise.all(((rows ?? []) as any[]).map(async (r) => {
      let image_url: string | null = null;
      if (r.image_path) {
        const { data: s } = await db.storage.from("match-screenshots").createSignedUrl(r.image_path, 3600);
        image_url = s?.signedUrl ?? null;
      }
      return { id: r.id, lobby_id: r.lobby_id, player_name: r.player_name, action: r.action, submitted_by_name: r.submitted_by_name, on_behalf: r.on_behalf, created_at: r.created_at, image_url, leader_name: r.leader_name ?? null, points: r.points ?? null, placement: r.placement ?? null };
    }));
  });
