import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { providersToReconnect, shouldKeepOther, type MergeAccountSummary } from "@/lib/account-merge";
import { signMergeToken, verifyMergeToken } from "@/lib/account-merge.server";

type Admin = (typeof import("@/integrations/supabase/client.server"))["supabaseAdmin"];

async function summarize(admin: Admin, userId: string): Promise<MergeAccountSummary | null> {
  const [{ data: auth, error }, { data: profile }, { data: ratings }] = await Promise.all([
    admin.auth.admin.getUserById(userId),
    admin.from("profiles").select("username").eq("id", userId).maybeSingle(),
    admin.from("player_ratings").select("player_key, display_name").eq("claimed_by", userId),
  ]);
  if (error || !auth.user) return null;
  const providers = [...new Set([
    ...(auth.user.identities ?? []).map((i) => i.provider),
    ...((auth.user.app_metadata?.["providers"] as string[] | undefined) ?? []),
  ])];
  const names = new Map<string, string>();
  for (const r of ratings ?? []) if (!names.has(r.player_key)) names.set(r.player_key, r.display_name);
  let lifetimeSp = 0;
  if (names.size) {
    const { data: sp } = await admin.from("player_sp").select("player_key, lifetime_sp").in("player_key", [...names.keys()]);
    const best = new Map<string, number>();
    for (const row of sp ?? []) best.set(row.player_key, Math.max(best.get(row.player_key) ?? 0, row.lifetime_sp));
    for (const value of best.values()) lifetimeSp += value;
  }
  return {
    email: auth.user.email ?? null,
    username: profile?.username ?? null,
    providers,
    hasPassword: providers.includes("email"),
    names: [...names.values()],
    lifetimeSp,
  };
}

/** Step 1: while signed in to one account, get a short-lived proof of that sign-in. */
export const startAccountMerge = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => signMergeToken(context.userId, Date.now()));

/** Step 2: signed in to the other account, show what would be kept and what would be closed. */
export const previewAccountMerge = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ token: z.string().min(10).max(600) }))
  .handler(async ({ data, context }) => {
    const closeId = await verifyMergeToken(data.token, Date.now());
    if (!closeId) return { status: "expired" as const };
    if (closeId === context.userId) return { status: "same" as const };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [keep, close, { data: blocker, error }] = await Promise.all([
      summarize(supabaseAdmin, context.userId),
      summarize(supabaseAdmin, closeId),
      supabaseAdmin.rpc("account_merge_blocker", { p_keep: context.userId, p_close: closeId }),
    ]);
    if (!keep || !close) return { status: "expired" as const };
    if (error) throw new Error("Could not check these accounts. Please try again.");
    return { status: "ready" as const, keep, close, blocker: blocker ?? null, keepOther: shouldKeepOther(keep, close) };
  });

/** Step 3: move everything to the signed-in account and close the other sign-in. */
export const completeAccountMerge = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ token: z.string().min(10).max(600), confirmed: z.literal(true) }))
  .handler(async ({ data, context }) => {
    const closeId = await verifyMergeToken(data.token, Date.now());
    if (!closeId) throw new Error("This merge request expired. Please start again.");
    if (closeId === context.userId) throw new Error("Sign in with your other account to merge.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [keep, close] = await Promise.all([summarize(supabaseAdmin, context.userId), summarize(supabaseAdmin, closeId)]);
    if (!keep || !close) throw new Error("One of these accounts no longer exists.");
    const { error } = await supabaseAdmin.rpc("merge_user_accounts", {
      p_keep: context.userId, p_close: closeId, p_closed_email: close.email ?? "", p_closed_providers: close.providers,
    });
    if (error) {
      console.error("[account-merge] merge failed", error.message);
      throw new Error(error.code === "P0001" ? error.message : "Could not merge the accounts. Nothing was changed.");
    }
    const { error: closeError } = await supabaseAdmin.auth.admin.deleteUser(closeId);
    if (closeError) console.error("[account-merge] closing the old sign-in failed", closeError.message);
    else await supabaseAdmin.from("account_merges").update({ login_closed_at: new Date().toISOString() }).eq("kept_user_id", context.userId).eq("closed_user_id", closeId);
    return {
      loginClosed: !closeError,
      reconnect: closeError ? [] : providersToReconnect(keep.providers, close.providers),
      closedHadPassword: close.hasPassword,
      closedEmail: close.email,
    };
  });
