import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

type RpcResult = { ok?: boolean; error?: string; proposal_id?: string };

const proposeSchema = z.object({ lobbyId: z.number().int().positive(), gameId: z.string().uuid(), reason: z.string().trim().min(3).max(1000) });
const voteSchema = z.object({ proposalId: z.string().uuid(), vote: z.enum(["agree", "disagree"]) });

/** Seated League players suggest voiding a linked result; the proposer is recorded as agreeing. */
export const proposeLeagueVoid = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => proposeSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { userId } = context as { userId: string };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: res, error } = await (supabaseAdmin as any).rpc("propose_league_void_for", { p_uid: userId, p_lobby_id: data.lobbyId, p_game_id: data.gameId, p_reason: data.reason });
    const r = res as RpcResult | null;
    if (error || !r?.ok) throw new Error(r?.error ?? "Could not send your suggestion. Please try again.");
    return { ok: true, proposalId: r.proposal_id ?? null };
  });

/** Seated players agree or disagree; advisory only, nothing changes automatically. */
export const castLeagueVoidVote = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => voteSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { userId } = context as { userId: string };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: res, error } = await (supabaseAdmin as any).rpc("cast_league_void_vote_for", { p_uid: userId, p_proposal_id: data.proposalId, p_vote: data.vote });
    const r = res as RpcResult | null;
    if (error || !r?.ok) throw new Error(r?.error ?? "Could not save your vote. Please try again.");
    return { ok: true };
  });
