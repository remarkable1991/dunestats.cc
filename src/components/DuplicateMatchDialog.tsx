import { Link } from "@tanstack/react-router";
import { formatDistanceToNowStrict } from "date-fns";
import { AlertTriangle, ArrowRight, Loader2, Trash2 } from "lucide-react";
import type { DuplicateMatch } from "@/lib/duplicate-match";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export function DuplicateMatchDialog({
  candidate,
  open,
  onOpenChange,
  mode,
  confirmDuplicate = false,
  onConfirmDuplicate,
  onDelete,
  deleting = false,
}: {
  candidate: DuplicateMatch | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: "before" | "after";
  confirmDuplicate?: boolean;
  onConfirmDuplicate?: (checked: boolean) => void;
  onDelete?: () => void;
  deleting?: boolean;
}) {
  if (!candidate) return null;
  const matchId = candidate.game.public_match_id ?? candidate.game.id;
  const uploadedAt = new Date(candidate.game.created_at);
  const age = formatDistanceToNowStrict(uploadedAt, { addSuffix: true });
  const veryRecent = Date.now() - uploadedAt.getTime() <= 15 * 60 * 1000;
  const sorted = [...candidate.game.game_results].sort((a, b) => a.placement - b.placement);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl border-2 border-destructive bg-background p-0 overflow-hidden">
        <div className="bg-destructive/15 p-6 pb-5">
          <DialogHeader>
            <DialogTitle className="flex items-start gap-3 pr-6 text-xl text-destructive">
              <AlertTriangle className="mt-0.5 size-7 shrink-0" />
              {mode === "after" ? "Another player may have uploaded this game just now!" : "This looks like a duplicate game"}
            </DialogTitle>
            <DialogDescription className="pl-10 text-left text-sm text-foreground">
              {mode === "after"
                ? "Your match was saved, but a matching result appeared at almost the same time. Check it now to avoid counting this game twice."
                : "Do not submit until you have checked the existing scorecard. It was probably reported by another player at your table."}
            </DialogDescription>
          </DialogHeader>
        </div>
        <div className="space-y-4 px-6 pb-6">
          <div className={`rounded-md border p-3 text-sm ${veryRecent ? "border-destructive/60 bg-destructive/10 text-destructive" : "border-amber-500/50 bg-amber-500/10 text-amber-300"}`}>
            <strong>#{matchId}</strong> · Uploaded {age}
            {candidate.uploaderName ? <> by <strong>{candidate.uploaderName}</strong></> : null}
            {veryRecent && <span className="mt-1 block font-semibold">Very recent upload — please check before continuing.</span>}
          </div>
          <div className="text-sm text-muted-foreground">
            <strong className="text-foreground">{candidate.matchCount}/{candidate.playerCount} players match</strong>
            {candidate.exactScorecard ? " · identical scorecard" : candidate.strength === "strong_candidate" ? " · same winner and shared scores" : " · same lineup"}
          </div>
          <div className="overflow-hidden rounded-md border border-border/60">
            {sorted.map((row) => (
              <div key={`${row.placement}-${row.player_name}`} className="grid grid-cols-[2rem_1fr_auto] items-center gap-2 border-b border-border/40 bg-card/50 px-3 py-2 text-sm last:border-0">
                <span className="font-display text-sand">{row.placement}</span>
                <span className="min-w-0"><span className="block truncate font-medium">{row.player_name}</span><span className="block truncate text-xs text-muted-foreground">{row.leader_name ?? "Unknown leader"}</span></span>
                <span className="font-display text-sand">{row.points} VP</span>
              </div>
            ))}
          </div>
          <Button asChild size="lg" className="h-12 w-full text-base">
            <Link to="/match/$matchId" params={{ matchId }} onClick={() => onOpenChange(false)}>
              {mode === "before" ? "Nevermind, go to that match" : "Go to existing match"}<ArrowRight className="size-5" />
            </Link>
          </Button>
          {mode === "before" && onConfirmDuplicate && (
            <div className="space-y-3 border-t border-border/60 pt-4">
              <label className="flex cursor-pointer items-start gap-2 text-sm">
                <Checkbox checked={confirmDuplicate} onCheckedChange={(checked) => onConfirmDuplicate(!!checked)} className="mt-0.5" />
                <span>I checked the scorecard and confirm this was a separate game.</span>
              </label>
              <Button variant="outline" className="w-full" disabled={!confirmDuplicate} onClick={() => onOpenChange(false)}>
                This was a separate game — submit anyway
              </Button>
            </div>
          )}
          {mode === "after" && onDelete && (
            <Button variant="destructive" className="w-full" disabled={deleting} onClick={onDelete}>
              {deleting ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />}
              Delete this duplicate and revert its ratings
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
