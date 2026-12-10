import { CalendarDays, LayoutGrid, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { FormatImage } from "@/components/FormatImage";
import { formatUtcDay, type LeagueFormatInfo } from "@/lib/league-formats";

const STATUS_LABEL = { past: "Finished", active: "Active now", upcoming: "Upcoming" } as const;

export function formatStatusText(info: LeagueFormatInfo): string {
  if (info.status === "past" || info.days === null) return STATUS_LABEL.past;
  const days = info.days === 1 ? "1 day" : `${info.days} days`;
  return info.status === "active" ? `Active now · ${days} left` : `Starts in ${days}`;
}

/** Compact description of one League format: settings, dates and leader pool. */
export function LeagueFormatSummary({ info }: { info: LeagueFormatInfo }) {
  return (
    <div className="rounded-md border border-sand/40 bg-card/60 p-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-display text-base">{info.name}</span>
        <Badge variant={info.status === "active" ? "default" : "secondary"}>{formatStatusText(info)}</Badge>
      </div>
      <div className="mt-2 grid gap-1.5 text-xs text-muted-foreground sm:grid-cols-3">
        <div className="flex min-w-0 items-start gap-1.5">
          <LayoutGrid className="mt-0.5 size-3.5 shrink-0 text-sand" />
          <span className="min-w-0"><span className="text-foreground">{info.board}</span>{info.extras.length > 0 ? ` + ${info.extras.join(", ")}` : ""}</span>
        </div>
        <div className="flex min-w-0 items-start gap-1.5">
          <CalendarDays className="mt-0.5 size-3.5 shrink-0 text-sand" />
          <span className="min-w-0">{formatUtcDay(info.start)} → {formatUtcDay(info.end)}</span>
        </div>
        <div className="flex min-w-0 items-start gap-1.5">
          <Users className="mt-0.5 size-3.5 shrink-0 text-sand" />
          <span className="min-w-0">{info.leaderCount} leaders in the pool</span>
        </div>
      </div>
      {info.url && <div className="mt-2"><FormatImage url={info.url} label={`${info.name} format`} /></div>}
    </div>
  );
}
