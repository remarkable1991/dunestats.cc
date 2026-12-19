import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Star } from "lucide-react";
import { Card } from "@/components/ui/card";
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
  const pct = top ? (shown / top) * 100 : 0;
  const done = goal.stars >= goal.maxStars;
  return (
    <div className="min-w-0">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-2">
        <span className="truncate text-sm font-medium">{goal.title}</span>
        <span className="shrink-0 text-xs tabular-nums text-sand" aria-label={`${goal.stars} of ${goal.maxStars} stars`}>
          ★ {goal.stars}/{goal.maxStars}
        </span>
      </div>
      <div
        className="relative mt-1.5 h-2 rounded-full bg-muted"
        role="progressbar"
        aria-label={goal.title}
        aria-valuemin={0}
        aria-valuemax={top}
        aria-valuenow={shown}
      >
        <div className={`h-full rounded-full ${done ? "bg-teal" : "bg-sand"}`} style={{ width: `${pct}%` }} />
        {goal.tiers.slice(0, -1).map((tier) => (
          <span key={tier.tier} className="absolute top-0 h-full w-px bg-background/80" style={{ left: `${(tier.at / top) * 100}%` }} />
        ))}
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

  const pct = Math.min(100, (result.stars / result.maxStars) * 100);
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
        <div
          className="relative mt-3 h-3 rounded-full bg-muted"
          role="progressbar"
          aria-label="Season stars"
          aria-valuemin={0}
          aria-valuemax={result.maxStars}
          aria-valuenow={result.stars}
        >
          <div className="h-full rounded-full bg-sand" style={{ width: `${pct}%` }} />
          {STAR_RANKS.map((item) => (
            <span
              key={item.rank}
              className="absolute top-0 h-full w-0.5 bg-background"
              style={{ left: `${(item.at / result.maxStars) * 100}%` }}
            />
          ))}
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {STAR_RANKS.map((item) => {
            const reached = result.stars >= item.at;
            return (
              <span
                key={item.rank}
                className={`rounded-full border px-2 py-0.5 text-xs ${
                  reached ? `${RANK_BORDER[item.rank]} ${RANK_TEXT[item.rank]}` : "border-border/60 text-muted-foreground"
                }`}
              >
                {item.rank} ★ {item.at}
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

      <h3 className="text-sm uppercase tracking-wide text-muted-foreground mb-2">Leaders</h3>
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
                  <li key={leader.name} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                    <span className={`truncate ${leader.plays ? "" : "text-muted-foreground"}`}>{leader.name}</span>
                    <span className="shrink-0 tabular-nums text-muted-foreground">
                      {leader.plays} played · {leader.wins} won
                    </span>
                  </li>
                ))}
              </ul>
            </details>
          </Card>
        ))}
      </div>

      <h3 className="text-sm uppercase tracking-wide text-muted-foreground mb-2">Community</h3>
      <Card className="p-4 border-border/60 bg-card/70">
        <div className="grid gap-4 sm:grid-cols-2">
          {result.community.map((goal) => (
            <div key={goal.id} className="min-w-0">
              <GoalRow goal={goal} />
              <p className="mt-1 text-xs text-muted-foreground">{goal.hint}.</p>
            </div>
          ))}
        </div>
      </Card>
    </section>
  );
}
