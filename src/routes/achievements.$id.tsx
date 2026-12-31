import { createFileRoute, Link, notFound, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { z } from "zod";
import { Navbar } from "@/components/Navbar";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { RankEmblem } from "@/components/RankEmblem";
import { RewardsPlayerName } from "@/components/RewardsPlayerName";
import { useChampions } from "@/lib/champions";
import { achievementDetailOptions } from "@/lib/achievement-detail-query";
import { achievementScopeId, tierHolders, holderTier, unlockDate } from "@/lib/achievement-detail";

export const Route = createFileRoute("/achievements/$id")({
  validateSearch: z.object({ season: z.number().int().optional(), tier: z.string().optional(), q: z.string().optional(), page: z.number().int().optional() }),
  loaderDeps: ({ search }) => ({ season: search.season ?? null }),
  loader: async ({ context, params, deps }) => {
    const data = await context.queryClient.ensureQueryData(achievementDetailOptions(params.id, deps.season));
    if (!data) throw notFound();
    return data;
  },
  head: ({ loaderData }) => {
    const title = `${loaderData?.detail.achievement.title ?? "Achievement"} · Dune Stats`;
    const description = "Achievement requirements, tier rewards, player counts and the first recorded unlocks in Dune: Imperium Digital.";
    return { meta: [{ title }, { name: "description", content: description }, { property: "og:title", content: title }, { property: "og:description", content: description }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, ...(!loaderData ? [{ name: "robots", content: "noindex" }] : [])] };
  },
  errorComponent: ({ error, reset }: ErrorComponentProps) => { const router = useRouter(); return <><Navbar /><main className="container mx-auto px-4 py-10"><p>{error instanceof Error ? error.message : "Achievement unavailable."}</p><Button className="mt-3" onClick={() => void router.invalidate().then(reset)}>Try again</Button></main></>; },
  notFoundComponent: () => <><Navbar /><main className="container mx-auto px-4 py-10"><h1 className="font-display text-2xl">Achievement not found</h1><Link to="/rewards/$" params={{ _splat: "ap" }} className="text-sand">Go to AP rankings</Link></main></>,
  component: AchievementPage,
});

function AchievementPage() {
  const { id } = Route.useParams(); const search = Route.useSearch();
  const { data } = useSuspenseQuery(achievementDetailOptions(id, search.season ?? null));
  const navigate = Route.useNavigate(); const champions = useChampions();
  if (!data) return null;
  const { detail, seasons } = data; const a = detail.achievement;
  const index = Math.max(0, a.tiers.findIndex((t) => t.tier === search.tier)); const selected = a.tiers[index];
  if (!selected) return null;
  const all = tierHolders(detail, index + 1); const filtered = tierHolders(detail, index + 1, search.q);
  const pages = Math.max(1, Math.ceil(filtered.length / 50)); const page = Math.min(pages, Math.max(1, search.page ?? 1));
  const first = all.filter((p) => !holderTier(p, index + 1)?.legacy).slice(0, 3);
  const totalPlayers = Math.max(detail.players, detail.holders.length + detail.closest.length);
  const base = id.replace(/_season$/, "");
  const paired = !["streak_top2", "streak_wins", "tourney_enter", "tourney_stage", "tourney_champ", "vp_score_15"].includes(base);
  return <div className="min-h-screen bg-background"><Navbar /><main className="container mx-auto max-w-5xl px-4 py-8 space-y-6">
    <Link to="/rewards/$" params={{ _splat: "ap" }} search={{ scope: a.is_seasonal ? "seasonal" : "lifetime" }} className="text-sm text-sand hover:underline">← Achievement Points rankings</Link>
    <header><p className="text-xs uppercase tracking-widest text-muted-foreground">{a.category} · {a.is_seasonal ? seasons.find((s) => s.id === detail.season_id)?.name ?? "Seasonal" : "Lifetime"}</p><h1 className="mt-2 font-display text-3xl sm:text-4xl">{a.title}</h1>
      <p className="mt-3 text-sm text-muted-foreground">Explore what each tier requires, how many players earned it and who reached it first. Percentages include players with recorded matches or relevant achievement activity in this period. AP is hypothetical — earning achievements never adds SP.</p>
    </header>
    <div className="flex flex-wrap gap-3 items-center">
      {paired && <div className="flex gap-1 rounded-md border border-border p-1" aria-label="Achievement period">{[false,true].map((seasonal) => <Link key={String(seasonal)} to="/achievements/$id" params={{ id: achievementScopeId(id,seasonal) }} search={{ ...(search.season == null ? {} : { season: search.season }) }} className={`rounded px-3 py-2 text-sm ${a.is_seasonal===seasonal ? "bg-sand text-background" : "text-muted-foreground hover:text-foreground"}`}>{seasonal ? "Seasonal" : "Lifetime"}</Link>)}</div>}
      {a.is_seasonal && <select aria-label="Achievement season" value={detail.season_id ?? ""} onChange={(e) => void navigate({ to: ".", search: (prev) => ({ ...prev, season: Number(e.target.value), page: 1 }) })} className="max-w-full rounded-md border border-border bg-card px-3 py-2 text-sm">{seasons.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>}
    </div>
    <section aria-label="Achievement tiers" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{a.tiers.map((t, i) => {
      const count = tierHolders(detail,i+1).length;
      return <Link key={t.tier} to="." from={Route.fullPath} search={(prev) => ({ ...prev, tier: t.tier, page: 1 })} className={`rounded-lg border p-4 ${i===index ? "border-sand bg-sand/10" : "border-border bg-card/60"}`}>
        <div className="flex items-center gap-2"><RankEmblem tier={t.tier} size={30} /><h2 className="font-display text-lg">{t.tier}</h2></div>
        <p className="mt-3 text-sm">{t.description || t.req}</p><p className="mt-2 text-xs text-muted-foreground">{t.sp_reward != null ? `${t.sp_reward.toLocaleString()} AP for this tier` : "Recognition only · no AP reward"}</p>
        <p className="mt-3 text-sand font-medium">{count.toLocaleString()} players <span className="text-xs text-muted-foreground">({totalPlayers ? (100*count/totalPlayers).toFixed(1) : "0"}%)</span></p>
      </Link>;
    })}</section>
    <Card className="p-4 sm:p-5 border-border/60"><h2 className="font-display text-xl">First recorded {selected.tier} unlocks</h2>
      <p className="mt-2 text-xs text-muted-foreground">Dates are reconstructed from the current history. Matches use their recorded result time; League goals use game start time. Corrections can change dates. Historic imports count as earned but are excluded from “first” because their original dates are unknown. Equal timestamps are tied.</p>
      <div className="mt-4 space-y-3">{first.map((p) => <div key={p.key} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 text-sm"><RewardsPlayerName playerKey={p.key} name={p.name} lifetimeSp={p.sp ?? undefined} champions={champions} /><span className="text-xs text-muted-foreground">{unlockDate(holderTier(p,index+1))}</span></div>)}{!first.length && <p className="text-sm text-muted-foreground">No reliably dated unlocks for this tier yet.</p>}</div>
    </Card>
    <section aria-label="Achievement holders"><div className="flex flex-wrap gap-3 justify-between items-center"><h2 className="font-display text-xl">{selected.tier} holders · {all.length}</h2><input aria-label="Find an achievement holder" placeholder="Search players…" value={search.q ?? ""} onChange={(e) => void navigate({ to: ".", search: (prev) => ({ ...prev, q: e.target.value || undefined, page: 1 }) })} className="w-full sm:w-64 rounded-md border border-border bg-card px-3 py-2 text-sm" /></div>
      <div className="mt-3 divide-y divide-border rounded-lg border border-border bg-card/60">{filtered.slice((page-1)*50,page*50).map((p) => <div key={p.key} className="grid grid-cols-[minmax(0,1fr)] sm:grid-cols-[minmax(0,1fr)_auto] gap-1 sm:gap-3 px-4 py-3"><RewardsPlayerName playerKey={p.key} name={p.name} lifetimeSp={p.sp ?? undefined} champions={champions} /><span className="text-xs text-muted-foreground">{unlockDate(holderTier(p,index+1))}</span></div>)}{!filtered.length && <p className="p-4 text-sm text-muted-foreground">No players for this tier and search.</p>}</div>
      {pages>1 && <div className="mt-3 flex items-center justify-end gap-3"><Button variant="outline" size="sm" disabled={page===1} onClick={() => void navigate({ to: ".", search: (prev) => ({ ...prev,page:page-1 }) })}>Previous</Button><span className="text-xs">{page} / {pages}</span><Button variant="outline" size="sm" disabled={page===pages} onClick={() => void navigate({ to: ".", search: (prev) => ({ ...prev,page:page+1 }) })}>Next</Button></div>}
    </section>
    {detail.closest.length>0 && <Card className="p-4 sm:p-5 border-border/60"><h2 className="font-display text-xl">Closest to their first tier</h2><div className="mt-3 space-y-3">{detail.closest.map((p) => <div key={p.key} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 text-sm"><RewardsPlayerName playerKey={p.key} name={p.name} lifetimeSp={p.sp ?? undefined} champions={champions} /><span className="text-muted-foreground">{holderTier(p,1)?.v ?? 0} / {a.tiers[0]?.target}</span></div>)}</div></Card>}
  </main></div>;
}
