import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Scale, ThumbsDown, ThumbsUp } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { castLeagueVoidVote } from "@/lib/league-void.functions";
import { needsVoidVote, voidRoster, type VoidProposal, type VoidVote } from "@/lib/league-void";
import { SELECT_COLS, isMember, seatsOf, type LfgRow } from "@/lib/lfg-seats";

type VoteRow = VoidVote & { proposal_id: string; user_id: string };

function useUserId() {
  const [userId, setUserId] = useState<string | null>(null);
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setUserId(data.session?.user.id ?? null));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setUserId(s?.user.id ?? null));
    return () => sub.subscription.unsubscribe();
  }, []);
  return userId;
}

export function useLeagueVoid(lobbyId: number | null | undefined) {
  return useQuery({
    queryKey: ["league-void", lobbyId],
    enabled: !!lobbyId,
    queryFn: async () => {
      const { data: p } = await supabase.from("league_void_proposals" as never).select("id,lobby_id,game_id,reason,proposed_by_name,created_at").eq("lobby_id", lobbyId!).maybeSingle();
      const proposal = (p as VoidProposal | null) ?? null;
      if (!proposal) return { proposal: null, votes: [] as VoteRow[] };
      const { data: v } = await supabase.from("league_void_votes" as never).select("proposal_id,user_id,player_key,player_name,vote").eq("proposal_id", proposal.id);
      return { proposal, votes: ((v ?? []) as VoteRow[]) };
    },
  });
}

function VoteButtons({ proposalId, lobbyId, mine, onDone }: { proposalId: string; lobbyId: number; mine?: "agree" | "disagree" | null; onDone?: () => void }) {
  const cast = useServerFn(castLeagueVoidVote);
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const vote = async (v: "agree" | "disagree") => {
    setBusy(true);
    try {
      await cast({ data: { proposalId, vote: v } });
      toast.success(v === "agree" ? "You agreed to void this result." : "You disagreed with voiding this result.");
      void qc.invalidateQueries({ queryKey: ["league-void", lobbyId] });
      void qc.invalidateQueries({ queryKey: ["my-void-votes"] });
      onDone?.();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save your vote");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex flex-wrap gap-2">
      <Button size="sm" variant={mine === "agree" ? "default" : "outline"} disabled={busy} onClick={() => void vote("agree")}><ThumbsUp className="size-4" /> Agree to void</Button>
      <Button size="sm" variant={mine === "disagree" ? "default" : "outline"} disabled={busy} onClick={() => void vote("disagree")}><ThumbsDown className="size-4" /> Disagree</Button>
    </div>
  );
}

/** Shows an open void suggestion with every player's vote; seated players can vote. Advisory only. */
export function LeagueVoidPanel({ lobbyId, roster, canVote }: { lobbyId: number | null | undefined; roster: string[]; canVote: boolean }) {
  const userId = useUserId();
  const { data } = useLeagueVoid(lobbyId);
  if (!data?.proposal || !lobbyId) return null;
  const { proposal, votes } = data;
  const entries = voidRoster(roster, votes);
  const mine = votes.find((v) => v.user_id === userId)?.vote ?? null;
  return (
    <section aria-label="League void proposal" className="mb-4 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm space-y-3">
      <div>
        <h3 className="font-medium flex items-center gap-2"><Scale className="size-4 shrink-0" /> Voiding this League result was suggested</h3>
        <p className="mt-1 break-words">“{proposal.reason}”</p>
        <p className="text-xs text-muted-foreground">Suggested by {proposal.proposed_by_name} · {new Date(proposal.created_at).toLocaleString()}</p>
      </div>
      <ul className="grid gap-1 sm:grid-cols-2">
        {entries.map((e) => (
          <li key={e.name} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
            <span className="truncate">{e.name}</span>
            <span className={e.vote === "agree" ? "text-emerald-400" : e.vote === "disagree" ? "text-coral" : "text-muted-foreground"}>
              {e.vote === "agree" ? "Agrees" : e.vote === "disagree" ? "Disagrees" : "Awaiting vote"}
            </span>
          </li>
        ))}
      </ul>
      {canVote && <VoteButtons proposalId={proposal.id} lobbyId={lobbyId} mine={mine} />}
      <p className="text-xs text-muted-foreground">Votes are shown to admins only as guidance. Nothing changes automatically.</p>
    </section>
  );
}

/** Reminds signed-in seated players to vote on open void suggestions; closing hides it until the next visit. */
export function LeagueVoidPrompt() {
  const userId = useUserId();
  const [dismissed, setDismissed] = useState<string[]>([]);
  const { data = [] } = useQuery({
    queryKey: ["my-void-votes", userId],
    enabled: !!userId,
    staleTime: 30_000,
    refetchInterval: 120_000,
    queryFn: async () => {
      const { data: props } = await supabase.from("league_void_proposals" as never).select("id,lobby_id,game_id,reason,proposed_by_name,created_at").order("created_at", { ascending: false }).limit(50);
      const proposals = (props ?? []) as VoidProposal[];
      if (!proposals.length) return [];
      const [{ data: votes }, { data: lobbies }, { data: maps }, { data: ratings }] = await Promise.all([
        supabase.from("league_void_votes" as never).select("proposal_id,user_id").eq("user_id", userId!).in("proposal_id", proposals.map((p) => p.id)),
        supabase.from("active_async_matches").select(SELECT_COLS).in("id", proposals.map((p) => p.lobby_id)),
        supabase.from("player_discord_map").select("player_key,discord_user_id").eq("claimed_by", userId!),
        supabase.from("player_ratings").select("player_key").eq("claimed_by", userId!),
      ]);
      const voted = new Set(((votes ?? []) as { proposal_id: string }[]).map((v) => v.proposal_id));
      const ids = (maps ?? []).map((m) => m.discord_user_id).filter((x): x is string => !!x);
      const igns = [...new Set([...(maps ?? []).map((m) => m.player_key), ...(ratings ?? []).map((r) => r.player_key)].filter((x): x is string => !!x))];
      const rows = (lobbies ?? []) as unknown as LfgRow[];
      return proposals.filter((p) => {
        if (voted.has(p.id)) return false;
        const row = rows.find((r) => r.id === p.lobby_id);
        if (!row || !row.is_league || row.linked_game_id !== p.game_id) return false;
        const seats = seatsOf(row, {});
        return (ids.length ? ids : [null]).some((discordId) => (igns.length ? igns : [null]).some((ign) => isMember(row, seats, { userId, discordId, ign })));
      });
    },
  });
  const next = useMemo(() => data.find((p) => !dismissed.includes(p.id) && needsVoidVote([], userId)), [data, dismissed, userId]);
  if (!next) return null;
  const close = () => setDismissed((d) => [...d, next.id]);
  return (
    <Dialog open onOpenChange={(o) => { if (!o) close(); }}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Scale className="size-5 shrink-0" /> Vote: void League lobby #{next.lobby_id}?</DialogTitle>
          <DialogDescription>{next.proposed_by_name} suggested voiding this League result. Do you agree? Nothing changes automatically.</DialogDescription>
        </DialogHeader>
        <p className="rounded-md border border-border bg-background/60 p-3 text-sm break-words">“{next.reason}”</p>
        <VoteButtons proposalId={next.id} lobbyId={next.lobby_id} onDone={close} />
        <Link to="/lfg/$id" params={{ id: String(next.lobby_id) }} onClick={close} className="text-sm text-teal underline">Open the lobby</Link>
      </DialogContent>
    </Dialog>
  );
}
