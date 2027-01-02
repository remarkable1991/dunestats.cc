import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { buildPersonalRecap, recapKey, type RecapGame, type RecapDelta, type RecapTournament, type RecapFinish, type RecapRatingRow } from "./personal-recap";

/** Public scorecards only: no account, registration, email or identity-map data. */
export const getPersonalRecap = createServerFn({ method: "GET" })
  .inputValidator(z.object({ player: z.string().max(120) }))
  .handler(async ({ data }) => {
    const { createClient } = await import("@supabase/supabase-js");
    const key = process.env["SUPABASE_PUBLISHABLE_KEY"]!;
    const db = createClient(process.env["SUPABASE_URL"]!, key, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { fetch: (input, init) => {
        const headers = new Headers(init?.headers);
        if (key.startsWith("sb_") && headers.get("Authorization") === `Bearer ${key}`) headers.delete("Authorization");
        headers.set("apikey", key);
        return fetch(input, { ...init, headers, signal: AbortSignal.timeout(12000) });
      } },
    });
    const player = recapKey(data.player);
    if (!player) return null;
    const pattern = player.replace(/[\\%_]/g, "\\$&");
    // Page the narrow personal history, never download the global result table.
    const { fetchAllPages } = await import("./paged-fetch");
    const [mine, deltas, ts, fs, current] = await Promise.all([
      fetchAllPages<{ game_id: string }>((from,to,count) => db.from("game_results").select("game_id", count ? { count: "exact" } : {}).ilike("player_name", pattern).order("id").range(from,to)),
      fetchAllPages<RecapDelta>((from,to,count) => db.from("league_match_rating_deltas").select("game_id,season,elo_delta,created_at,rank_after", count ? { count: "exact" } : {}).eq("player_key",player).order("game_id").order("season").range(from,to)),
      db.from("tournaments").select("tournament_num,name,start_date,end_date").gte("start_date","2026-01-01").lt("start_date","2027-01-01"),
      fetchAllPages<RecapFinish>((from,to,count) => db.from("past_tournament_results").select("tournament_num,round_type,table_identifier,placement,player_name", count ? { count: "exact" } : {}).ilike("player_name",pattern).order("id").range(from,to)),
      fetchAllPages<RecapFinish>((from,to,count) => db.from("tournament_matches").select("tournament_num,round_type,table_identifier,placement,player_name", count ? { count: "exact" } : {}).ilike("player_name",pattern).order("id").range(from,to)),
    ]);
    if (ts.error) throw new Error("Your recap could not be loaded. Please try again.");
    if (!mine.length && !fs.length && !current.length) return null;
    const ids = [...new Set(mine.map(m => m.game_id))];
    const history: RecapGame[] = [];
    // At most four simultaneous requests, with 100 IDs per URL.
    for (let i=0;i<ids.length;i+=400) {
      const batches = [0,100,200,300].map(offset => ids.slice(i+offset,i+offset+100)).filter(batch => batch.length);
      const pages = await Promise.all(batches.map(async batch => {
        const result = await db.from("games").select("id,public_match_id,source,created_at,is_league,tournament_num,board_version,has_rise_of_ix,has_immortality,has_epic_mode,game_results(player_name,leader_name,points,placement,elo_delta_overall)")
          .in("id",batch).lt("created_at","2027-01-01");
        if (result.error) throw new Error("Your recap could not be loaded. Please try again.");
        return result.data as RecapGame[];
      }));
      history.push(...pages.flat());
    }
    const unique = new Map<string,RecapFinish>();
    for (const f of [...fs,...current]) {
      const id = `${f.tournament_num}:${f.round_type}:${f.table_identifier}:${recapKey(f.player_name)}`;
      if (f.placement != null || !unique.has(id)) unique.set(id, f);
    }
    const base = buildPersonalRecap(player, history, deltas, ts.data as RecapTournament[], [...unique.values()]);
    const ratingRows = history.flatMap(g => g.game_results.filter(s=>recapKey(s.player_name)===player).map(s=>({game_id:g.id,player_name:s.player_name,elo_delta_overall:s.elo_delta_overall,games:{created_at:g.created_at}})));
    // Only the three regular rivals, using public scorecard history (including rating baselines).
    const opponentRows = await Promise.all(base.rivals.map(r => {
      const escaped = r.key.replace(/[\\%_]/g, "\\$&");
      return fetchAllPages<RecapRatingRow>((from,to,count)=>db.from("game_results").select("game_id,player_name,elo_delta_overall,games!inner(created_at)",count ? {count:"exact"}:{}).ilike("player_name",escaped).lt("games.created_at","2027-01-01").order("id").range(from,to).returns<RecapRatingRow[]>());
    }));
    return buildPersonalRecap(player, history, deltas, ts.data as RecapTournament[], [...unique.values()], [...ratingRows,...opponentRows.flat()]);
  });
