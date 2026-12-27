import { useSuspenseQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { Star, Trophy } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useSearchState } from "@/lib/url-state";
import { rewardsRankingOptions } from "@/lib/rewards-rankings-query";
import { rankRewardRows, starTotals } from "@/lib/rewards-rankings";
import type { SpRow } from "@/lib/rewards-data";
import { useChampions } from "@/lib/champions";
import { RewardsPlayerName } from "@/components/RewardsPlayerName";
import { RewardTotal } from "@/components/RewardSources";

export function RewardsRanking({ tab, seasonId, q, unclaimedOnly, players, onSeasonChange }: {
  tab: "stars" | "ap"; seasonId: number | null; q: string; unclaimedOnly: boolean;
  players: SpRow[]; onSeasonChange: (id: number) => void;
}) {
  const [rawScope, setScope] = useSearchState<string>("scope", "seasonal");
  const scope = rawScope === "lifetime" ? "lifetime" : "seasonal";
  const [rawPage, setPage] = useSearchState<number>("page", 1);
  const champions = useChampions();
  const { data } = useSuspenseQuery(rewardsRankingOptions(tab, scope, seasonId));
  const names = useMemo(() => new Map(players.map((p) => [p.player_key, p])), [players]);
  const ranked = useMemo(() => {
    const values = tab === "stars"
      ? [...starTotals(data.inputs, data.formats)].map(([player_key, score]) => ({ player_key, ...score }))
      : data.ap.map((r) => ({ player_key: r.player_key, value: Number(r.ap), tier: null }));
    return rankRewardRows(values.map((r) => ({ ...r, display_name: names.get(r.player_key)?.display_name ?? r.player_key })));
  }, [data, names, tab]);
  const filtered = ranked.filter((r) => (!unclaimedOnly || !names.get(r.player_key)?.is_claimed)
    && r.display_name.toLowerCase().includes(q.trim().toLowerCase()));
  const pages = Math.max(1, Math.ceil(filtered.length / 50));
  const page = Math.max(1, Math.min(pages, Math.floor(rawPage)));
  const selectedSeason = data.seasons.find((s) => s.id === data.seasonId);
  const label = tab === "stars" ? "Stars" : "AP";

  return <section aria-label={`${label} ranking`} className="space-y-4">
    <div className="flex flex-wrap items-center gap-3">
      <div className="flex rounded-md border border-border/60 bg-card/60 p-1" aria-label="Ranking period">
        <Button size="sm" variant={scope === "seasonal" ? "default" : "ghost"} aria-pressed={scope === "seasonal"}
          onClick={() => setScope("seasonal")}>Seasonal</Button>
        <Button size="sm" variant={scope === "lifetime" ? "default" : "ghost"} aria-pressed={scope === "lifetime"}
          onClick={() => setScope("lifetime")}>Lifetime</Button>
      </div>
      {scope === "seasonal" && <select aria-label="Ranking season" value={data.seasonId ?? ""}
        onChange={(e) => onSeasonChange(Number(e.target.value))}
        className="h-9 max-w-full rounded-md border border-border/60 bg-card/60 px-2 text-sm">
        {data.seasons.filter((s) => Date.parse(s.starts_at) <= Date.now() && (tab === "ap" || s.id > 0)).map((s) =>
          <option key={s.id} value={s.id}>{s.name}</option>)}
      </select>}
      <span className="text-xs text-muted-foreground sm:ml-auto">{ranked.length.toLocaleString()} ranked players</span>
    </div>
    <div className="rounded-lg border border-border/60 bg-secondary/20 p-4">
      <h2 className="mb-1 flex items-center gap-2 font-display text-lg">
        {tab === "stars" ? <Star className="size-5 text-sand" /> : <Trophy className="size-5 text-sand" />}
        {scope === "lifetime" ? "Lifetime" : selectedSeason?.name ?? "Seasonal"} {tab === "stars" ? "League Stars" : "Achievement Points"}
      </h2>
      <p className="text-sm text-muted-foreground">{tab === "stars"
        ? scope === "lifetime" ? "The sum of your League Stars from every season. Season rank badges stay on the seasonal view."
          : "The same League Stars and Bronze–Diamond ranks shown on player profiles. Stars keep counting beyond Diamond."
        : "AP adds the displayed reward amount for each unlocked achievement tier. These are hypothetical points — no SP is paid or added to your balance."}</p>
      {tab === "stars" && <p className="mt-2 text-xs text-muted-foreground">Earn stars through League games and wins across formats, leader mastery, daily play and opponents. Stars are separate from SP and Elo; check-ins do not count.</p>}
      {tab === "ap" && <p className="mt-2 text-xs text-muted-foreground">Only achievements with an existing reward amount contribute. Unfinished tiers and achievements without an amount give 0 AP.</p>}
    </div>
    <Card className="overflow-hidden border-border/60 bg-card/70 shadow-arena">
      <table className="w-full table-fixed text-sm" aria-label={`${label} standings`}>
        <thead className="bg-secondary/40 text-xs uppercase tracking-wider text-muted-foreground">
          <tr><th className="w-12 px-2 py-3 text-left">#</th><th className="px-2 py-3 text-left">Player</th>
            <th className="w-20 px-2 py-3 text-right">{label}</th></tr>
        </thead>
        <tbody>
          {filtered.length === 0 && <tr><td colSpan={3} className="py-10 text-center text-muted-foreground">No players match this filter.</td></tr>}
          {filtered.slice((page - 1) * 50, page * 50).map((r) => <tr key={r.player_key} className="border-t border-border/40 hover:bg-secondary/30">
            <td className="px-2 py-3 tabular-nums text-muted-foreground">{r.rank}</td>
            <td className="min-w-0 px-2 py-3">
              <RewardsPlayerName playerKey={r.player_key} name={r.display_name}
                lifetimeSp={names.get(r.player_key)?.lifetime_sp} champions={champions} />
              {tab === "stars" && scope === "seasonal" && <div className="mt-1 flex flex-wrap items-center gap-1.5">
                <Badge variant="outline" className="border-sand/40 text-sand text-[10px]">{r.tier ?? "Unranked"}</Badge>
                {r.value > 120 && <span className="text-[10px] text-muted-foreground">+{r.value - 120} beyond Diamond</span>}
              </div>}
            </td>
            <td className="px-2 py-3 text-right font-semibold tabular-nums text-sand">{tab === "ap"
              ? <RewardTotal playerKey={r.player_key} name={r.display_name} total={r.value} kind="ap" seasonId={data.seasonId} />
              : r.value.toLocaleString()}</td>
          </tr>)}
        </tbody>
      </table>
    </Card>
    <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
      <span>Page {page} of {pages} · {filtered.length.toLocaleString()} players</span>
      <div className="flex gap-1"><Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
        <Button size="sm" variant="outline" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</Button></div>
    </div>
    <p className="text-xs text-muted-foreground">Tied totals share a rank. Searching or showing unclaimed players keeps the full ranking numbers. Totals are cached for five minutes.</p>
  </section>;
}