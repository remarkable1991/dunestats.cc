import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Flame, Star } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { fetchLeagueStarsData } from "@/lib/league-stars-data";
import { STAR_RANKS, leagueStars, type StarGoal, type StarRank } from "@/lib/league-stars";
import { formatUtcDay } from "@/lib/league-formats";

const RANK_TEXT: Record<StarRank, string> = {
  Bronze: "text-[#d08b4a]",
  Silver: "text-zinc-300",
  Gold: "text-sand",
  Platinum: "text-cyan-300",
  Diamond: "text-violet-300",
};
const RANK_BORDER: Record<StarRank, string> = {
  Bronze: "border-[#b87333]/60 bg-[#b87333]/10",
  Silver: "border-zinc-400/50 bg-zinc-400/10",
  Gold: "border-sand/60 bg-sand/10",
  Platinum: "border-cyan-400/50 bg-cyan-400/10",
  Diamond: "border-violet-400/60 bg-violet-500/10",
};

function GoalRow({ goal }: { goal: StarGoal }) {
  const top = goal.tiers[goal.tiers.length - 1]?.at ?? 0;
  const shown = Math.min(goal.value, top);
  const done = goal.stars >= goal.maxStars;
  return (
    <div className="min-w-0">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-2">
        <span className="truncate text-sm font-medium">{goal.title}</span>
        <span className="shrink-0 text-xs tabular-nums text-sand" aria-label={`${goal.stars} of ${goal.maxStars} stars`}>
          ★ {goal.stars}/{goal.maxStars}
        </span>
      </div>
      <div className="mt-1.5 flex flex-wrap gap-x-2 gap-y-1" role="img" aria-label={`${goal.title}: ${goal.stars} of ${goal.maxStars} stars earned`}>
        {goal.tiers.map((tier, tierIndex) => {
          const offset = goal.tiers.slice(0, tierIndex).reduce((sum, previous) => sum + previous.stars, 0);
          return (
            <span key={tier.tier} className="inline-flex gap-0.5" title={`${tier.tier}: ${tier.at} ${goal.unit}${tier.at === 1 ? "" : "s"}`}>
              {Array.from({ length: tier.stars }, (_, index) => (
                <Star key={index} aria-hidden="true" className={`size-3.5 ${offset + index < goal.stars ? "fill-current text-sand" : "text-muted-foreground/40"}`} />
              ))}
            </span>
          );
        })}
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        <span className="tabular-nums">{shown}/{top}</span>
        {goal.tier ? ` · ${goal.tier}` : ""}
        {" · "}
        {done
          ? "Complete"
          : goal.toNextStar === 1
            ? `1 more ${goal.unit} for the next star`
            : `${goal.toNextStar ?? 0} more for the next star`}
      </p>
    </div>
  );
}

function LeaderProgress({ name, count, kind }: { name: string; count: number; kind: "played" | "won" }) {
  const cap = kind === "played" ? 3 : 2;
  const counting = Math.min(count, cap);
  const complete = counting === cap;
  const next = counting + 1;
  const explanation = `${name}: ${complete
    ? `All ${cap} ${kind === "played" ? "play" : "win"} milestones complete. ${count} total ${kind}.`
    : `${counting}/${next} ${kind} toward the next milestone. 1 more ${kind === "played" ? "game" : "win"} to reach it.`}`;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button type="button" aria-label={explanation} className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-xs tabular-nums focus-visible:ring-2 focus-visible:ring-ring ${kind === "played" ? "border-sand/40 bg-sand/10 text-sand" : "border-teal/40 bg-teal/10 text-teal"}`}>
          <span>{complete ? `${count} total ${kind}` : `${counting}/${next} ${kind}`}</span>
          <span className="inline-flex gap-0.5" aria-hidden="true">
            {Array.from({ length: complete ? cap : next }, (_, index) => (
              <Star key={index} className={`size-3 ${index < counting ? "fill-current" : "opacity-40"}`} />
            ))}
          </span>
        </button>
      </TooltipTrigger>
      <TooltipContent className="max-w-64">{explanation}</TooltipContent>
    </Tooltip>
  );
}

export function LeagueStarsCard({ playerKey, season }: { playerKey: string; season: number | null }) {
  const query = useQuery({
    queryKey: ["league-stars", playerKey, season],
    enabled: season !== null,
    staleTime: 60 * 1000,
    queryFn: () => fetchLeagueStarsData(playerKey, season as number),
  });
  const data = query.data;
  const result = useMemo(
    () => (data && season !== null ? leagueStars(data.games, data.formats, season, Date.now()) : null),
    [data, season],
  );

  if (season === null) return null;
  if (query.isError) {
    return (
      <Card className="mb-8 p-4 border-border/60 bg-card/70">
        <p className="text-sm text-muted-foreground">Season stars could not be loaded.</p>
        <button type="button" className="mt-2 text-sm text-sand underline" onClick={() => void query.refetch()}>
          Retry season stars
        </button>
      </Card>
    );
  }
  if (!result || result.games === 0) return null;

  return (
    <section id="season-stars" className="mb-8 scroll-mt-24" aria-labelledby="season-stars-title">
      <h2 id="season-stars-title" className="font-display text-xl mb-3 flex items-center gap-2">
        <Star className="size-5 text-sand" /> League Season Stars
        <span className="text-sm font-sans text-muted-foreground">· Season {season}</span>
      </h2>

      <Card className={`p-4 mb-3 ${result.rank ? RANK_BORDER[result.rank] : "border-border/60 bg-card/70"}`}>
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3">
          <div className="min-w-0">
            <div className="text-xs uppercase tracking-wide text-muted-foreground">Season rank</div>
            <div className={`font-display text-3xl ${result.rank ? RANK_TEXT[result.rank] : "text-muted-foreground"}`}>
              {result.rank ?? "Unranked"}
            </div>
          </div>
          <div className="shrink-0 text-right">
            <div className="font-display text-3xl tabular-nums">
              <span className="text-sand">★</span> {result.stars}
              <span className="text-base text-muted-foreground"> / {result.maxStars}</span>
            </div>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {STAR_RANKS.map((item) => {
            const reached = result.stars >= item.at;
            return (
              <span
                key={item.rank}
                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs ${
                  reached ? `${RANK_BORDER[item.rank]} ${RANK_TEXT[item.rank]}` : "border-border/60 text-muted-foreground"
                }`}
              >
                <Star aria-hidden="true" className={`size-3.5 ${reached ? "fill-current" : ""}`} /> {item.rank} {item.at}
              </span>
            );
          })}
        </div>
        <p className="mt-3 text-sm text-muted-foreground">
          {result.next
            ? `${result.next.missing} more ${result.next.missing === 1 ? "star" : "stars"} to ${result.next.rank}.`
            : "Top rank reached this season."}{" "}
          Stars come from League games only and reset each season.
        </p>
      </Card>

      <h3 className="text-sm uppercase tracking-wide text-muted-foreground mb-2">Formats</h3>
      <div className="grid gap-3 sm:grid-cols-2 mb-4">
        {result.formats.map((format) => (
          <Card key={format.id} className={`p-4 border-border/60 bg-card/70 ${format.status === "active" ? "ring-1 ring-teal/40" : ""}`}>
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-2 mb-3">
              <span className="truncate font-display text-lg">{format.label}</span>
              <span className={`shrink-0 text-xs ${format.status === "active" ? "text-teal" : "text-muted-foreground"}`}>
                {format.status === "active" ? "Playing now" : format.status === "upcoming" ? "Not started" : "Ended"}
              </span>
            </div>
            {format.status === "upcoming" ? (
              <p className="text-sm text-muted-foreground">
                Starts {formatUtcDay(format.start)}. Up to {format.played.maxStars + format.won.maxStars} stars.
              </p>
            ) : (
              <div className="space-y-3">
                <GoalRow goal={format.played} />
                <GoalRow goal={format.won} />
              </div>
            )}
          </Card>
        ))}
      </div>
      <p className="-mt-2 mb-4 text-xs text-muted-foreground">
        The first game in a format gives a star right away. Past 20 games or 12 wins a format gives no more stars, so playing every
        format pays the most.{" "}
        <Link to="/formats" className="text-sand underline">Format schedule</Link>
      </p>

      <h3 className="text-sm uppercase tracking-wide text-muted-foreground mb-2">Daily League play</h3>
      <Card className="p-4 mb-4 border-border/60 bg-card/70">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mb-3 text-sm">
          <span className="inline-flex items-center gap-1.5 text-sand"><Flame className="size-4" /> Current streak: {result.daily.currentStreak} {result.daily.currentStreak === 1 ? "day" : "days"}</span>
          <span className="text-muted-foreground">Best: {result.daily.bestStreak} days · {result.daily.activeDays} days played</span>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {result.daily.goals.map((goal) => (
            <div key={goal.id}>
              <GoalRow goal={goal} />
              <p className="mt-2 text-xs text-muted-foreground">{goal.tiers.map((tier) => `${tier.at} days: ★ ${tier.stars}`).join(" · ")}</p>
            </div>
          ))}
        </div>
        <p className="mt-3 text-xs text-muted-foreground">One day counts once, even with multiple games. Dates use the game start in UTC, not the upload date. Playing yesterday keeps your current streak alive today. Check-ins do not count.</p>
      </Card>

      <h3 className="text-sm uppercase tracking-wide text-muted-foreground mb-2">Leaders</h3>
      <p className="mb-3 text-xs text-muted-foreground"><span className="text-sand">Played</span> and <span className="text-teal">won</span> show only the next milestone: first 0/1, then 1/2, then 2/3 for plays. After all milestones, the total is shown. Hover or focus for details; tap on a phone.</p>
      {result.activeFormat && (
        <Card className="p-4 mb-3 border-teal/30 bg-card/70">
          <h4 className="font-display text-lg">Leaders to try next · {result.activeFormat}</h4>
          {result.tips.length ? (
            <ul className="mt-2 space-y-2 text-sm">
              {result.tips.map((leader) => (
                <li key={leader.name}>
                  <span className="font-medium">{leader.name}</span>
                  <p className="text-xs text-muted-foreground">
                    {leader.plays < 3 ? `${leader.plays}/${leader.plays + 1} played · 1 game to next play milestone` : `${leader.plays} total played · Complete`}
                    {" · "}{leader.wins < 2 ? `${leader.wins}/${leader.wins + 1} won · 1 win to next win milestone` : `${leader.wins} total won · Complete`}
                  </p>
                </li>
              ))}
            </ul>
          ) : <p className="mt-2 text-sm text-muted-foreground">All leaders in this format have full play and win progress.</p>}
          <p className="mt-2 text-xs text-muted-foreground">Legal in the current format; least-played unfinished leaders come first. Each contributes to its own leader-set goals, which award stars gradually.</p>
        </Card>
      )}
      <TooltipProvider delayDuration={150}>
      <div className="grid gap-3 lg:grid-cols-3 mb-4">
        {result.leaderSets.map((set) => (
          <Card key={set.group} className="p-4 border-border/60 bg-card/70">
            <div className="font-display text-lg mb-3">{set.label}</div>
            <div className="space-y-3">
              <GoalRow goal={set.played} />
              <GoalRow goal={set.won} />
            </div>
            <details className="mt-3">
              <summary className="cursor-pointer text-xs text-sand">Show each leader</summary>
              <ul className="mt-2 space-y-1 text-xs">
                {set.leaders.map((leader) => (
                  <li key={leader.name} className="min-w-0 flex flex-wrap items-center gap-x-2 gap-y-1 py-1">
                    <span className={`min-w-0 grow ${leader.plays ? "" : "text-muted-foreground"}`}>{leader.name}</span>
                    <div className="flex shrink-0 gap-1">
                      <LeaderProgress name={leader.name} count={leader.plays} kind="played" />
                      <LeaderProgress name={leader.name} count={leader.wins} kind="won" />
                    </div>
                  </li>
                ))}
              </ul>
            </details>
          </Card>
        ))}
      </div>
      </TooltipProvider>

      <h3 className="text-sm uppercase tracking-wide text-muted-foreground mb-2">Community</h3>
      <Card className="p-4 border-border/60 bg-card/70">
        <div className="grid gap-4 sm:grid-cols-2">
          {result.community.map((goal) => (
            <div key={goal.id} className="min-w-0">
              <GoalRow goal={goal} />
              <p className="mt-1 text-xs text-muted-foreground">{goal.hint}.</p>
              {goal.id === "rivals" && result.rivals.length > 0 && (
                <ul className="mt-3 space-y-1 text-sm" aria-label="Three most-faced opponents">
                  {result.rivals.map((rival) => (
                    <li key={rival.key} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                      <Link to="/players/$key" params={{ key: rival.key }} className="truncate text-sand underline">{rival.key}</Link>
                      <span className="text-xs text-muted-foreground">{rival.games} {rival.games === 1 ? "game" : "games"}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      </Card>
    </section>
  );
}
