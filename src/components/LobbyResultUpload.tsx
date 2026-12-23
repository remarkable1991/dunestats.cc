import { useCallback, useEffect, useMemo, useState } from "react";
import { duplicateLeaders, reportMatchForReview } from "@/lib/duplicate-leaders";
import { Link } from "@tanstack/react-router";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { deleteGame, parseScreenshot } from "@/lib/games.functions";
import { DuplicateMatchDialog } from "@/components/DuplicateMatchDialog";
import type { DuplicateMatch } from "@/lib/duplicate-match";
import { normalizeNames } from "@/lib/name-normalize";
import { translateLeader, isCanonicalLeader, leadersForMode, UNKNOWN_LEADER, isUnknownLeader, leaderForSave } from "@/lib/leader-translate";
import { SelectGroup, SelectLabel } from "@/components/ui/select";
import { submitMatch } from "@/lib/match-submit";
import { linkMatchToLobby, lobbyFormat } from "@/lib/league-lobby-detect";
import { recordResultIdentities } from "@/lib/lfg-history.functions";
import { loose, matchScreenshotToSeats, type MatchStatus } from "@/lib/lobby-result-match";
import type { LfgRow, Seat } from "@/lib/lfg-seats";
import { toast } from "sonner";
import { CheckCircle2, AlertTriangle, Loader2, Upload, X, Maximize2, ClipboardList, ChevronUp, ChevronDown } from "lucide-react";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { useUploaderIdentity } from "@/components/UploaderIdentityDialog";
import { manualRowsFromSeats, reorderLobbyRows, snapToSeatNames } from "@/lib/lobby-manual-result";
import { UNKNOWN_NAME } from "@/lib/lfg-seats";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { listOverdueReports } from "@/lib/lfg-overdue.functions";
import { latestStatsByPlayer, prefillRows } from "@/lib/lfg-overdue";
import { SharedNamePicker } from "@/components/SharedNamePicker";
import { loadSharedNames } from "@/lib/shared-names-data";
import { resolveSharedNames, sharedNoteText, type SharedNote } from "@/lib/shared-names";
import exampleMatch from "@/assets/example-match.png.asset.json";

type Row = { placement: number; player_name: string; leader_name: string; points: number };

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => { const s = String(r.result); resolve(s.includes(",") ? s.split(",")[1] : s); };
    r.onerror = reject;
    r.readAsDataURL(file);
  });
}

const STATUS_STYLE: Record<MatchStatus, string> = {
  green: "text-teal border-teal/50 bg-teal/10",
  yellow: "text-primary border-primary/50 bg-primary/10",
  orange: "text-destructive border-destructive/50 bg-destructive/10",
};

function StatusBadge({ status }: { status: MatchStatus }) {
  return (
    <span className={`inline-flex size-6 shrink-0 items-center justify-center rounded-full border ${STATUS_STYLE[status]}`} title={status}>
      {status === "green" ? <CheckCircle2 className="size-4" /> : <span className="font-bold text-sm">!</span>}
    </span>
  );
}

export function LobbyResultUpload({ row, seats, userId, onDone }: { row: LfgRow; seats: Seat[]; userId: string | null; onDone: (matchId?: string, alreadyUploaded?: boolean) => void }) {
  const [file, setFile] = useState<File | null>(null);
  const listReports = useServerFn(listOverdueReports);
  const { data: overdueReports = [] } = useQuery({ queryKey: ["overdue-reports", row.id], queryFn: () => listReports({ data: { lobbyId: row.id } }), enabled: !!row.is_league });
  const [manual, setManual] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [games, setGames] = useState<Record<string, number>>({});
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [sharedNotes, setSharedNotes] = useState<SharedNote[]>([]);
  const [sharedPicked, setSharedPicked] = useState<Record<number, string>>({});
  const [dup, setDup] = useState(false);
  const [dupCandidate, setDupCandidate] = useState<DuplicateMatch | null>(null);
  const [dupDialogOpen, setDupDialogOpen] = useState(false);
  const [postSaveDuplicate, setPostSaveDuplicate] = useState<DuplicateMatch | null>(null);
  const [postDuplicateDialogOpen, setPostDuplicateDialogOpen] = useState(false);
  const [postUploadedMatchId, setPostUploadedMatchId] = useState<string | null>(null);
  const [deletingDuplicate, setDeletingDuplicate] = useState(false);
  const {
    offer: offerUploaderIdentity,
    confirmForGame: confirmUploaderIdentity,
    reset: resetUploaderIdentity,
    dialog: uploaderIdentityDialog,
  } = useUploaderIdentity(userId);

  useEffect(() => {
    const keys = [...new Set(seats.flatMap((s) => [s.playerKey, s.name.toLowerCase()]).filter((k): k is string => !!k))];
    if (!keys.length) return;
    void supabase.from("player_ratings").select("player_key,games_played").eq("game_version", "overall").in("player_key", keys).then(({ data }) => {
      const m: Record<string, number> = {};
      for (const r of data ?? []) m[loose(r.player_key)] = Math.max(m[loose(r.player_key)] ?? 0, r.games_played);
      setGames(m);
    });
  }, [seats]);

  const analyze = useCallback(async (f: File) => {
    resetUploaderIdentity();
    setManual(false);
    setFile(f); setDup(false); setDupCandidate(null); setDupDialogOpen(false); setPostSaveDuplicate(null); setPostUploadedMatchId(null); setRows([]); setSharedNotes([]); setSharedPicked({});
    setPreview((p) => { if (p) URL.revokeObjectURL(p); return URL.createObjectURL(f); });
    setParsing(true);
    try {
      const res = await parseScreenshot({ data: { imageBase64: await fileToBase64(f), mimeType: f.type || "image/png" } });
      const seen = new Set<string>();
      const raw = res.results.slice(0, 4).map((r) => {
        const t = translateLeader(r.leader_name);
        // Leaders are unique per game: a second hit on the same leader must be picked by hand.
        const leader = t && !seen.has(t) ? t : "";
        if (leader) seen.add(leader);
        return { placement: r.placement, player_name: r.player_name, leader_name: leader || (r.leader_name ?? ""), points: r.points };
      });
      const seatedNames = seats.flatMap((seat) => [seat.name, seat.playerKey]).filter((name): name is string => !!name);
      // Names several players share are decided by who is seated, never by spelling.
      const sharedFix = resolveSharedNames(await normalizeNames(raw, seatedNames), seats, await loadSharedNames());
      const detected = sharedFix.rows;
      setSharedNotes(sharedFix.notes);
      setRows(detected);
      await offerUploaderIdentity(detected, (detectedName, canonicalName) => {
        setRows((current) => current.map((row) =>
          row.player_name.trim().toLowerCase() === detectedName.trim().toLowerCase()
            ? { ...row, player_name: canonicalName }
            : row,
        ));
      });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not read screenshot");
    } finally { setParsing(false); }
  }, [offerUploaderIdentity, resetUploaderIdentity, seats]);

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      for (const it of e.clipboardData?.items ?? []) {
        if (it.kind === "file" && it.type.startsWith("image/")) { const f = it.getAsFile(); if (f) { e.preventDefault(); void analyze(f); return; } }
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [analyze]);

  const report = useMemo(() => matchScreenshotToSeats(rows.map((r) => r.player_name), seats.map((s) => ({ name: s.name, playerKey: s.playerKey, discordHandle: s.discordHandle, identityVerified: s.identityVerified })), games), [rows, seats, games]);
  const modeLeaders = useMemo(() => leadersForMode(lobbyFormat(row)), [row]);
  const update = (i: number, patch: Partial<Row>) => setRows((rs) => rs.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));
  const reorder = (from: number, to: number) => setRows((rs) => reorderLobbyRows(rs, from, to));
  const reset = () => { resetUploaderIdentity(); setFile(null); setSharedNotes([]); setSharedPicked({}); setManual(false); setRows([]); setDup(false); setDupCandidate(null); setDupDialogOpen(false); setPostSaveDuplicate(null); setPostDuplicateDialogOpen(false); setPostUploadedMatchId(null); setPreview((p) => { if (p) URL.revokeObjectURL(p); return null; }); };
  const startManual = () => {
    resetUploaderIdentity();
    setFile(null);
    setSharedNotes([]); setSharedPicked({});
    setPreview((p) => { if (p) URL.revokeObjectURL(p); return null; });
    setDup(false);
    setDupCandidate(null);
    setDupDialogOpen(false);
    setPostSaveDuplicate(null);
    setPostUploadedMatchId(null);
    const prefilled = prefillRows(manualRowsFromSeats(seats, UNKNOWN_NAME), latestStatsByPlayer(overdueReports));
    setRows(prefilled);
    setManual(true);
    void offerUploaderIdentity(prefilled, (detectedName, canonicalName) => {
      setRows((current) => current.map((row) =>
        row.player_name.trim().toLowerCase() === detectedName.trim().toLowerCase()
          ? { ...row, player_name: canonicalName }
          : row,
      ));
    });
  };

  const submit = async () => {
    if (!userId) return toast.error("Sign in to submit");
    if (rows.length < 3) return toast.error("Need at least 3 players");
    if (rows.some((r) => !r.player_name.trim() || !(isCanonicalLeader(r.leader_name) || (manual && isUnknownLeader(r.leader_name))))) return toast.error("Fill in every name and pick a valid leader.");
    const dupLeaders = duplicateLeaders(rows.map((r) => r.leader_name));
    if (dupLeaders.length) return toast.error(`Each leader can only be picked once (${dupLeaders.join(", ")}).`);
    const f = lobbyFormat(row);
    setSaving(true);
    try {
      // The page may be stale: if someone already uploaded this lobby, don't submit a second copy.
      const { data: fresh } = await supabase.from("active_async_matches").select("linked_game_id").eq("id", row.id).maybeSingle();
      if (fresh?.linked_game_id) {
        const { data: lg } = await supabase.from("games").select("public_match_id").eq("id", fresh.linked_game_id).maybeSingle();
        reset();
        onDone(lg?.public_match_id ?? undefined, true);
        return;
      }
      // Snap spacing-only variants to the seated IGN, then apply known aliases, so a typo never creates a new profile.
      const seatNames = seats.map((s) => s.name).filter((n): n is string => !!n);
      const normalized = await normalizeNames(snapToSeatNames(rows.map((r) => ({ ...r, player_name: r.player_name.trim() })), seatNames), seatNames);
      const sharedFix = resolveSharedNames(normalized, seats, await loadSharedNames());
      if (sharedFix.notes.some((n) => n.kind === "unclear" && sharedPicked[n.rowIndex] !== normalized[n.rowIndex]?.player_name)) {
        toast.error("Several players use this name. Choose which player it was before submitting.");
        return;
      }
      const cleanRows = sharedFix.rows.map((r, i) => sharedPicked[i] === normalized[i]?.player_name ? normalized[i]! : r);
      const sharedFlags = [...sharedNotes, ...sharedFix.notes].filter((n) => n.kind !== "seat");
      const result = await submitMatch({
        userId, file, board: f.board, hasIx: f.hasIx, hasEpic: f.hasEpic, hasImmortality: f.hasImmortality, hasBaseLeaders: f.hasBaseLeaders,
        rows: cleanRows.map((r) => ({ placement: r.placement, player_name: r.player_name, leader_name: leaderForSave(r.leader_name), points: r.points })),
        tournament: null, pendingTournament: null, confirmDuplicate: dup, playMode: f.playMode,
      });
      if (result.status === "duplicate") {
        setDupCandidate(result.candidate);
        setDupDialogOpen(true);
        setDup(false);
        return;
      }
      await confirmUploaderIdentity(result.saveResult.game_id);
      await linkMatchToLobby(row.id, result.publicMatchId);
      // Automatically sync seat names, Discord ↔ IGN links and aliases for confident matches; changes are logged for admins.
      const pairs = report.rows.flatMap((m) => {
        const s = m.seatIndex != null ? seats[m.seatIndex] : null;
        return s && m.status !== "orange" ? [{ discord_user_id: s.discordId ?? null, seat_name: s.name, player_name: cleanRows[m.rowIndex]?.player_name ?? m.screenshotName }] : [];
      });
      let changes: { kind: string; from?: string; to: string }[] = [];
      if (pairs.length) changes = (await recordResultIdentities({ data: { lobbyId: row.id, pairs } }).catch((e) => { console.error("Identity mapping failed", e); return null; }))?.changes ?? [];
      if (dupLeaders.length) {
        const { data: dg } = await supabase.from("games").select("id").eq("public_match_id", result.publicMatchId).maybeSingle();
        if (dg?.id) await reportMatchForReview(dg.id, `Duplicate leaders on upload: ${dupLeaders.join(", ")}`).catch((e) => console.error(e));
      }
      if (report.status !== "green" || sharedFlags.length) {
        const { data: g } = await supabase.from("games").select("id").eq("public_match_id", result.publicMatchId).maybeSingle();
        const { error } = await supabase.from("lfg_result_reviews" as never).insert({
          lobby_id: row.id, game_id: g?.id ?? null, public_match_id: result.publicMatchId, status: report.status === "green" ? "yellow" : report.status, submitted_by: userId,
          players: { rows: report.rows, missing: report.missing, changes, shared: sharedFlags },
        } as never);
        if (error) console.error("Review flag failed", error);
        toast.success(changes.length ? "Result saved. Player names were updated automatically." : "Result saved. An admin will double-check the player names.");
      } else toast.success("Result saved and linked to this lobby.");
      if (result.postSaveDuplicate) {
        setPostSaveDuplicate(result.postSaveDuplicate);
        setPostUploadedMatchId(result.publicMatchId);
        setPostDuplicateDialogOpen(true);
        return;
      }
      reset();
      onDone(result.publicMatchId);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Save failed");
    } finally { setSaving(false); }
  };

  const deletePostUploadDuplicate = async () => {
    if (!postSaveDuplicate) return;
    setDeletingDuplicate(true);
    try {
      const { data: saved } = await supabase.from("games").select("id").eq("public_match_id", postUploadedMatchId ?? "").maybeSingle();
      if (!saved?.id) throw new Error("Could not find the newly saved match. Open Matches to delete it.");
      await deleteGame({ data: { game_id: saved.id } });
      const existingId = postSaveDuplicate.game.public_match_id ?? postSaveDuplicate.game.id;
      toast.success("Duplicate deleted and its ratings reverted.");
      reset();
      onDone(existingId, true);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not delete the duplicate.");
    } finally {
      setDeletingDuplicate(false);
    }
  };

  if (!file && !manual) {
    const f = lobbyFormat(row);
    const tags = [
      `Board: ${f.board}`,
      f.hasIx ? "Rise of Ix" : null,
      f.hasImmortality ? "Immortality" : null,
      f.hasEpic ? "Epic mode" : null,
      f.hasBaseLeaders ? "Base leaders" : null,
      f.playMode ? (f.playMode === "live" ? "Live" : "Async") : null,
    ].filter(Boolean) as string[];
    return (
      <div className="grid lg:grid-cols-2 gap-4">
        <div className="space-y-3">
          <label htmlFor="lobby-upload" onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => { e.preventDefault(); const fl = e.dataTransfer.files?.[0]; if (fl?.type.startsWith("image/")) void analyze(fl); }}
            className="flex flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-border/70 bg-background/40 p-8 text-center text-sm text-muted-foreground cursor-pointer hover:border-primary transition-colors">
            <Upload className="size-8 text-primary" />
            <span>Click, drag &amp; drop, or paste (Ctrl+V) the end-of-game screenshot (PNG / JPG).</span>
          </label>
          <input id="lobby-upload" type="file" accept="image/*" className="hidden" onChange={(e) => { const fl = e.target.files?.[0]; if (fl) void analyze(fl); }} />
          <Button type="button" variant="outline" className="w-full" onClick={startManual} disabled={seats.length < 3}>
            <ClipboardList className="size-4" /> Enter score manually
          </Button>
          {seats.length < 3 && <p className="text-xs text-muted-foreground">At least three seated players are needed for manual entry.</p>}
          <div className="flex items-start gap-3 rounded-md border border-border/50 bg-background/30 p-2">
            <Dialog>
              <DialogTrigger asChild>
                <button type="button" className="relative group shrink-0">
                  <img src={exampleMatch.url} alt="Example end-screen" className="h-20 w-auto rounded border border-border/60 group-hover:border-primary transition" />
                  <span className="absolute inset-0 flex items-center justify-center bg-background/40 opacity-0 group-hover:opacity-100 rounded"><Maximize2 className="size-4 text-primary" /></span>
                </button>
              </DialogTrigger>
              <DialogContent className="max-w-4xl p-2">
                <img src={exampleMatch.url} alt="Example end-screen" className="w-full h-auto rounded" />
              </DialogContent>
            </Dialog>
            <p className="text-xs text-muted-foreground">Example end-screen — your screenshot should look like this. Click to expand.</p>
          </div>
        </div>
        <Card className="p-4 space-y-3 bg-background/40">
          <div>
            <div className="text-xs uppercase tracking-wide text-muted-foreground">Game type</div>
            <div className="flex items-center gap-2 mt-1">
              <span className="rounded border border-primary/60 bg-primary/10 px-2 py-0.5 text-sm text-primary">{row.is_league ? "League" : "Lobby"} · Lobby #{row.id}</span>
              <span className="text-xs text-muted-foreground">Set automatically</span>
            </div>
          </div>
          <div>
            <div className="text-xs uppercase tracking-wide text-muted-foreground">Game settings (from this lobby)</div>
            <div className="flex flex-wrap gap-1.5 mt-1">
              {tags.map((t) => <span key={t} className="rounded border border-border/60 px-2 py-0.5 text-xs">{t}</span>)}
            </div>
          </div>
          <p className="text-xs text-muted-foreground">After the scan you'll see who was matched to which seat before you submit.</p>
        </Card>
      </div>
    );
  }

  const seatLabel = (i: number | null) => {
    if (i == null) return null;
    const s = seats[i];
    return s.discordHandle && loose(s.discordHandle) !== loose(s.name) ? `${s.name} · @${s.discordHandle}` : s.name;
  };

  return (
    <Card className="p-4 space-y-4 bg-background/40">
      {uploaderIdentityDialog}
      <DuplicateMatchDialog candidate={dupCandidate} open={dupDialogOpen} onOpenChange={setDupDialogOpen} mode="before" confirmDuplicate={dup} onConfirmDuplicate={setDup} />
      <DuplicateMatchDialog candidate={postSaveDuplicate} open={postDuplicateDialogOpen} onOpenChange={setPostDuplicateDialogOpen} mode="after" onDelete={() => void deletePostUploadDuplicate()} deleting={deletingDuplicate} />
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-medium">
          {parsing ? <Loader2 className="size-4 animate-spin" /> : manual ? <ClipboardList className="size-5 text-primary" /> : <StatusBadge status={report.status} />}
          {parsing ? "Reading screenshot…" : manual ? "Manual score entry · drag players or use the arrows to set ranks" : report.status === "green" ? "All players confirmed" : "Some players need a second look"}
        </div>
        <Button size="icon" variant="ghost" onClick={reset} aria-label={manual ? "Close manual score entry" : "Remove screenshot"} disabled={saving}><X className="size-4" /></Button>
      </div>
      {preview && <img src={preview} alt="Uploaded end-of-game screenshot" className="max-h-64 rounded-md border border-border object-contain" />}
      {!parsing && rows.length > 0 && (
        <div className="space-y-2">
          {[...rows].map((r, i) => {
            const m = report.rows[i];
            return (
              <div
                key={i}
                draggable={!saving}
                onDragStart={() => setDragIdx(i)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => { e.preventDefault(); if (dragIdx !== null) reorder(dragIdx, i); setDragIdx(null); }}
                onDragEnd={() => setDragIdx(null)}
                className={`grid gap-2 items-center sm:grid-cols-[7rem_1fr_1fr_5rem_1fr] rounded-md border border-border/60 p-2 ${dragIdx === i ? "opacity-60" : ""}`}
              >
                <div className="flex items-center justify-center gap-1">
                  <span className="font-display text-lg w-8">#{r.placement}</span>
                  <Button type="button" size="icon" variant="ghost" className="size-7" onClick={() => reorder(i, i - 1)} disabled={saving || i === 0} aria-label={`Move ${r.player_name || `player ${i + 1}`} up`}><ChevronUp className="size-4" /></Button>
                  <Button type="button" size="icon" variant="ghost" className="size-7" onClick={() => reorder(i, i + 1)} disabled={saving || i === rows.length - 1} aria-label={`Move ${r.player_name || `player ${i + 1}`} down`}><ChevronDown className="size-4" /></Button>
                </div>
                <Input value={r.player_name} onChange={(e) => update(i, { player_name: e.target.value })} aria-label={`Player ${i + 1} in-game name`} />
                <Select value={isCanonicalLeader(r.leader_name) ? r.leader_name : manual && isUnknownLeader(r.leader_name) ? UNKNOWN_LEADER : undefined} onValueChange={(v) => update(i, { leader_name: v })}>
                  <SelectTrigger aria-label={`Player ${i + 1} leader`} className={isCanonicalLeader(r.leader_name) || (manual && isUnknownLeader(r.leader_name)) ? "" : "border-destructive"}><SelectValue placeholder={r.leader_name || "Pick leader"} /></SelectTrigger>
                  <SelectContent>
                    {manual && <SelectGroup><SelectLabel>Not sure</SelectLabel><SelectItem value={UNKNOWN_LEADER}>{UNKNOWN_LEADER} (not counted in leader stats)</SelectItem></SelectGroup>}
                    {([["This mode", modeLeaders.preferred], ["Other leaders", modeLeaders.others]] as const).map(([label, list]) => list.length > 0 && (
                      <SelectGroup key={label}><SelectLabel>{label}</SelectLabel>
                        {list.map((l) => <SelectItem key={l} value={l} disabled={rows.some((o, j) => j !== i && o.leader_name === l)}>{l}</SelectItem>)}
                      </SelectGroup>
                    ))}
                  </SelectContent>
                </Select>
                <Input type="number" value={r.points === 0 ? "" : r.points} placeholder="0" onFocus={(e) => e.target.select()} onChange={(e) => update(i, { points: Number(e.target.value) || 0 })} aria-label={`Player ${i + 1} VP`} />
                <div className="flex items-center gap-2 min-w-0">
                  {m && <StatusBadge status={m.status} />}
                  <div className="min-w-0 text-sm">
                    <div className="truncate">{seatLabel(m?.seatIndex ?? null) ?? <span className="text-muted-foreground">No seat</span>}</div>
                    <div className="text-xs text-muted-foreground truncate">{m?.reason}</div>
                  </div>
                </div>
              </div>
            );
          })}
          <SharedNamePicker names={rows.map((r) => r.player_name)} picked={sharedPicked}
            onPick={(i, name) => { update(i, { player_name: name }); setSharedPicked((p) => ({ ...p, [i]: name })); }} />
          {sharedNotes.map((n) => (
            <p key={`${n.rowIndex}-${n.kind}`} className="flex items-start gap-2 text-sm text-muted-foreground"><AlertTriangle className="mt-0.5 size-4 shrink-0 text-primary" /> {sharedNoteText(n)}</p>
          ))}
          {report.missing.map((v) => (
            <p key={v.seatIndex} className="flex items-center gap-2 text-sm text-destructive"><AlertTriangle className="size-4" /> {v.seatName} ({v.games} games) is seated but not on the screenshot.</p>
          ))}
          {duplicateLeaders(rows.map((r) => r.leader_name)).length > 0 && (
            <p className="flex items-center gap-2 text-sm text-destructive"><AlertTriangle className="size-4" /> The same leader appears more than once. Check the leaders — if you submit anyway, the match is marked "Needs review".</p>
          )}
          {report.status !== "green" && (
            <p className="text-xs text-muted-foreground">You can still submit. Because not every player is confirmed, an admin will check it in the next few days.</p>
          )}
          {postSaveDuplicate ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" onClick={() => setPostDuplicateDialogOpen(true)}>Review duplicate warning</Button>
              <Button variant="ghost" onClick={() => { const id = postUploadedMatchId ?? undefined; reset(); onDone(id); }}>Keep my upload and continue</Button>
            </div>
          ) : (
            <div className="flex items-center gap-3">
              <Button onClick={() => void submit()} disabled={saving}>{saving && <Loader2 className="size-4 animate-spin" />}{dup ? "Confirm duplicate & submit" : "Submit result"}</Button>
              {dupCandidate && <Button variant="outline" onClick={() => setDupDialogOpen(true)}>Review duplicate</Button>}
              <Link to="/upload" className="text-xs text-muted-foreground hover:underline">Use the full upload page instead</Link>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}
