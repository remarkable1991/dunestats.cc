import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { statsMatchList, type StatsMatchRow, type StatsLobbyTimes } from "@/lib/stats-match-list";

const PAGE_SIZE = 25;

export function StatsMatchList({ leader, rows, starts, personal = false }: {
  leader: string; rows: readonly StatsMatchRow[]; starts: StatsLobbyTimes; personal?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState(0);
  const matches = open ? statsMatchList(rows, starts) : [];
  const pages = Math.max(1, Math.ceil(matches.length / PAGE_SIZE));
  const currentPage = Math.min(page, pages - 1);
  return (
    <Dialog open={open} onOpenChange={(next) => { setOpen(next); setPage(0); }}>
      <DialogTrigger asChild>
        <button type="button" aria-label={`View ${personal ? "your " : ""}matches for ${leader}`} className="min-h-8 min-w-8 cursor-pointer rounded-sm text-primary underline decoration-dotted underline-offset-4 focus-visible:outline-2 focus-visible:outline-ring" title="View contributing matches">
          {rows.length}
        </button>
      </DialogTrigger>
      <DialogContent className="max-h-[85dvh] w-[calc(100%-2rem)] sm:max-w-3xl overflow-hidden">
        <DialogHeader className="pr-6">
          <DialogTitle>{personal ? "Your matches" : "Matches"} · {leader}</DialogTitle>
          <DialogDescription>
            {matches.length} {matches.length === 1 ? "pick" : "picks"} contributing to this count, using the current Stats filters. Open a match to inspect its result and screenshot. Dates are UTC.
          </DialogDescription>
        </DialogHeader>
        <div className="min-h-0 max-h-[55dvh] overflow-auto">
          <table className="w-full text-sm">
            <thead className="text-xs text-muted-foreground text-left">
              <tr><th className="p-2">Match / date</th><th className="p-2">Player</th><th className="p-2 text-right">Rank</th><th className="p-2 text-right">VP</th></tr>
            </thead>
            <tbody>
              {matches.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE).map((match, index) => (
                <tr key={`${match.id}-${index}`} className="border-t border-border/60">
                  <td className="p-2">
                    <Link to="/match/$matchId" params={{ matchId: match.id }} className="text-primary hover:underline break-words">{match.id}</Link>
                    <div className="mt-1 text-xs text-muted-foreground">{match.timeLabel}: {match.at === null ? "Unknown date" : new Date(match.at).toISOString().slice(0, 16).replace("T", " ")}</div>
                  </td>
                  <td className="p-2 break-words">{match.player ?? "Unknown player"}</td>
                  <td className="p-2 text-right tabular-nums">{match.placement}</td>
                  <td className="p-2 text-right tabular-nums">{match.points}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {pages > 1 && <div className="flex items-center justify-between gap-2">
          <Button variant="outline" size="sm" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>Previous</Button>
          <span className="text-xs text-muted-foreground">Page {currentPage + 1} of {pages}</span>
          <Button variant="outline" size="sm" disabled={currentPage + 1 >= pages} onClick={() => setPage(currentPage + 1)}>Next</Button>
        </div>}
      </DialogContent>
    </Dialog>
  );
}