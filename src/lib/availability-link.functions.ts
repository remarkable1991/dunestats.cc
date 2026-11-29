import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const norm = (s: string | null | undefined) => String(s ?? "").trim().toLowerCase();
const like = (s: string) => s.trim().replace(/[%_\\]/g, "\\$&");
const strs = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as any;
}

/** Admin: signed availability links + Discord IDs for a table's players. */
export const createAvailabilityLinks = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ tournamentNum: z.number().int(), players: z.array(z.string().min(1).max(80)).max(8) }))
  .handler(async ({ data, context }) => {
    const ctx = context as any;
    const { data: isAdmin } = await ctx.supabase.rpc("has_role", { _user_id: ctx.userId, _role: "admin" });
    if (!isAdmin) throw new Error("Admins only");
    const db = await admin();
    const { signAvailabilityToken } = await import("./availability-link.server");
    const keys = data.players.map(norm);
    const { data: maps } = await db.from("player_discord_map").select("player_key,discord_user_id,discord_username").in("player_key", keys);
    const byKey = new Map<string, any>();
    for (const m of (maps ?? []) as any[]) if (m.discord_user_id && !byKey.has(norm(m.player_key))) byKey.set(norm(m.player_key), m);
    return Promise.all(data.players.map(async (p) => ({
      name: p,
      token: await signAvailabilityToken({ n: data.tournamentNum, p: p.trim() }),
      discordId: (byKey.get(norm(p))?.discord_user_id as string | undefined) ?? null,
    })));
  });

async function loadClaim(token: string) {
  const { verifyAvailabilityToken } = await import("./availability-link.server");
  const claim = await verifyAvailabilityToken(token);
  if (!claim) throw new Error("This link is invalid.");
  const db = await admin();
  const { data: regs } = await db.from("tournament_registrations").select("id,direwolf_name,discord_username,availability,timezone,updated_at")
    .eq("tournament_num", claim.n).ilike("direwolf_name", like(claim.p)).order("updated_at", { ascending: false }).limit(1);
  const { data: t } = await db.from("tournaments").select("tournament_num,name,hide_tournament_number").eq("tournament_num", claim.n).maybeSingle();
  if (!t) throw new Error("Tournament not found.");
  return { db, claim, reg: (regs?.[0] ?? null) as any, t: t as any };
}

/** Public, token-gated: the locked player's current availability. */
export const getAvailabilityByToken = createServerFn({ method: "POST" })
  .inputValidator(z.object({ token: z.string().min(10).max(600) }))
  .handler(async ({ data }) => {
    const { db, claim, reg, t } = await loadClaim(data.token);
    let availability = strs(reg?.availability);
    if (!reg) {
      const { data: seat } = await db.from("tournament_matches").select("player_availability").eq("tournament_num", claim.n).ilike("player_name", like(claim.p)).limit(1);
      availability = strs(seat?.[0]?.player_availability);
    }
    return {
      playerName: (reg?.direwolf_name as string | undefined)?.trim() ?? claim.p,
      discordUsername: (reg?.discord_username as string | null | undefined) ?? null,
      tournamentName: String(t.name ?? ""),
      tournamentNum: claim.n,
      hideNumber: !!t.hide_tournament_number,
      availability,
    };
  });

/** Public, token-gated: replace availability for the locked player only (works when registration is closed). */
export const saveAvailabilityByToken = createServerFn({ method: "POST" })
  .inputValidator(z.object({ token: z.string().min(10).max(600), availability: z.array(z.string().datetime()).max(84 * 48) }))
  .handler(async ({ data }) => {
    const { db, claim, reg } = await loadClaim(data.token);
    const availability = [...new Set(data.availability)].sort();
    if (reg) {
      const { error } = await db.from("tournament_registrations").update({ availability, updated_at: new Date().toISOString() }).eq("id", reg.id);
      if (error) throw new Error("Could not save availability.");
    }
    const { data: seats, error: seatErr } = await db.from("tournament_matches").update({ player_availability: availability, updated_at: new Date().toISOString() })
      .eq("tournament_num", claim.n).ilike("player_name", like(claim.p)).select("id");
    if (seatErr) throw new Error("Could not save availability.");
    if (!reg && !(seats ?? []).length) throw new Error("This player is not registered for this tournament.");
    return { ok: true, count: availability.length };
  });
