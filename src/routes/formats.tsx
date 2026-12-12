import { createFileRoute, Link, type ErrorComponentProps } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { BarChart3, CalendarDays, LayoutGrid } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FormatImage } from "@/components/FormatImage";
import { formatStatusText } from "@/components/LeagueFormatSummary";
import { useRoles } from "@/hooks/use-roles";
import { getLeagueFormats } from "@/lib/league-formats.functions";
import { formatUtcDay, leagueFormatInfos, type LeagueFormatInfo, type LeaderGroup } from "@/lib/league-formats";
import { leaderRouteFor } from "@/lib/leader-slug";
import { statsFormatSearch } from "@/lib/stats-formats";

const formatsQuery = queryOptions({
  queryKey: ["league-formats"],
  queryFn: () => getLeagueFormats(),
  staleTime: 5 * 60_000,
});

export const Route = createFileRoute("/formats")({
  loader: ({ context }) => context.queryClient.ensureQueryData(formatsQuery),
  head: () => ({
    meta: [
      { title: "Dune: Imperium League formats & schedule · Dune Stats" },
      { name: "description", content: "Every Dune: Imperium Digital League format: board, expansions, dates and the leaders you can expect in each part of the season." },
      { property: "og:title", content: "Dune: Imperium League formats & schedule" },
      { property: "og:description", content: "Boards, expansions, dates and leader pools for each League format of the season." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { property: "og:url", content: "https://dunestats.cc/formats" },
    ],
    links: [{ rel: "canonical", href: "https://dunestats.cc/formats" }],
  }),
  errorComponent: ({ error }: ErrorComponentProps) => (
    <div className="min-h-screen"><Navbar /><main className="container mx-auto px-4 py-10"><p className="text-destructive">{error instanceof Error ? error.message : "The format schedule could not be loaded."}</p></main></div>
  ),
  notFoundComponent: () => (
    <div className="min-h-screen"><Navbar /><main className="container mx-auto px-4 py-10"><p>Format schedule not found.</p></main></div>
  ),
  component: FormatsPage,
});

const GROUP_LABEL: Record<LeaderGroup, string> = { base: "Base game leaders", ix: "Rise of Ix leaders", uprising: "Uprising leaders" };

function FormatCard({ info }: { info: LeagueFormatInfo }) {
  const active = info.status === "active";
  return (
    <Card className={`p-4 sm:p-5 ${active ? "border-sand" : info.status === "past" ? "opacity-80" : ""}`}>
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="font-display text-xl">{info.name}</h2>
        <Badge variant={active ? "default" : "secondary"}>{formatStatusText(info)}</Badge>
      </div>
      <div className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
        <div className="flex min-w-0 items-start gap-2">
          <LayoutGrid className="mt-0.5 size-4 shrink-0 text-sand" />
          <div className="min-w-0">
            <div className="text-xs uppercase tracking-wider text-muted-foreground">Board &amp; expansions</div>
            <div className="mt-1 flex flex-wrap gap-1.5">
              <Badge variant="outline">{info.board}</Badge>
              {info.extras.map((extra) => <Badge key={extra} variant="secondary">{extra}</Badge>)}
            </div>
          </div>
        </div>
        <div className="flex min-w-0 items-start gap-2">
          <CalendarDays className="mt-0.5 size-4 shrink-0 text-sand" />
          <div className="min-w-0">
            <div className="text-xs uppercase tracking-wider text-muted-foreground">Dates</div>
            <div className="mt-1">From {formatUtcDay(info.start)}</div>
            <div>Until {formatUtcDay(info.end)}</div>
          </div>
        </div>
      </div>
      <div className="mt-4">
        <div className="text-xs uppercase tracking-wider text-muted-foreground">Leaders to expect ({info.leaderCount})</div>
        <div className="mt-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {info.leaderGroups.map(({ group, leaders }) => (
            <div key={group} className="min-w-0">
              <div className="text-xs font-medium text-sand">{GROUP_LABEL[group]}</div>
              <ul className="mt-1 space-y-0.5 text-sm">
                {leaders.map((leader) => {
                  const route = leaderRouteFor(leader);
                  return (
                    <li key={leader} className="truncate">
                      {route ? <Link to="/leaders/$origin/$slug" params={route} className="hover:text-primary hover:underline">{leader}</Link> : leader}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {info.stats && (
          <Button asChild size="sm" variant="outline" className="gap-1.5">
            <Link to="/stats/$" params={{ _splat: `basic/${info.stats.version}` }} search={statsFormatSearch({}, info.stats)}>
              <BarChart3 className="size-3.5" /> View format stats
            </Link>
          </Button>
        )}
        <FormatImage url={info.url} label={`${info.name} format`} />
      </div>
    </Card>
  );
}

function FormatsPage() {
  const { data } = useSuspenseQuery(formatsQuery);
  const roles = useRoles();
  // The first render uses the load time on both server and browser; the clock then refreshes it.
  const [now, setNow] = useState(data.loadedAt);
  useEffect(() => { setNow(Date.now()); }, []);
  const infos = useMemo(() => leagueFormatInfos(data.presets, data.seasons, now), [data, now]);
  const current = infos.filter((info) => info.status !== "past");
  const past = infos.filter((info) => info.status === "past").reverse();

  return (
    <div className="min-h-screen">
      <Navbar />
      <main className="container mx-auto max-w-5xl px-4 py-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="font-display text-3xl">League formats</h1>
          {(roles.isAdmin || roles.isLfgAdmin) && <Button asChild variant="outline" size="sm"><Link to="/admin/formats">Manage formats</Link></Button>}
        </div>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          Each League season is played in parts. Every part locks the board and expansions for all League games; the queue switches to the next format automatically when it starts. All times are in UTC.
        </p>
        <section className="mt-6 space-y-4" aria-label="Current and upcoming formats">
          {current.length === 0 && <p className="text-sm text-muted-foreground">No format is active or scheduled right now.</p>}
          {current.map((info) => <FormatCard key={info.id} info={info} />)}
        </section>
        {past.length > 0 && (
          <section className="mt-8 space-y-4">
            <h2 className="font-display text-xl text-muted-foreground">Earlier formats</h2>
            {past.map((info) => <FormatCard key={info.id} info={info} />)}
          </section>
        )}
      </main>
    </div>
  );
}
