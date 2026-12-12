import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { leagueFormatProblems, type LeagueFormatRow } from "./league-formats";

const COLS = "id,name,board_type,expansions,modules,mode,start_date,end_date,url";
const list = z.array(z.string().trim().min(1).max(60)).max(12);

/** Creates or edits a League format; main admins and LFG admins only, verified before the service write. */
export const saveLeagueFormat = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({
    id: z.number().int().positive().nullable(),
    name: z.string().trim().min(1).max(80),
    board_type: z.enum(["Uprising", "Base game"]),
    expansions: list,
    modules: list,
    mode: z.string().trim().max(60).nullable(),
    start_date: z.string().datetime(),
    end_date: z.string().datetime(),
    url: z.string().trim().url().startsWith("https://").max(500).nullable(),
  }))
  .handler(async ({ data, context }) => {
    const ctx = context as unknown as { supabase: any; userId: string };
    const [admin, lfgAdmin] = await Promise.all(
      (["admin", "lfg_admin"] as const).map((role) => ctx.supabase.rpc("has_role", { _user_id: ctx.userId, _role: role })),
    );
    if (!admin?.data && !lfgAdmin?.data) throw new Error("Admins and LFG admins only");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const db = supabaseAdmin as any;

    const { data: existing, error: readError } = await db.from("league_presets").select("id,name,start_date,end_date");
    if (readError) throw new Error("The formats could not be read.");
    const problems = leagueFormatProblems(data, existing ?? []);
    if (problems.length) throw new Error(problems.join(" "));

    const values = {
      name: data.name, board_type: data.board_type, expansions: data.expansions, modules: data.modules,
      mode: data.mode || null, start_date: data.start_date, end_date: data.end_date, url: data.url || null,
    };
    const query = data.id === null
      ? db.from("league_presets").insert(values)
      : db.from("league_presets").update(values).eq("id", data.id);
    const { data: saved, error } = await query.select(COLS).maybeSingle();
    if (error || !saved) {
      console.error("[league-formats] save failed", error);
      throw new Error("The format could not be saved.");
    }
    return saved as LeagueFormatRow;
  });
