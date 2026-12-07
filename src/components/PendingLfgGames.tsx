import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Swords } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { isOverdueLeague } from "@/lib/lfg-overdue";
import { SELECT_COLS, isMember, seatsOf, type LfgRow } from "@/lib/lfg-seats";

export type PendingLeagueRow = LfgRow & { started_at: string | null };

/** Started League lobbies the signed-in player sits in that still have no linked result. Casual games are excluded. */
export function useMyPendingLeague() {
  const [userId, setUserId] = useState<string | null>(null);
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setUserId(data.session?.user.id ?? null));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setUserId(s?.user.id ?? null));
    return () => sub.subscription.unsubscribe();
  }, []);

  const { data = [] } = useQuery({
    queryKey: ["my-pending-lfg", userId],
    enabled: !!userId,
    staleTime: 30_000,
    refetchInterval: 60_000,
    queryFn: async () => {
      if (!userId) return [];
      const [{ data: maps }, { data: ratings }, { data: lobbies, error }] = await Promise.all([
        supabase.from("player_discord_map").select("player_key,discord_user_id").eq("claimed_by", userId),
        supabase.from("player_ratings").select("player_key").eq("claimed_by", userId),
        supabase.from("active_async_matches").select(SELECT_COLS).eq("status", "started").eq("is_league", true).is("linked_game_id", null).order("started_at", { ascending: false }).limit(200),
      ]);
      if (error) throw error;
      const discordIds = (maps ?? []).map((m) => m.discord_user_id).filter((x): x is string => !!x);
      const igns = [...new Set([...(maps ?? []).map((m) => m.player_key), ...(ratings ?? []).map((r) => r.player_key)].filter((x): x is string => !!x))];
      return ((lobbies ?? []) as unknown as PendingLeagueRow[]).filter((row) => {
        const seats = seatsOf(row, {});
        const ids = discordIds.length ? discordIds : [null];
        const names = igns.length ? igns : [null];
        return ids.some((discordId) => names.some((ign) => isMember(row, seats, { userId, discordId, ign })));
      });
    },
  });
  return { userId, data };
}

/** Upload-page list of the player's League games awaiting a result. */
export function PendingLfgGames() {
  const { userId, data } = useMyPendingLeague();
  if (!userId || data.length === 0) return null;
  return (
    <section aria-label="Your League games awaiting a result" className="border-b border-primary/30 py-4">
      <h3 className="font-display text-lg flex items-center gap-2 text-sand mb-3">
        <Swords className="size-5 shrink-0" /> Your League games awaiting a result ({data.length})
      </h3>
      <ul className="space-y-2">
        {data.map((r) => (
          <li key={r.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-lg border border-border/60 bg-background/60 px-3 py-3 text-sm">
            <div className="min-w-0">
              <div className="truncate font-medium">Lobby #{r.id} · {r.is_league ? "League" : "Casual"}{r.match_id ? ` · ${r.match_id}` : ""}</div>
              <div className={`mt-1 text-xs ${isOverdueLeague(r) ? "text-amber-500" : "text-teal"}`}>{isOverdueLeague(r) ? "Over 3 hours old · Played or not? Tell us" : "Started · Awaiting result"}</div>
            </div>
            <Button asChild size="sm" variant="outline" className="shrink-0">
              {isOverdueLeague(r)
                ? <Link to="/lfg/$id/manualreport" params={{ id: String(r.id) }}>Report this game</Link>
                : <Link to="/lfg/$id" params={{ id: String(r.id) }}>Report on lobby</Link>}
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
