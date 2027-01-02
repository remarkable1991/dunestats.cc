import { Link } from "@tanstack/react-router";
import { Card } from "@/components/ui/card";
import { Trophy, Sparkles, Swords, CalendarDays, TrendingUp } from "lucide-react";
import { usePlayerTitlesFor } from "@/lib/player-title";
import { useChampions } from "@/lib/champions";
import { RewardsPlayerName } from "@/components/RewardsPlayerName";
import type { PersonalRecap as Recap, RecapGame } from "@/lib/personal-recap";

import { RecapShare } from '@/components/RecapShare';
import { useLeaderPortraits } from '@/lib/leader-portraits';
import { leaderSlug } from '@/lib/leader-slug';
import up from '@/assets/uprising.png.asset.json';
import ix from '@/assets/ix.png.asset.json';
import base from '@/assets/base-leaders.png.asset.json';
import immo from '@/assets/immo.png.asset.json';
import epic from '@/assets/epic.png.asset.json';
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
  const portraits = useLeaderPortraits([...new Set([...r.leaders, ...(r.bestLeader?[r.bestLeader]:[])].map(l=>leaderSlug(l.name)))]);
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
      <div className="grid sm:grid-cols-2 gap-3"><Card className="p-4"><h3 className="font-medium mb-2">Biggest win</h3>{r.biggestWin ? <><p className="text-sand font-display text-2xl">+{r.biggestWin.margin} VP margin</p><p className="text-sm text-muted-foreground mt-1">{r.biggestWin.points} VP vs. {r.biggestWin.opponentPoints} VP in 2nd</p><p className="text-sm mt-3"><MatchLink game={r.biggestWin.game}>View winning match</MatchLink></p></> : <p className="text-sm text-muted-foreground">No recorded wins.</p>}</Card>
        <Card className="p-4"><h3 className="font-medium mb-2">Biggest loss</h3>{r.biggestLoss ? <><p className="text-destructive font-display text-2xl">{r.biggestLoss.margin} VP behind</p><p className="text-sm text-muted-foreground mt-1">{r.biggestLoss.points} VP vs. {r.biggestLoss.opponentPoints} VP in 1st</p><p className="text-sm mt-3"><MatchLink game={r.biggestLoss.game}>View match</MatchLink></p></> : <p className="text-sm text-muted-foreground">No recorded losses.</p>}</Card></div>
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
      <div className="space-y-2">{r.rivals.map(o=><Card key={o.key} className="p-3 space-y-1"><div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2"><RewardsPlayerName playerKey={o.key} name={o.name} lifetimeSp={titles.get(o.key)} champions={champions} /><span className="text-sm text-sand shrink-0">{o.games} games</span></div><p className="text-xs text-muted-foreground">{o.ahead} ahead · {o.behind} behind · {o.tied} tied</p>{o.compared>0 ? <p className="text-xs"><span className={o.actual>=o.expected?'text-teal':'text-destructive'}>{o.actual>=o.expected?'Overachieved':'Underachieved'} by {Math.abs(o.actual-o.expected).toFixed(1)} head-to-head points</span> · {o.actual.toFixed(1)} actual vs. {o.expected.toFixed(1)} expected ({o.compared} games)</p>:<p className="text-xs text-muted-foreground">Historical Elo comparison unavailable.</p>}</Card>)}</div>
    </section>
    <p className="text-xs text-muted-foreground">Rival expectations use reconstructed pre-game Overall Elo from recorded changes, including the historic rating baseline, not today's rating. Expected head-to-head score = 1 / (1 + 10^((opponent Elo − your Elo)/400)); finishing ahead earns 1, a tie ½. Corrections and missing historical deltas can affect this estimate.</p>
    <section aria-label="Daily activity" className="space-y-3">
      <h2 className="font-display text-lg flex items-center gap-2"><CalendarDays className="size-5 text-sand" /> Showing up</h2>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2"><Metric label="Active days" value={r.activeDays} /><Metric label="Longest daily streak" value={`${r.longestStreak} days`} /><Metric label="League active days" value={r.leagueActiveDays} /><Metric label="Longest League streak" value={`${r.leagueStreak} days`} /></div>
      <p className="text-xs text-muted-foreground">Distinct recorded game days in UTC; multiple games in a day count once. Check-ins do not count.</p>
    </section>
    {r.leaders.length > 0 && <section aria-label="Favorite leaders" className="space-y-3"><h2 className="font-display text-lg">Your favorite & best leaders</h2><p className="text-xs text-muted-foreground">Favorite = most played. Best = highest win rate with at least 5 games; ties use average placement.</p>{[...r.leaders, ...(r.bestLeader&&!r.leaders.some(l=>l.name===r.bestLeader?.name)?[r.bestLeader]:[])].map(l=><Card key={l.name} className="p-3 flex gap-3 items-center">{portraits[leaderSlug(l.name)]&&<img src={portraits[leaderSlug(l.name)]!} alt={l.name} width={60} height={80} loading="lazy" className="w-15 h-20 object-cover rounded"/>}<div className="min-w-0"><p className="text-sm font-medium">{l.name}{r.bestLeader?.name===l.name&&<span className="text-teal"> · Best</span>}</p><p className="text-xs text-muted-foreground">{l.games} games · {l.wins} wins · {Math.round(l.winRate*100)}% win rate · {l.averagePlacement.toFixed(2)} avg. placement</p></div></Card>)}{!r.bestLeader&&<p className="text-xs text-muted-foreground">Play 5 games with a leader to qualify for best leader.</p>}</section>}
    <section aria-label="Game modes" className="space-y-3"><h2 className="font-display text-lg">Your favorite & best modes</h2>{r.modes.map((m,i)=><Card key={m.name} className="p-3 space-y-2"><div className="flex items-center gap-2 flex-wrap">{[{asset:m.name.startsWith('Uprising')?up:base,label:m.name.startsWith('Uprising')?'Uprising':'Base Game'},...(m.name.includes('Rise of Ix')?[{asset:ix,label:'Rise of Ix'}]:[]),...(m.name.includes('Immortality')?[{asset:immo,label:'Immortality'}]:[]),...(m.name.includes('Epic')?[{asset:epic,label:'Epic'}]:[])].map(a=><img key={a.label} src={a.asset.url} alt={a.label} width={32} height={32} loading="lazy" className="size-8 object-contain"/>)}<span className="text-sm">{m.name}</span></div><p className="text-xs text-muted-foreground">{m.games} games · {Math.round(m.winRate*100)}% wins · {m.averagePlacement.toFixed(2)} avg. placement{i===0?' · Favorite':''}{r.bestMode?.name===m.name?' · Best (5+ games)':''}</p></Card>)}<p className="text-xs text-muted-foreground">Modes combine the board and recorded expansions. Best mode requires at least 5 games.</p></section>
    <RecapShare recap={r}/>
    <p className="text-xs text-muted-foreground border-t border-border/60 pt-4">Only games recorded from January 1 through December 31, 2026 are included. The historic CSV mass import is excluded. Tournament editions use their actual start date, not their import date.</p>
  </div>;
}
