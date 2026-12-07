import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Ban, Clock, ImageUp, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { completeStatsCount, isOverdueLeague, latestStatsByPlayer, notPlayedLocked, type OverdueReport } from "@/lib/lfg-overdue";
import { ReportIssueDialog } from "@/components/ReportIssueDialog";
import { VOID_PREFILL } from "@/lib/league-void";
import { leadersForMode, UNKNOWN_LEADER } from "@/lib/leader-translate";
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

const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"];
const MAX_UPLOAD = 8 * 1024 * 1024;

/**
 * The manual report page's form: a page-wide paste / drop area for the Game History screenshot, optional leader/VP/rank,
 * and "not played" (or a void suggestion once someone uploaded). Admins pass `seatNames` to answer for a seat.
 */
export function OverdueReportForm({ lobbyId, seatNames, onDone, format }: { lobbyId: number; seatNames?: string[]; onDone?: () => void; format?: Pick<LfgRow, "board_type" | "expansions" | "modules" | "mode"> }) {
  const report = useServerFn(reportOverdueLeague);
  const list = useServerFn(listOverdueReports);
  const { data: existing = [] } = useQuery({ queryKey: ["overdue-reports", lobbyId], queryFn: () => list({ data: { lobbyId } }) });
  const locked = notPlayedLocked(existing);
  const leaders = useMemo(() => { if (!format) return [UNKNOWN_LEADER]; const l = leadersForMode(lobbyFormat(format)); return [UNKNOWN_LEADER, ...l.preferred, ...l.others]; }, [format]);
  const [leader, setLeader] = useState("");
  const [vp, setVp] = useState("");
  const [rank, setRank] = useState("");
  const qc = useQueryClient();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [picked, setPicked] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const forOther = !!seatNames;
  // Names can resolve after the first render, so the selection is derived instead of frozen in state.
  const player = forOther ? (seatNames!.includes(picked) ? picked : seatNames![0] ?? "") : "";

  const attach = useCallback((f: File | null | undefined) => {
    if (!f) return;
    if (!IMAGE_TYPES.includes(f.type)) return void toast.error("Use a PNG, JPG or WebP screenshot.");
    if (f.size > MAX_UPLOAD) return void toast.error("Screenshot is too large (max 8 MB).");
    setFile(f);
  }, []);

  useEffect(() => {
    if (!file) { setPreview(null); return; }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  // This form only lives on the manual report page, so a paste anywhere on it is the Game History screenshot.
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const img = [...(e.clipboardData?.files ?? [])].find((f) => f.type.startsWith("image/"));
      if (!img) return;
      e.preventDefault();
      attach(img);
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [attach]);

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
      toast.success(action === "not_played" ? "Thanks — the lobby is cancelled." : forOther ? `Saved the Game History for ${player}.` : "Thanks — your screenshot was sent to the admins.");
      void qc.invalidateQueries({ queryKey: ["my-pending-lfg"] });
      void qc.invalidateQueries({ queryKey: ["my-overdue-answers"] });
      void qc.invalidateQueries({ queryKey: ["overdue-reports", lobbyId] });
      setFile(null); setLeader(""); setVp(""); setRank("");
      onDone?.();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  };

  const whose = forOther ? "their" : "your";
  return (
    <div className="space-y-5 text-sm">
      {forOther && (
        <label className="block">
          <span className="font-medium">Which player is this for?</span>
          <select className="mt-1 w-full rounded-md border border-border bg-background px-2 py-2" value={player} onChange={(e) => setPicked(e.target.value)}>
            {seatNames!.map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
      )}

      <div className="space-y-2">
        <h2 className="font-medium">1. Add the Game History screenshot</h2>
        <div
          role="button" tabIndex={0} aria-label="Add Game History screenshot"
          onClick={() => inputRef.current?.click()}
          onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); inputRef.current?.click(); } }}
          onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => { e.preventDefault(); setDragging(false); attach(e.dataTransfer.files[0]); }}
          className={`flex min-h-48 cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed p-6 text-center transition-colors ${dragging ? "border-primary bg-primary/10" : "border-primary/50 bg-primary/5 hover:bg-primary/10"}`}
        >
          {file && preview ? (
            <>
              <img src={preview} alt="Your attached Game History screenshot" className="max-h-72 w-auto rounded-md border border-border" />
              <p className="text-muted-foreground">{file.name} · {(file.size / 1024 / 1024).toFixed(1)} MB</p>
              <p className="text-xs text-muted-foreground">Paste, drop or click to replace it</p>
            </>
          ) : (
            <>
              <ImageUp className="size-10 text-primary" />
              <p className="text-lg font-medium">Press Ctrl+V to paste your screenshot</p>
              <p className="text-muted-foreground">or drag it here, or click to choose a file</p>
            </>
          )}
        </div>
        <input ref={inputRef} type="file" accept="image/png,image/jpeg,image/webp" aria-label="Game History screenshot file" className="sr-only"
          onChange={(e) => { attach(e.target.files?.[0]); e.target.value = ""; }} />
        {file && <Button variant="ghost" size="sm" onClick={() => setFile(null)} disabled={busy}><X className="size-4" /> Remove screenshot</Button>}
        <details className="rounded-md border border-border p-3">
          <summary className="cursor-pointer font-medium">Where do I find Game History?</summary>
          <div className="mt-3 space-y-3">
            <p>In Dune: Imperium, click the <b>Play History</b> button on the right side of the main menu.</p>
            <img src={playHistoryButton.url} alt="The Play History button in the main menu" className="h-40 w-auto rounded-md border border-border" loading="lazy" />
            <p>Open <b>Game History</b> and take a screenshot of the list showing this game.</p>
            <img src={gameHistoryExample.url} alt="Example of the Game History screen" className="w-full rounded-md border border-border" loading="lazy" />
          </div>
        </details>
      </div>

      <fieldset className="space-y-2">
        <legend className="font-medium">2. Optional: {whose} result</legend>
        <p className="text-xs text-muted-foreground">This prefills {whose} row of the final score on the lobby. Nothing is submitted until all players' results are filled in.</p>
        <div className="grid gap-2 sm:grid-cols-3">
          <label className="text-xs">Leader
            <input list={`overdue-leaders-${lobbyId}`} value={leader} onChange={(e) => setLeader(e.target.value)} className="mt-1 w-full rounded-md border border-border bg-background px-2 py-1.5 text-sm" />
            <datalist id={`overdue-leaders-${lobbyId}`}>{leaders.map((l) => <option key={l} value={l} />)}</datalist>
            <button type="button" className="mt-1 text-xs text-primary underline underline-offset-2" onClick={() => setLeader(UNKNOWN_LEADER)}>Don't know the leader</button>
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

      <Button size="lg" className="w-full" disabled={busy || !file || (forOther && !player)} onClick={() => void submit("history")}>
        <ImageUp className="size-4" /> {busy ? "Sending…" : file ? "Send Game History" : "Add a screenshot first"}
      </Button>

      <div className="space-y-2 border-t border-border pt-4">
        <h2 className="font-medium">Game not played, or should it not count?</h2>
        {locked ? (
          <>
            <p className="text-muted-foreground">Someone already uploaded Game History, so this game was played. You can suggest voiding the result instead.</p>
            <ReportIssueDialog lobbyId={lobbyId} prefillReason={VOID_PREFILL} label="Suggest voiding this result" />
          </>
        ) : (
          <Button variant="outline" disabled={busy || (forOther && !player)} onClick={() => void submit("not_played")}>
            <Ban className="size-4" /> Game wasn't played / voided
          </Button>
        )}
      </div>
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
            This game started over 3 hours ago and no result has been uploaded. Upload your Game History, or tell us it wasn't played, so ratings stay correct.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-2 sm:grid-cols-2">
          <Button asChild>
            <Link to="/lfg/$id/manualreport" params={{ id: String(next.id) }} onClick={close}>Report this game</Link>
          </Button>
          <Button asChild variant="outline">
            <Link to="/lfg/$id" params={{ id: String(next.id) }} onClick={close}>Open the lobby</Link>
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Shows what players (or admins for them) answered on an overdue League game. */
export function OverdueReportsList({ lobbyId, seatCount, children }: { lobbyId: number; seatCount?: number; children?: ReactNode }) {
  const list = useServerFn(listOverdueReports);
  const { data = [] } = useQuery({ queryKey: ["overdue-reports", lobbyId], queryFn: () => list({ data: { lobbyId } }) });
  useEffect(() => { /* keeps hook order stable */ }, []);
  const statCount = useMemo(() => completeStatsCount(latestStatsByPlayer(data)), [data]);
  if (data.length === 0 && !children) return null;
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
      {data.length === 0 && <p className="text-muted-foreground">No player has reported this game yet.</p>}
      {children}
    </section>
  );
}
