import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { rewardSourcesOptions } from "@/lib/reward-sources-query";
import type { RewardSource } from "@/lib/reward-sources";
import { useSearchState } from "@/lib/url-state";

function SourceRows({ sources, kind, full = false, seasonId = null }: { sources: RewardSource[]; kind: "sp" | "ap"; full?: boolean; seasonId?: number | null }) {
  return <dl className="space-y-3">{sources.map((s) => <div key={s.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1">
    <dt className="min-w-0 text-sm">{kind === "ap" && full ? <Link to="/achievements/$id" params={{ id: s.id }} search={seasonId === null ? {} : { season: seasonId }} className="text-sand hover:underline underline-offset-2">{s.label} ↗</Link> : s.label}{full && <span className="mt-0.5 block text-xs text-muted-foreground">
      {s.count > 0 ? `${s.count.toLocaleString()} ${kind === "ap" ? "unlocked tiers" : "awards"}` : "Balance adjustment"}
      {s.requirement && <span className="block text-foreground/80">{s.requirement}</span>}
      {s.detail && <span className="block">{s.detail}</span>}
    </span>}</dt>
    <dd className={`text-sm font-medium tabular-nums ${s.amount < 0 ? "text-coral" : "text-sand"}`}>{s.amount.toLocaleString()} {kind.toUpperCase()}</dd>
  </div>)}</dl>;
}

export function RewardTotal({ playerKey, name, total, kind, seasonId }: { playerKey: string; name: string; total: number; kind: "sp" | "ap"; seasonId: number | null }) {
  const [open, setOpen] = useState(false);
  const query = useQuery({ ...rewardSourcesOptions(playerKey, kind, seasonId), enabled: open });
  const top = query.data?.sources.filter((s) => s.amount > 0).slice(0, 3) ?? [];
  return <Popover open={open} onOpenChange={setOpen}>
    <PopoverAnchor asChild><button type="button" aria-label={`${name} ${kind.toUpperCase()} sources`} aria-expanded={open}
      onPointerEnter={(e) => { if (e.pointerType === "mouse") setOpen(true); }} onFocus={() => setOpen(true)}
      onClick={() => setOpen(true)} className="rounded-sm underline decoration-dotted decoration-sand/40 underline-offset-4 focus-visible:outline-2 focus-visible:outline-sand">{total.toLocaleString()}</button></PopoverAnchor>
    <PopoverContent data-testid="reward-source-preview" onOpenAutoFocus={(e) => e.preventDefault()} onCloseAutoFocus={(e) => e.preventDefault()}
      className="max-w-[calc(100vw-2rem)] w-80 border border-border bg-popover p-4 text-popover-foreground shadow-lg" side="top">
      <p className="mb-1 font-medium">Top {top.length || 3} {kind.toUpperCase()} sources</p>
      <p className="mb-3 text-xs text-muted-foreground">{name} · {seasonId === null ? "Lifetime" : `Season ${seasonId}`}</p>
      {query.isPending ? <p className="text-xs">Loading sources…</p> : query.isError ? <p className="text-xs">Sources unavailable. Close and try again.</p> : top.length ? <SourceRows sources={top} kind={kind} /> : <p className="text-xs">No positive sources for this period.</p>}
      {query.data && query.data.total !== total && <p className="mt-2 text-xs text-muted-foreground">Latest source total: {query.data.total.toLocaleString()} {kind.toUpperCase()}. The ranking may still be cached.</p>}
      <p className="mt-3 text-xs text-muted-foreground">Full breakdown on the player profile. {kind === "ap" && "AP is hypothetical, not paid SP."}</p>
    </PopoverContent>
  </Popover>;
}

function ProfileSources({ playerKey, kind, seasonId }: { playerKey: string; kind: "sp" | "ap"; seasonId: number | null }) {
  const query = useQuery(rewardSourcesOptions(playerKey, kind, seasonId));
  return <Card className="min-w-0 border-border/60 bg-card/70 p-4" aria-label={`${kind.toUpperCase()} source breakdown`}>
    <div className="mb-2 flex justify-between gap-3"><h3 className="font-display text-lg">{kind === "sp" ? "Strategy Points" : "Achievement Points"}</h3>
      {query.data && <span className="font-display text-lg text-sand tabular-nums">{query.data.total.toLocaleString()} {kind.toUpperCase()}</span>}</div>
    <p className="mb-4 text-xs text-muted-foreground">{kind === "sp" ? "Recorded awards and adjustments. Legacy values are already weighted; reversals reduce the total." : "Hypothetical rewards from unlocked achievement tiers. AP never pays out or changes SP."}</p>
    {query.isPending ? <p className="text-sm text-muted-foreground">Loading sources…</p> : query.isError ? <div><p className="text-sm text-muted-foreground">Sources could not be loaded.</p><Button variant="outline" size="sm" className="mt-2" onClick={() => void query.refetch()}>Retry sources</Button></div>
      : query.data.sources.length ? <SourceRows sources={query.data.sources} kind={kind} full seasonId={seasonId} /> : <p className="text-sm text-muted-foreground">No {kind.toUpperCase()} sources for this period.</p>}
    <Link to="/rewards/$" params={{ _splat: kind === "ap" ? `ap${seasonId === null ? "" : `/${seasonId}`}` : seasonId === null ? "lifetime" : `seasonal/${seasonId}` }}
      search={{ scope: seasonId === null ? "lifetime" : "seasonal", q: playerKey }} className="mt-4 inline-block text-xs text-sand hover:underline">View in Rewards ledger</Link>
  </Card>;
}

export function ProfileRewardSources({ playerKey, seasons, selectedSeason }: { playerKey: string; seasons: { id: number; name: string }[]; selectedSeason: number | null }) {
  const [rawScope, setScope] = useSearchState<string>("sourcePeriod", "lifetime");
  const scope = rawScope === "seasonal" ? "seasonal" : "lifetime";
  const [chosenSeason, setChosenSeason] = useSearchState<number>("sourceSeason", -999);
  const seasonId = scope === "lifetime" ? null : seasons.some((s) => s.id === chosenSeason) ? chosenSeason : selectedSeason;
  return <section id="point-sources" aria-label="SP and AP sources" className="mb-8 scroll-mt-24">
    <div className="mb-3 flex flex-wrap items-center gap-3"><h2 className="mr-auto font-display text-xl">SP &amp; AP sources</h2>
      <div className="flex rounded-md border border-border/60 bg-card/60 p-1" aria-label="Source period">
        <Button size="sm" variant={scope === "seasonal" ? "default" : "ghost"} disabled={selectedSeason === null} aria-pressed={scope === "seasonal"} onClick={() => setScope("seasonal")}>Seasonal</Button>
        <Button size="sm" variant={scope === "lifetime" ? "default" : "ghost"} aria-pressed={scope === "lifetime"} onClick={() => setScope("lifetime")}>Lifetime</Button>
      </div>
      {scope === "seasonal" && <select aria-label="Source season" value={seasonId ?? ""} onChange={(e) => setChosenSeason(Number(e.target.value))} className="h-9 max-w-full rounded-md border border-border/60 bg-card/60 px-2 text-sm">
        {seasons.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
      </select>}
    </div>
    <p className="mb-4 text-sm text-muted-foreground">Every contributing source, largest first. The two columns are separate totals — AP is not additional SP.</p>
    <div className="grid gap-4 md:grid-cols-2"><ProfileSources playerKey={playerKey} kind="sp" seasonId={seasonId} /><ProfileSources playerKey={playerKey} kind="ap" seasonId={seasonId} /></div>
  </section>;
}