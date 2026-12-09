import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type RenameMatchPlayerResult = {
  ok: boolean;
  old_name: string;
  new_name: string;
  spelling_only: boolean;
  league_moved: number;
  sp_moved: number;
  recalculated?: number;
};

/**
 * Main-admin correction of one wrong player name on one match. The database
 * RPC moves result SP and recomputes all table rating contributions atomically.
 */
export const renameMatchPlayer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      gameId: z.uuid(),
      oldName: z.string().trim().min(1).max(64),
      newName: z.string().trim().min(1).max(64),
      saveAlias: z.boolean(),
    }),
  )
  .handler(async ({ data, context }): Promise<RenameMatchPlayerResult> => {
    const { data: admin, error } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
    if (error || !admin) throw new Error("Main admins only");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: result, error: e } = await supabaseAdmin.rpc("admin_rename_match_player", {
      p_game_id: data.gameId,
      p_old_name: data.oldName,
      p_new_name: data.newName,
      p_save_alias: data.saveAlias,
      p_actor: context.userId,
    });
    if (e) throw new Error(e.message);
    return result as unknown as RenameMatchPlayerResult;
  });

export type RecalculateMatchRatingsResult = {
  ok: boolean;
  changes: { track: string; player: string; old: number; new: number }[];
};

export const recalculateMatchRatings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ gameId: z.uuid() }))
  .handler(async ({ data, context }): Promise<RecalculateMatchRatingsResult> => {
    const { data: admin, error } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
    if (error || !admin) throw new Error("Main admins only");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: result, error: rpcError } = await supabaseAdmin.rpc("admin_recalculate_match_ratings", {
      p_game_id: data.gameId,
      p_actor: context.userId,
    });
    if (rpcError) throw new Error(rpcError.message);
    return result as unknown as RecalculateMatchRatingsResult;
  });
