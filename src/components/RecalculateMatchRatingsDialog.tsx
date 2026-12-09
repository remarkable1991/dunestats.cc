import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { recalculateMatchRatings, type RecalculateMatchRatingsResult } from "@/lib/match-rename.functions";

export function RecalculateMatchRatingsDialog({ gameId, onRecalculated }: { gameId: string; onRecalculated: () => void }) {
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState<RecalculateMatchRatingsResult | null>(null);
  const recalculate = useServerFn(recalculateMatchRatings);
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: () => recalculate({ data: { gameId } }),
    onSuccess: (data) => {
      setResult(data);
      toast.success(data.changes.length ? "Match ratings recalculated." : "Match ratings are already correct.");
      void queryClient.invalidateQueries();
      onRecalculated();
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Could not recalculate ratings"),
  });
  return (
    <Dialog open={open} onOpenChange={(value) => { if (!mutation.isPending) { setOpen(value); setResult(null); } }}>
      <DialogTrigger asChild><Button variant="outline"><RefreshCw className="size-4" /> Recalculate ratings</Button></DialogTrigger>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display">Recalculate match ratings</DialogTitle>
          <DialogDescription>
            Recompute every player’s format, overall and League Elo using their ratings before this match.
            Only the difference is applied to current totals. Later matches, SP and game counts stay unchanged.
          </DialogDescription>
        </DialogHeader>
        {result && (result.changes.length ? (
          <div className="max-h-80 overflow-auto">
            <table className="w-full text-sm">
              <thead><tr className="border-b border-border text-muted-foreground"><th className="py-2 text-left">Player / track</th><th className="px-2 text-right">Before</th><th className="text-right">After</th></tr></thead>
              <tbody>{result.changes.map((change) => (
                <tr key={`${change.track}:${change.player}`} className="border-b border-border">
                  <td className="py-2 break-words">{change.player}<span className="block text-xs text-muted-foreground">{change.track}</span></td>
                  <td className="px-2 text-right tabular-nums">{change.old.toFixed(2)}</td>
                  <td className="text-right tabular-nums">{change.new.toFixed(2)}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        ) : <p className="text-sm text-muted-foreground">All recorded rating changes are already correct.</p>)}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" disabled={mutation.isPending} onClick={() => setOpen(false)}>{result ? "Close" : "Cancel"}</Button>
          {!result && <Button disabled={mutation.isPending} onClick={() => mutation.mutate()}>
            {mutation.isPending ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />} Recalculate
          </Button>}
        </div>
      </DialogContent>
    </Dialog>
  );
}