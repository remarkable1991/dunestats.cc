import { Link } from "@tanstack/react-router";
import { Card } from "@/components/ui/card";
import { Trophy, Sparkles, Swords, CalendarDays, TrendingUp } from "lucide-react";
import { usePlayerTitlesFor } from "@/lib/player-title";
import { useChampions } from "@/lib/champions";
import { RewardsPlayerName } from "@/components/RewardsPlayerName";
import type { PersonalRecap as Recap, RecapGame } from "@/lib/personal-recap";

const signed = (n: number) => `${n > 0 ? "+" : ""}${n.toFixed(1)}`;
function MatchLink({ game, children }: { game: RecapGame; children: React.ReactNode }) {
  return <Link to="/match/$matchId" params={{ matchId: game.public_match_id ?? game.id }} className="text-sand underline underline-offset-4">{children}</Link>;
}
function Metric({ label, value }: { label: string; value: string | number }) {
  return <div className="rounded-lg border border-border/60 bg-background/40 p-3 min-w-0"><div className="font-display text-2xl text-sand tabular-nums">{value}</div><div className="text-xs text-muted-foreground mt-1">{label}</div></div>;
}
export function PersonalRecap({ recap: r }: { recap: Recap }) {
  const titles = usePlayerTitlesFor([r.playerKey,...r.rivals.map(o=>o.key)]);
  const champions = useChampions();
  return <div className="space-y-5" data-testid="personal-recap">
    <div className="text-center rounded-xl border border-sand/40 bg-linear-to-br from-sand/10 via-card to-teal/10 p-6">
      <Sparkles className="size-7 text-sand mx-auto mb-2" />
      <p className="text-xs uppercase tracking-[0.25em] text-muted-foreground mb-2">Your year on Arrakis</p>
      <div className="font-display text-2xl break-words"><RewardsPlayerName playerKey={r.playerKey} name={r.name} lifetimeSp={titles.get(r.playerKey)} champions={champions} /></div>
      <p className="text-sm text-muted-foreground mt-2">2026 · Every rivalry, comeback and victory.</p>
    </div>
    <section aria-label="Games played" className="space-y-3">
      <h2 className="font-display text-lg flex items-center gap-2"><Swords className="size-5 text-sand" /> Your games</h2>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2"><Metric label="Total games" value={r.games} /><Metric label="League games" value={r.leagueGames} /><Metric label="Non-League games" value={r.nonLeagueGames} /><Metric label={`${r.wins} wins`} value={r.games ? `${Math.round(r.wins/r.games*100)}% win rate` : "—"} /></div>
      {r.busiestMonth && <p className="text-sm text-muted-foreground">Busiest month: <span className="text-foreground">{new Date(`${r.busiestMonth[0]}-01T00:00:00Z`).toLocaleString("en",{month:"long",timeZone:"UTC"})}</span> · {r.busiestMonth[1]} games</p>}
      {!r.games && <p className="text-sm text-muted-foreground">No recorded non-imported games in 2026.</p>}
    </section>
    <section aria-label="Elo highlights" className="space-y-3">
      <h2 className="font-display text-lg flex items-center gap-2"><TrendingUp className="size-5 text-sand" /> The climb</h2>
      <div className="grid sm:grid-cols-2 gap-3">{([ ["Overall",r.overall], ["League",r.league] ] as const).map(([name,track]) => <Card key={name} className="p-4 space-y-3">
        <h3 className="font-medium">{name} Elo</h3>
        <div className="grid grid-cols-2 gap-2"><Metric label="Net Elo change" value={signed(track.net)} /><Metric label="Recorded peak" value={track.peak == null ? "—" : track.peak.toFixed(1)} /></div>
        <p className="text-xs text-muted-foreground"><span className="text-teal">{signed(track.gains)} gained</span> · <span className="text-destructive">{signed(track.losses)} lost</span></p>
        <div className="space-y-2 text-sm">{track.gain ? <p>Biggest gain: <MatchLink game={track.gain.game}>{signed(track.gain.delta)} Elo</MatchLink></p> : <p className="text-muted-foreground">No recorded gains.</p>}
          {track.loss ? <p>Biggest drop: <MatchLink game={track.loss.game}>{signed(track.loss.delta)} Elo</MatchLink></p> : <p className="text-muted-foreground">No recorded losses.</p>}</div>
      </Card>)}</div>
      {r.league.bestRank != null && <p className="text-sm">Best recorded League rank: <span className="text-sand">#{r.league.bestRank}</span></p>}
      {r.league.ratedGames < r.leagueGames && <p className="text-xs text-muted-foreground">League Elo is available for {r.league.ratedGames} of {r.leagueGames} games; missing ratings are not guessed.</p>}
      <p className="text-xs text-muted-foreground">Peaks are reconstructed from recorded Elo changes, starting at 1000. Historic imports contribute only to the starting Overall rating, never to 2026 games or gains/losses. League uses recorded rating-application order and resets by season; later corrections can affect the replay.</p>
    </section>
    <section aria-label="Memorable games" className="space-y-3">
      <h2 className="font-display text-lg">The memorable scorecards</h2>
      <div className="grid sm:grid-cols-2 gap-3"><Card className="p-4"><h3 className="font-medium mb-2">Biggest win</h3>{r.biggestWin ? <><p className="text-sand font-display text-2xl">+{r.biggestWin.margin} VP margin</p><p className="text-sm text-muted-foreground mt-1">{r.biggestWin.points} VP · ahead of the next-highest score</p><p className="text-sm mt-3"><MatchLink game={r.biggestWin.game}>View winning match</MatchLink></p></> : <p className="text-sm text-muted-foreground">No recorded wins.</p>}</Card>
        <Card className="p-4"><h3 className="font-medium mb-2">Biggest loss</h3>{r.biggestLoss ? <><p className="text-destructive font-display text-2xl">{r.biggestLoss.margin} VP behind</p><p className="text-sm text-muted-foreground mt-1">{r.biggestLoss.points} VP · behind the highest score</p><p className="text-sm mt-3"><MatchLink game={r.biggestLoss.game}>View match</MatchLink></p></> : <p className="text-sm text-muted-foreground">No recorded losses.</p>}</Card></div>
    </section>
    <section aria-label="Tournament year" className="space-y-3">
      <h2 className="font-display text-lg flex items-center gap-2"><Trophy className="size-5 text-sand" /> Tournament adventures</h2>
      <p className="text-sm"><span className="text-sand font-semibold">{r.tournaments.length}</span> tournaments played · based on scored tables, not sign-ups.</p>
      {r.bestFinal ? <p className="text-sm">Best grand-final finish: <span className="text-sand">#{r.bestFinal.placement}</span> in Tournament #{r.bestFinal.tournament_num}</p> : <p className="text-sm text-muted-foreground">No recorded grand-final finish in a 2026 edition.</p>}
      <div className="space-y-2">{r.tournaments.map(t=><p key={t.tournament_num} className="text-sm"><Link to="/tournament" className="text-sand hover:underline">#{t.tournament_num} · {t.name}</Link></p>)}</div>
    </section>
    <section aria-label="Most common opponents" className="space-y-3">
      <h2 className="font-display text-lg">Familiar faces</h2>
      <p className="text-sm text-muted-foreground">{r.uniqueOpponents} unique opponents. Head-to-head compares final placement, not just wins.</p>
      <div className="space-y-2">{r.rivals.map(o=><Card key={o.key} className="p-3 space-y-1"><div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2"><RewardsPlayerName playerKey={o.key} name={o.name} lifetimeSp={titles.get(o.key)} champions={champions} /><span className="text-sm text-sand shrink-0">{o.games} games</span></div><p className="text-xs text-muted-foreground">{o.ahead} ahead · {o.behind} behind · {o.tied} tied</p></Card>)}</div>
    </section>
    <section aria-label="Daily activity" className="space-y-3">
      <h2 className="font-display text-lg flex items-center gap-2"><CalendarDays className="size-5 text-sand" /> Showing up</h2>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2"><Metric label="Active days" value={r.activeDays} /><Metric label="Longest daily streak" value={`${r.longestStreak} days`} /><Metric label="League active days" value={r.leagueActiveDays} /><Metric label="Longest League streak" value={`${r.leagueStreak} days`} /></div>
      <p className="text-xs text-muted-foreground">Distinct recorded game days in UTC; multiple games in a day count once. Check-ins do not count.</p>
    </section>
    {r.leaders.length > 0 && <section aria-label="Favorite leaders" className="space-y-3"><h2 className="font-display text-lg">Your go-to leaders</h2>{r.leaders.map(l=><div key={l.name} className="flex justify-between gap-3 text-sm"><span>{l.name}</span><span className="text-muted-foreground text-right">{l.games} games · {l.wins} wins</span></div>)}</section>}
    <p className="text-xs text-muted-foreground border-t border-border/60 pt-4">Only games recorded from January 1 through December 31, 2026 are included. The historic CSV mass import is excluded. Tournament editions use their actual start date, not their import date.</p>
  </div>;
}
