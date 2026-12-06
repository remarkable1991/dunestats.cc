import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Ban, Clock, ImageUp } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { completeStatsCount, isOverdueLeague, latestStatsByPlayer, notPlayedLocked, type OverdueReport } from "@/lib/lfg-overdue";
import { ReportIssueDialog } from "@/components/ReportIssueDialog";
import { VOID_PREFILL } from "@/lib/league-void";
import { leadersForMode } from "@/lib/leader-translate";
import { lobbyFormat } from "@/lib/league-lobby-detect";
import type { LfgRow } from "@/lib/lfg-seats";
import { listOverdueReports, reportOverdueLeague } from "@/lib/lfg-overdue.functions";
import { useMyPendingLeague } from "@/components/PendingLfgGames";
import playHistoryButton from "@/assets/play-history-button.png.asset.json";
import gameHistoryExample from "@/assets/game-history-example.png.asset.json";

const toBase64 = (file: File) => new Promise<string>((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(String(r.result).split(",")[1] ?? "");
  r.onerror = () => reject(r.error);
  r.readAsDataURL(file);
});

/** "Not played" or "Upload Game History" for one overdue League lobby; admins can pick a seat to answer for. */
export function OverdueReportForm({ lobbyId, seatNames, onDone, format }: { lobbyId: number; seatNames?: string[]; onDone?: () => void; format?: Pick<LfgRow, "board_type" | "expansions" | "modules" | "mode"> }) {
  const report = useServerFn(reportOverdueLeague);
  const list = useServerFn(listOverdueReports);
  const { data: existing = [] } = useQuery({ queryKey: ["overdue-reports", lobbyId], queryFn: () => list({ data: { lobbyId } }) });
  const locked = notPlayedLocked(existing);
  const leaders = useMemo(() => { if (!format) return [] as string[]; const l = leadersForMode(lobbyFormat(format)); return [...l.preferred, ...l.others]; }, [format]);
  const [leader, setLeader] = useState("");
  const [vp, setVp] = useState("");
  const [rank, setRank] = useState("");
  const qc = useQueryClient();
  const [mode, setMode] = useState<"choose" | "history">("choose");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [player, setPlayer] = useState(seatNames?.[0] ?? "");
  const forOther = !!seatNames;

  const submit = async (action: "not_played" | "history") => {
    if (action === "not_played" && !confirm(forOther ? `Mark the game as not played for ${player}? The lobby will be cancelled.` : "Mark this game as not played? The lobby will be cancelled.")) return;
    setBusy(true);
    try {
      const extra = action === "history" && file
        ? { imageBase64: await toBase64(file), contentType: file.type as "image/png" | "image/jpeg" | "image/webp" }
        : {};
      const vpNum = vp.trim() === "" ? undefined : Number(vp);
      const stats = action === "history" ? {
        ...(leader.trim() ? { leaderName: leader.trim() } : {}),
        ...(vpNum != null && Number.isInteger(vpNum) && vpNum >= 0 && vpNum <= 99 ? { points: vpNum } : {}),
        ...(rank ? { placement: Number(rank) } : {}),
      } : {};
      await report({ data: { lobbyId, action, ...(forOther ? { playerName: player } : {}), ...extra, ...stats } });
      toast.success(action === "not_played" ? "Thanks — the lobby is cancelled." : "Thanks — your screenshot was sent to the admins.");
      void qc.invalidateQueries({ queryKey: ["my-pending-lfg"] });
      void qc.invalidateQueries({ queryKey: ["overdue-reports", lobbyId] });
      setFile(null); setLeader(""); setVp(""); setRank("");
      setMode("choose");
      onDone?.();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {forOther && (
        <label className="block text-sm">
          <span className="text-muted-foreground">Answer for player</span>
          <select className="mt-1 w-full rounded-md border border-border bg-background px-2 py-2" value={player} onChange={(e) => setPlayer(e.target.value)}>
            {seatNames!.map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
      )}
      {mode === "choose" ? (
        <div className="space-y-2">
          {locked && <p className="text-sm text-muted-foreground">Someone already uploaded Game History, so this game was played. Upload yours too, or suggest voiding the result.</p>}
          <div className="grid gap-2 sm:grid-cols-2">
            {locked ? (
              <ReportIssueDialog lobbyId={lobbyId} prefillReason={VOID_PREFILL} label="Suggest voiding this result" />
            ) : (
              <Button variant="outline" disabled={busy || (forOther && !player)} onClick={() => void submit("not_played")}>
                <Ban className="size-4" /> Game wasn't played / voided
              </Button>
            )}
            <Button disabled={busy} onClick={() => setMode("history")}>
              <ImageUp className="size-4" /> {forOther ? "Upload Game History for this player" : "Upload my Game History"}
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-3 text-sm">
          <p>1. In Dune: Imperium, click the <b>Play History</b> button on the right side of the main menu.</p>
          <img src={playHistoryButton.url} alt="The Play History button in the main menu" className="h-40 w-auto rounded-md border border-border" loading="lazy" />
          <p>2. Open <b>Game History</b> and take a screenshot of the list showing this game.</p>
          <img src={gameHistoryExample.url} alt="Example of the Game History screen" className="w-full rounded-md border border-border" loading="lazy" />
          <input type="file" accept="image/png,image/jpeg,image/webp" aria-label="Game History screenshot"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="block w-full text-sm" />
          <fieldset className="space-y-2 rounded-md border border-border p-2">
            <legend className="px-1 text-xs text-muted-foreground">Optional: {forOther ? "their" : "your"} result (helps prefill the final score)</legend>
            <div className="grid gap-2 sm:grid-cols-3">
              <label className="text-xs">Leader
                <input list={`overdue-leaders-${lobbyId}`} value={leader} onChange={(e) => setLeader(e.target.value)} className="mt-1 w-full rounded-md border border-border bg-background px-2 py-1.5 text-sm" />
                <datalist id={`overdue-leaders-${lobbyId}`}>{leaders.map((l) => <option key={l} value={l} />)}</datalist>
              </label>
              <label className="text-xs">VP
                <input type="number" min={0} max={99} value={vp} onChange={(e) => setVp(e.target.value)} className="mt-1 w-full rounded-md border border-border bg-background px-2 py-1.5 text-sm" />
              </label>
              <label className="text-xs">Rank
                <select value={rank} onChange={(e) => setRank(e.target.value)} className="mt-1 w-full rounded-md border border-border bg-background px-2 py-1.5 text-sm">
                  <option value="">—</option>{[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </label>
            </div>
          </fieldset>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={() => setMode("choose")} disabled={busy}>Back</Button>
            <Button disabled={busy || !file} onClick={() => void submit("history")}>{busy ? "Sending…" : "Send screenshot"}</Button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Pops up after sign-in for overdue League games; closing only hides it until the next visit or reload. */
export function OverdueLeaguePrompt() {
  const { userId, data } = useMyPendingLeague();
  const [dismissed, setDismissed] = useState<number[]>([]);
  const { data: answered = [] } = useQuery({
    queryKey: ["my-overdue-answers", userId, data.map((r) => r.id).join(",")],
    enabled: !!userId && data.length > 0,
    queryFn: async () => {
      const { data: rows } = await supabase.from("lfg_overdue_reports" as never).select("lobby_id").eq("submitted_by", userId!)
        .in("lobby_id", data.map((r) => r.id));
      return ((rows ?? []) as { lobby_id: number }[]).map((r) => r.lobby_id);
    },
  });
  const next = useMemo(() => data.find((r) => isOverdueLeague(r) && !answered.includes(r.id) && !dismissed.includes(r.id)), [data, answered, dismissed]);
  if (!next) return null;
  const close = () => setDismissed((d) => [...d, next.id]);
  return (
    <Dialog open onOpenChange={(o) => { if (!o) close(); }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Clock className="size-5 shrink-0" /> Was League lobby {next.match_id ?? `#${next.id}`} played?</DialogTitle>
          <DialogDescription>
            This game started over 3 hours ago and no result has been uploaded. Tell us what happened so ratings stay correct.
          </DialogDescription>
        </DialogHeader>
        <OverdueReportForm lobbyId={next.id} format={next} onDone={close} />
        <Link to="/lfg/$id" params={{ id: String(next.id) }} onClick={close} className="text-sm text-teal underline">Open the lobby</Link>
      </DialogContent>
    </Dialog>
  );
}

/** Shows what players (or admins for them) answered on an overdue League game. */
export function OverdueReportsList({ lobbyId, seatCount }: { lobbyId: number; seatCount?: number }) {
  const list = useServerFn(listOverdueReports);
  const { data = [] } = useQuery({ queryKey: ["overdue-reports", lobbyId], queryFn: () => list({ data: { lobbyId } }) });
  useEffect(() => { /* keeps hook order stable */ }, []);
  const statCount = useMemo(() => completeStatsCount(latestStatsByPlayer(data)), [data]);
  if (data.length === 0) return null;
  return (
    <section aria-label="Overdue game reports" className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm space-y-2">
      <h3 className="font-medium">Player reports</h3>
      {seatCount ? <p className="text-xs text-muted-foreground">{statCount} of {seatCount} players' leader, VP and rank recorded. The result is only submitted once all are complete.</p> : null}
      <ul className="space-y-2">
        {data.map((r: OverdueReport) => (
          <li key={r.id} className="space-y-1">
            <div>
              <b>{r.player_name}</b>: {r.action === "not_played" ? "Game wasn't played / voided" : "Uploaded Game History"}
              {r.action === "history" && (r.leader_name || r.points != null || r.placement != null) && (
                <span> ({[r.placement != null ? `#${r.placement}` : null, r.leader_name, r.points != null ? `${r.points} VP` : null].filter(Boolean).join(" · ")})</span>
              )}
              {r.on_behalf && <span className="text-muted-foreground"> · filled in by {r.submitted_by_name ?? "an admin"}</span>}
              <span className="text-muted-foreground"> · {new Date(r.created_at).toLocaleString()}</span>
            </div>
            {r.image_url && (
              <a href={r.image_url} target="_blank" rel="noreferrer">
                <img src={r.image_url} alt={`Game History from ${r.player_name}`} className="max-h-48 rounded-md border border-border" loading="lazy" />
              </a>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
