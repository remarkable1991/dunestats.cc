import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { CalendarClock, ChevronLeft, ChevronRight, Loader2, Lock } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { getAvailabilityByToken, saveAvailabilityByToken } from "@/lib/availability-link.functions";

const SLOTS = 48;
const DAYS = 28;

export const Route = createFileRoute("/availability/$token")({
  head: () => ({
    meta: [
      { title: "Update match availability · Strategy Arena" },
      { name: "description", content: "Update your availability for your tournament match." },
      { property: "og:title", content: "Update match availability · Strategy Arena" },
      { property: "og:description", content: "Update your availability for your tournament match." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AvailabilityPage,
});

function AvailabilityPage() {
  const { token } = Route.useParams();
  const load = useServerFn(getAvailabilityByToken);
  const save = useServerFn(saveAvailabilityByToken);
  const q = useQuery({ queryKey: ["availability-link", token], queryFn: () => load({ data: { token } }), retry: false });

  const [start, setStart] = useState<Date | null>(null);
  useEffect(() => { const d = new Date(); d.setHours(0, 0, 0, 0); setStart(d); }, []);
  const days = useMemo(() => (start ? Array.from({ length: DAYS }, (_, i) => { const d = new Date(start); d.setDate(d.getDate() + i); return d; }) : []), [start]);
  const isoOf = (id: number) => { const d = new Date(days[Math.floor(id / SLOTS)]!); d.setMinutes((id % SLOTS) * 30); return d.toISOString(); };

  const [selection, setSelection] = useState<Set<number>>(new Set());
  const [week, setWeek] = useState(0);
  useEffect(() => {
    if (!q.data || !start) return;
    const s = new Set<number>();
    for (const iso of q.data.availability) {
      const d = new Date(iso);
      const day = Math.floor((d.getTime() - start.getTime()) / 86_400_000);
      const slot = d.getHours() * 2 + Math.floor(d.getMinutes() / 30);
      if (day >= 0 && day < DAYS) s.add(day * SLOTS + slot);
    }
    setSelection(s);
  }, [q.data, start]);

  const drag = useRef<{ mode: "add" | "remove"; anchor: number; base: Set<number> } | null>(null);
  const cellAt = (x: number, y: number) => {
    const c = (document.elementFromPoint(x, y) as HTMLElement | null)?.closest("[data-blockid]") as HTMLElement | null;
    return c ? Number(c.dataset["blockid"]) : null;
  };
  const apply = (a: number, b: number) => {
    const g = drag.current!;
    const next = new Set(g.base);
    for (let d = Math.min(a / SLOTS | 0, b / SLOTS | 0); d <= Math.max(a / SLOTS | 0, b / SLOTS | 0); d++)
      for (let s = Math.min(a % SLOTS, b % SLOTS); s <= Math.max(a % SLOTS, b % SLOTS); s++) g.mode === "add" ? next.add(d * SLOTS + s) : next.delete(d * SLOTS + s);
    setSelection(next);
  };

  const m = useMutation({
    mutationFn: () => {
      const end = start!.getTime() + DAYS * 86_400_000;
      const outside = q.data!.availability.filter((iso) => { const t = new Date(iso).getTime(); return t < start!.getTime() || t >= end; });
      return save({ data: { token, availability: [...outside, ...[...selection].map(isoOf)] } });
    },
    onSuccess: () => { toast.success("Availability saved"); void q.refetch(); },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not save"),
  });

  const visible = days.slice(week * 7, week * 7 + 7);
  return (
    <div className="min-h-screen">
      <Navbar />
      <main className="container mx-auto max-w-4xl px-4 py-8 space-y-4">
        {q.isLoading || !start ? (
          <div className="flex justify-center py-10"><Loader2 className="size-6 animate-spin text-sand" /></div>
        ) : q.isError || !q.data ? (
          <Card className="p-6"><p>{q.error instanceof Error ? q.error.message : "This link is invalid."}</p></Card>
        ) : (
          <>
            <Card className="p-4 sm:p-6 space-y-2 border-border/60 bg-card/70">
              <h1 className="font-display text-2xl flex items-center gap-2"><CalendarClock className="size-6 text-sand" />Update match availability</h1>
              <p className="text-sm text-muted-foreground">{q.data.tournamentName}{q.data.hideNumber ? "" : ` · Tournament #${q.data.tournamentNum}`}</p>
              <div className="flex flex-wrap gap-2 text-sm">
                <span className="inline-flex items-center gap-1 rounded-md border border-border bg-background/50 px-2 py-1"><Lock className="size-3" />In-game name: <b>{q.data.playerName}</b></span>
                {q.data.discordUsername && <span className="inline-flex items-center gap-1 rounded-md border border-border bg-background/50 px-2 py-1"><Lock className="size-3" />Discord: <b>{q.data.discordUsername}</b></span>}
              </div>
              <p className="text-xs text-muted-foreground">Drag to select 30-minute blocks when you can play, shown in your local time. This link only changes availability for this player.</p>
            </Card>
            <Card className="p-3 sm:p-4 space-y-3 border-border/60 bg-card/70">
              <div className="flex items-center justify-between gap-2">
                <Button size="sm" variant="ghost" disabled={week === 0} onClick={() => setWeek((w) => w - 1)}><ChevronLeft className="size-4" />Prev</Button>
                <span className="text-xs font-medium text-sand">{visible[0]?.toLocaleDateString(undefined, { month: "short", day: "numeric" })} – {visible[visible.length - 1]?.toLocaleDateString(undefined, { month: "short", day: "numeric" })}</span>
                <Button size="sm" variant="ghost" disabled={week >= DAYS / 7 - 1} onClick={() => setWeek((w) => w + 1)}>Next<ChevronRight className="size-4" /></Button>
              </div>
              <div className="border border-border rounded-md overflow-x-auto">
                <div
                  className="grid select-none" style={{ gridTemplateColumns: `48px repeat(7, minmax(38px, 1fr))`, touchAction: "none" }}
                  onPointerDown={(e) => { const id = cellAt(e.clientX, e.clientY); if (id == null) return; e.preventDefault(); drag.current = { mode: selection.has(id) ? "remove" : "add", anchor: id, base: new Set(selection) }; apply(id, id); }}
                  onPointerMove={(e) => { if (!drag.current) return; const id = cellAt(e.clientX, e.clientY); if (id != null) apply(drag.current.anchor, id); }}
                  onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}
                >
                  <div className="border-b border-r border-border" />
                  {visible.map((d) => (
                    <div key={d.toISOString()} className="text-[10px] text-center border-b border-border py-1 leading-tight">
                      <div className="text-muted-foreground">{d.toLocaleDateString(undefined, { month: "short", day: "numeric" })}</div>
                      <div className="text-sand font-medium">{d.toLocaleDateString(undefined, { weekday: "short" })}</div>
                    </div>
                  ))}
                  {Array.from({ length: SLOTS }, (_, slot) => (
                    <Row key={slot} slot={slot} firstDay={week * 7} selection={selection} />
                  ))}
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => m.mutate()} disabled={m.isPending}>{m.isPending && <Loader2 className="size-4 animate-spin" />}Save availability</Button>
                <Button variant="ghost" onClick={() => setSelection(new Set())}>Clear</Button>
              </div>
            </Card>
          </>
        )}
      </main>
    </div>
  );
}

function Row({ slot, firstDay, selection }: { slot: number; firstDay: number; selection: Set<number> }) {
  const hour = slot % 2 === 0;
  return (
    <>
      <div className={`text-[10px] text-muted-foreground px-1 border-r border-border h-4 flex items-center ${hour ? "border-t" : ""}`}>{hour ? `${String(slot / 2).padStart(2, "0")}:00` : ""}</div>
      {Array.from({ length: 7 }, (_, i) => {
        const id = (firstDay + i) * SLOTS + slot;
        return <div key={id} data-blockid={id} className={`h-4 border-r border-border ${hour ? "border-t" : "border-t border-dashed border-border/40"} ${selection.has(id) ? "bg-sand" : "bg-background hover:bg-sand/10"}`} />;
      })}
    </>
  );
}
