import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  REWARDS_LEDGER_KEY,
  fetchRewardsLedger,
  fetchRewardsSeasons,
  fetchSeasonSp,
  type RewardsSeason as Season,
  type SpRow,
} from "@/lib/rewards-data";
import { Navbar } from "@/components/Navbar";
import { Card } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { SpLearnMore } from "@/components/SpLearnMore";
import { Sparkles, CheckCircle2, HelpCircle, Gift, Trophy, ImageIcon, UserPlus, Coins } from "lucide-react";
import { titleColor } from "@/lib/player-title";
import { SeasonPrizePool } from "@/components/SeasonTournament";
import { CalendarDays, Package } from "lucide-react";
import {
  RECRUIT_EDITIONS,
  SUMMER_PRIZES,
  WINTER_GRAND_PRIZE,
  WINTER_PACKAGES,
  WINTER_STRETCH_GOALS,
  editionStatus,
  winterPrizePlaces,
  type RecruitEdition,
} from "@/lib/recruitment";
import { useSearchState } from "@/lib/url-state";
import { useRoles } from "@/hooks/use-roles";
import { toast } from "sonner";
import { activeRecruitEdition, parseRewardsPath, rewardsHead, rewardsSplat, rewardsMainTab, rewardsPeriod, type RewardsTab } from "@/lib/rewards-path";
import { RewardsRanking } from "@/components/RewardsRanking";
import { RewardsPlayerName } from "@/components/RewardsPlayerName";
import { useChampions } from "@/lib/champions";
import { rewardsRankingOptions } from "@/lib/rewards-rankings-query";
import { RewardTotal } from "@/components/RewardSources";

export const Route = createFileRoute("/rewards/$")({
  validateSearch: (search: Record<string, unknown>) => search,
  loaderDeps: ({ search }) => ({ scope: search["scope"] === "lifetime" ? "lifetime" as const : "seasonal" as const }),
  loader: async ({ context, params, deps }) => {
    const path = parseRewardsPath(params._splat);
    if (path.tab === "stars" || path.tab === "ap") {
      await context.queryClient.ensureQueryData(rewardsRankingOptions(path.tab, deps.scope, path.seasonId));
    }
  },
  errorComponent: () => <div className="container py-10"><h1 className="font-display text-2xl">Rewards ranking unavailable</h1><p className="mt-2 text-muted-foreground">Please reload the page to try again.</p></div>,
  notFoundComponent: () => <div className="container py-10">Rewards page not found.</div>,
  head: ({ params }) => rewardsHead(params._splat),
  component: RewardsPage,
});

const NO_ROWS: SpRow[] = [];
const NO_SEASONS: Season[] = [];
const NO_SEASON_SP = new Map<string, number>();
const REWARDS_STALE_MS = 60_000;

function RewardsPage() {
  const navigate = useNavigate();
  const path = parseRewardsPath(Route.useParams()._splat);
  const tab = path.tab;
  const mainTab = rewardsMainTab(path);
  const scope = rewardsPeriod(path, Route.useSearch()["scope"]);
  const ledgerQuery = useQuery({ queryKey: REWARDS_LEDGER_KEY, queryFn: fetchRewardsLedger, staleTime: REWARDS_STALE_MS });
  const seasonsQuery = useQuery({ queryKey: ["rewards-seasons"], queryFn: fetchRewardsSeasons, staleTime: 5 * 60_000 });
  const rows = ledgerQuery.data?.rows ?? NO_ROWS;
  const seasons = seasonsQuery.data ?? NO_SEASONS;
  const loading = ledgerQuery.isPending;
  const [unclaimedOnly, setUnclaimedOnly] = useSearchState<boolean>("unclaimed", false);
  const [q, setQ] = useSearchState<string>("q", "");

  const goTo = (nextTab: RewardsTab, nextSeasonId?: number | null, nextEditionId?: RecruitEdition["id"] | null) => {
    void navigate({
      to: "/rewards/$",
      params: { _splat: rewardsSplat(nextTab, nextSeasonId, nextEditionId) },
      search: (prev: Record<string, unknown>) => ({ ...prev, scope, page: 1 }),
      replace: true,
      resetScroll: false,
    });
  };
  const setTab = (nextTab: "sp" | "stars" | "ap" | "recruiters") => {
    const target = nextTab === "sp" ? scope === "lifetime" ? "lifetime" : "seasonal" : nextTab;
    goTo(target, target === "seasonal" || target === "stars" || target === "ap" ? path.seasonId : null, target === "recruiters" ? path.editionId : null);
  };
  const setSpPeriod = (period: "seasonal" | "lifetime") => {
    void navigate({
      to: "/rewards/$",
      params: { _splat: rewardsSplat(period, period === "seasonal" ? seasonId : null) },
      search: (prev: Record<string, unknown>) => ({ ...prev, scope: period, page: 1 }),
      replace: true,
      resetScroll: false,
    });
  };

  const currentSeason = useMemo(() => {
    const now = Date.now();
    return (
      seasons.find((s) => now >= new Date(s.starts_at).getTime() && now < new Date(s.ends_at).getTime()) ??
      seasons[0]
    );
  }, [seasons]);

  const seasonId =
    path.tab === "seasonal" && path.seasonId != null && seasons.some((season) => season.id === path.seasonId)
      ? path.seasonId
      : (currentSeason?.id ?? null);

  const seasonSpQuery = useQuery({
    queryKey: ["rewards-season-sp", seasonId],
    queryFn: () => fetchSeasonSp(seasonId!),
    enabled: seasonId != null,
    staleTime: REWARDS_STALE_MS,
  });
  const seasonSp = seasonSpQuery.data ?? NO_SEASON_SP;

  const startedSeasons = useMemo(
    () => seasons.filter((s) => new Date(s.starts_at).getTime() <= Date.now()).sort((a, b) => b.id - a.id),
    [seasons],
  );
  const viewedSeason = seasons.find((s) => s.id === seasonId) ?? currentSeason;
  const viewedEnded = viewedSeason ? new Date(viewedSeason.ends_at).getTime() <= Date.now() : false;

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    let list = rows.map((r) => ({ ...r, seasonal_sp: seasonSp.get(r.player_key) ?? 0 })).filter((r) => {
      if (unclaimedOnly && r.is_claimed) return false;
      if (needle && !r.display_name.toLowerCase().includes(needle)) return false;
      return true;
    });
    const key: keyof SpRow = scope === "lifetime" ? "lifetime_sp" : "seasonal_sp";
    list = [...list].sort((a, b) => (b[key] as number) - (a[key] as number));
    return list;
  }, [rows, q, unclaimedOnly, scope, seasonSp]);

  return (
    <div className="min-h-screen">
      <Navbar />
      <div className="container mx-auto px-4 py-10">
        <div className="flex flex-wrap items-center gap-3 mb-2">
          <Sparkles className="size-7 text-sand" />
          <h1 className="font-display text-3xl">Rewards ledger</h1>
          <SpLearnMore className="ml-auto" />
        </div>
        <p className="text-muted-foreground mb-6">
          Explore Strategy Points, League Stars and Achievement Points. Each has seasonal and lifetime standings, separate from Elo.
        </p>

        <Tabs value={mainTab} onValueChange={(v) => setTab(v as "sp" | "stars" | "ap" | "recruiters")}>
          <div className="flex flex-wrap items-center gap-3 mb-4">
            <TabsList className="h-auto w-full flex-wrap justify-start bg-card/60 border border-border/60 sm:w-auto">
              <TabsTrigger value="sp" className="data-[state=active]:bg-sand data-[state=active]:text-sand-foreground">
                SP
              </TabsTrigger>
              <TabsTrigger value="stars" className="data-[state=active]:bg-sand data-[state=active]:text-sand-foreground">Stars</TabsTrigger>
              <TabsTrigger value="ap" className="data-[state=active]:bg-sand data-[state=active]:text-sand-foreground">AP</TabsTrigger>
              <TabsTrigger value="recruiters" className="data-[state=active]:bg-sand data-[state=active]:text-sand-foreground">
                Recruiters
              </TabsTrigger>
            </TabsList>

            {tab !== "recruiters" && (
              <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
                <Input
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Search player…"
                  className="h-9 w-[180px] bg-card/60 border-border/60"
                />
                <div className="flex items-center gap-2">
                  <Switch id="unclaimed" checked={unclaimedOnly} onCheckedChange={setUnclaimedOnly} />
                  <Label htmlFor="unclaimed" className="text-xs uppercase tracking-wider text-muted-foreground cursor-pointer">
                    Unclaimed accounts
                  </Label>
                </div>
              </div>
            )}
          </div>

          <TabsContent value="sp" className="space-y-4">
            <div className="flex rounded-md border border-border/60 bg-card/60 p-1 w-fit" aria-label="Ranking period">
              <Button size="sm" variant={scope === "seasonal" ? "default" : "ghost"} aria-pressed={scope === "seasonal"}
                onClick={() => setSpPeriod("seasonal")}>Seasonal</Button>
              <Button size="sm" variant={scope === "lifetime" ? "default" : "ghost"} aria-pressed={scope === "lifetime"}
                onClick={() => setSpPeriod("lifetime")}>Lifetime</Button>
            </div>
            <div className="rounded-lg border border-border/60 bg-secondary/20 p-4">
              <h2 className="mb-1 flex items-center gap-2 font-display text-lg">
                <Sparkles className="size-5 text-sand" />
                {scope === "lifetime" ? "Lifetime" : viewedSeason?.name ?? "Seasonal"} Strategy Points
              </h2>
              <p className="text-sm text-muted-foreground">
                SP rewards playing, uploading, verifying matches, competing and recruiting — independently of Elo.
                Uploading and verifying a match give the same reward.
                {scope === "seasonal" ? " Seasonal standings start fresh each season." : " Lifetime standings combine your earned SP across seasons."}
              </p>
              <p className="mt-2 text-xs text-muted-foreground">Player name colors always reflect lifetime SP titles, not Stars or AP.</p>
            </div>
            {scope === "seasonal" && <>
            <div className="mb-3 flex flex-wrap items-center gap-3">
              {startedSeasons.length > 1 && (
                <select
                  aria-label="Season"
                  value={seasonId ?? ""}
                  onChange={(e) => goTo("seasonal", Number(e.target.value))}
                  className="h-8 rounded-md border border-border/60 bg-card/60 px-2 text-xs"
                >
                  {startedSeasons.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} {new Date(s.ends_at).getTime() <= Date.now() ? "· Concluded" : "· Active"}
                    </option>
                  ))}
                </select>
              )}
              {viewedEnded && <Badge variant="outline" className="border-sand/60 text-sand bg-sand/10">🏆 {viewedSeason?.name} Concluded — Final Standings</Badge>}
              <SeasonPrizePool seasonId={seasonId} />
            </div>
            <LedgerTable rows={filtered} column="seasonal_sp" seasonId={seasonId} loading={loading || seasonsQuery.isPending || seasonSpQuery.isPending} />
            </>}
            {scope === "lifetime" && <LedgerTable rows={filtered} column="lifetime_sp" seasonId={null} loading={loading} />}
          </TabsContent>
          {(tab === "stars" || tab === "ap") && <TabsContent value={tab}>
            <RewardsRanking tab={tab} seasonId={path.seasonId} q={q} unclaimedOnly={unclaimedOnly} players={rows}
              onSeasonChange={(id) => goTo(tab, id)} />
          </TabsContent>}

          <TabsContent value="recruiters">
            <RecruiterBoard
              editionId={path.editionId ?? activeRecruitEdition().id}
              onEditionChange={(editionId) => goTo("recruiters", null, editionId)}
            />
          </TabsContent>
        </Tabs>

        {(tab === "seasonal" || tab === "lifetime") && (
          <p className="text-xs text-muted-foreground mt-4 flex items-center gap-2">
            <HelpCircle className="size-3.5" />
            Historical matches before July 1, 2026 count toward Lifetime Rewards at 10% value. Seasonal totals start fresh.
          </p>
        )}
      </div>
    </div>
  );
}

function LedgerTable({
  rows,
  column,
  loading,
  seasonId,
}: {
  rows: SpRow[];
  column: "seasonal_sp" | "lifetime_sp";
  loading: boolean;
  seasonId: number | null;
}) {
  const champions = useChampions();
  return (
    <Card className="p-0 overflow-hidden border-border/60 bg-card/70 shadow-arena">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-secondary/40 text-xs uppercase tracking-wider text-muted-foreground">
              <th className="px-4 py-3 text-left w-12">#</th>
              <th className="px-4 py-3 text-left">Player</th>
              <th className="px-4 py-3 text-left">Status</th>
              <th className="px-4 py-3 text-right">{column === "seasonal_sp" ? "SEASONAL SP" : "LIFETIME SP"}</th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr>
                <td colSpan={4} className="py-10 text-center text-muted-foreground">
                  Loading ledger…
                </td>
              </tr>
            )}
            {!loading && rows.length === 0 && (
              <tr>
                <td colSpan={4} className="py-10 text-center text-muted-foreground">
                  No players match this filter.
                </td>
              </tr>
            )}
            {!loading &&
              rows.map((r, i) => (
                <tr key={r.player_key} className="border-t border-border/40 hover:bg-secondary/30">
                  <td className="px-4 py-3 tabular-nums text-muted-foreground">{i + 1}</td>
                  <td className="px-4 py-3 font-medium">
                    <RewardsPlayerName playerKey={r.player_key} name={r.display_name}
                      lifetimeSp={r.lifetime_sp} champions={champions} />
                  </td>
                  <td className="px-4 py-3">
                    {r.is_claimed ? (
                      <span className="inline-flex items-center gap-1 text-emerald-400 text-xs">
                        <CheckCircle2 className="size-3.5" /> Claimed
                      </span>
                    ) : (
                      <span className="text-xs uppercase tracking-wider text-muted-foreground">Unclaimed</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums text-sand font-medium">
                    <RewardTotal playerKey={r.player_key} name={r.display_name} total={r[column]} kind="sp" seasonId={seasonId} />
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

type LeaderboardRow = {
  user_id: string;
  player_key: string;
  prize_rank: number | null;
  total_points: number;
  image_upload_count: number;
  referral_signup_count: number;
  referral_jackpot_count: number;
  total_qualifying_events: number;
};

const NO_BOARD: LeaderboardRow[] = [];
const NO_MAP: Record<string, string> = {};
const NO_SP: Record<string, number> = {};

function RecruiterBoard({
  editionId,
  onEditionChange,
}: {
  editionId: RecruitEdition["id"];
  onEditionChange: (editionId: RecruitEdition["id"]) => void;
}) {
  const edition = RECRUIT_EDITIONS.find((e) => e.id === editionId) ?? RECRUIT_EDITIONS[0]!;
  const status = editionStatus(edition);
  const ledgerQuery = useQuery({ queryKey: REWARDS_LEDGER_KEY, queryFn: fetchRewardsLedger, staleTime: REWARDS_STALE_MS });
  const boardQuery = useQuery({
    queryKey: ["recruit-leaderboard", edition.id, edition.start, edition.end],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_recruitment_leaderboard_window", {
        p_start: edition.start,
        p_end: edition.end,
        p_edition_id: edition.id,
      });
      if (error) throw error;
      return (data ?? []) as LeaderboardRow[];
    },
    staleTime: REWARDS_STALE_MS,
  });
  const rows = boardQuery.data ?? NO_BOARD;
  const names = ledgerQuery.data?.names ?? NO_MAP;
  const lifetimeSp = ledgerQuery.data?.lifetimeSp ?? NO_SP;
  const loading = boardQuery.isPending;
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const { isAdmin } = useRoles();

  const setEligible = async (playerKey: string, eligible: boolean) => {
    setBusyKey(playerKey);
    const key = playerKey.trim().toLowerCase();
    const { error } = eligible
      ? await supabase.from("recruiter_exclusions").delete().eq("edition_id", edition.id).eq("player_key", key)
      : await supabase.from("recruiter_exclusions").insert({ edition_id: edition.id, player_key: key });
    setBusyKey(null);
    if (error) {
      toast.error("Could not update eligibility");
      return;
    }
    toast.success(eligible ? "Player is eligible for prizes again" : "Player marked not eligible for prizes");
    void boardQuery.refetch();
  };

  const communityPoints = useMemo(
    () => rows.reduce((t, r) => (r.prize_rank == null ? t : t + Number(r.total_points)), 0),
    [rows],
  );
  const prizePlaces = edition.id === "winter-2026" ? winterPrizePlaces(communityPoints) : 3;

  const displayRows = useMemo(
    () =>
      rows.map((r, i) => ({
        ...r,
        displayName: names[r.player_key] ?? r.player_key,
        lifetimeSp: lifetimeSp[r.player_key] ?? 0,
        position: i + 1,
      })),
    [rows, names, lifetimeSp],
  );
  const goalMax = WINTER_STRETCH_GOALS[WINTER_STRETCH_GOALS.length - 1]!.points;

  return (
    <div>
      <div className="flex flex-wrap gap-2 mb-4">
        {RECRUIT_EDITIONS.map((e) => {
          const st = editionStatus(e);
          return (
            <button
              key={e.id}
              type="button"
              onClick={() => onEditionChange(e.id)}
              className={`rounded-full border px-3 py-1.5 text-sm transition-colors ${
                e.id === editionId
                  ? "bg-sand text-sand-foreground border-sand"
                  : "border-border/60 text-muted-foreground hover:text-foreground"
              }`}
            >
              {e.label}
              <span className="ml-1.5 text-xs opacity-80">
                {st === "active" ? "· Live" : st === "finished" ? "· History" : "· Soon"}
              </span>
            </button>
          );
        })}
      </div>

      <Card className="p-5 sm:p-6 mb-6 border-border/60 bg-card/70 shadow-arena">
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-xl">Recruiter Competition — {edition.label}</h2>
            <Badge variant="outline" className="gap-1">
              <CalendarDays className="size-3" /> {edition.periodLabel}
            </Badge>
            {status === "finished" && <Badge variant="secondary">Final standings</Badge>}
            {status === "active" && <Badge className="bg-teal text-background">Live</Badge>}
          </div>
          <p className="text-muted-foreground">
            {edition.id === "summer-2026"
              ? "Our first recruiter competition, recorded from July 1 until September 1, 2026. These are the final results."
              : "Recruit new players until the end of the year! Only points earned between November 23 and December 31, 2026 (23:59 UTC) count."}
          </p>
          <ul className="space-y-2 text-sm">
            <li className="flex items-start gap-3">
              <ImageIcon className="size-4 text-sand mt-0.5 shrink-0" />
              <span>
                <strong className="text-foreground">1 POINT</strong>: Post screenshot proof of recruiting players in-game on our Discord.
              </span>
            </li>
            <li className="flex items-start gap-3">
              <UserPlus className="size-4 text-teal mt-0.5 shrink-0" />
              <span>
                <strong className="text-foreground">2 POINTS</strong>: Every unique player who signs up using your personal referral link.
              </span>
            </li>
            <li className="flex items-start gap-3">
              <Coins className="size-4 text-coral mt-0.5 shrink-0" />
              <span>
                <strong className="text-foreground">10 POINTS</strong>: Whenever one of your referred sign-ups hits 100 Rewards total on their account.
              </span>
            </li>
          </ul>
          <div className="pt-2 border-t border-border/40">
            <div className="flex items-center gap-2 mb-2">
              <Gift className="size-4 text-sand" />
              <strong className="text-foreground">The Prizes</strong>
            </div>
            {edition.id === "summer-2026" ? (
              <p className="text-sm text-muted-foreground">
                The Top 3 Recruiters won a digital Steam key (1st choice down to 3rd)!
                <br />
                Choices: {SUMMER_PRIZES.map((p, i) => (
                  <span key={p}>
                    {i > 0 && " | "}
                    <span className="text-foreground">{p}</span>
                  </span>
                ))}
              </p>
            ) : (
              <div className="space-y-4 text-sm">
                <p className="text-muted-foreground">
                  Winners pick in order: 1st place picks first, then 2nd, and so on. Currently{" "}
                  <strong className="text-foreground">top {prizePlaces}</strong> win a prize.
                </p>
                <div className="rounded-lg border border-sand/40 bg-sand/10 p-3 flex items-start gap-3">
                  <Package className="size-5 text-sand shrink-0 mt-0.5" />
                  <div>
                    <div className="font-medium text-foreground">Grand prize</div>
                    <div className="text-muted-foreground">{WINTER_GRAND_PRIZE}</div>
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  {WINTER_PACKAGES.map((pk) => (
                    <details key={pk.name} className="rounded-lg border border-border/60 bg-secondary/20 p-3">
                      <summary className="cursor-pointer">
                        <span className="font-medium text-foreground">{pk.name}</span>{" "}
                        <span className="text-xs text-muted-foreground">({pk.value} Steam keys)</span>
                      </summary>
                      <p className="mt-2 text-muted-foreground">{pk.blurb}</p>
                      <ul className="mt-2 list-disc pl-5 space-y-1 text-muted-foreground">
                        {pk.items.map((it) => (
                          <li key={it}>{it}</li>
                        ))}
                      </ul>
                    </details>
                  ))}
                </div>
                <div>
                  <div className="flex justify-between text-xs text-muted-foreground mb-1">
                    <span>Community stretch goals</span>
                    <span className="tabular-nums">{communityPoints} / {goalMax} pts</span>
                  </div>
                  <div className="relative h-3 rounded-full bg-muted overflow-hidden">
                    <div
                      className="h-full bg-sand transition-all"
                      style={{ width: `${Math.min(100, (communityPoints / goalMax) * 100)}%` }}
                    />
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {WINTER_STRETCH_GOALS.map((g) => {
                      const hit = communityPoints >= g.points;
                      return (
                        <Badge key={g.points} variant={hit ? "default" : "outline"} className={hit ? "bg-teal text-background" : ""}>
                          {hit ? <CheckCircle2 className="size-3 mr-1" /> : null}
                          {g.points} pts → {g.place}th place prize {hit ? "unlocked" : "locked"}
                        </Badge>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </Card>

      <Card className="p-0 overflow-hidden border-border/60 bg-card/70 shadow-arena">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-secondary/40 text-xs uppercase tracking-wider text-muted-foreground">
                <th className="px-4 py-3 text-left w-16">Rank</th>
                <th className="px-4 py-3 text-left">Player</th>
                <th className="px-4 py-3 text-right">Total Points</th>
                <th className="px-4 py-3 text-right">Proof Screenshots</th>
                <th className="px-4 py-3 text-right">Referrals</th>
                <th className="px-4 py-3 text-right">Jackpots</th>
                {isAdmin && <th className="px-4 py-3 text-right">Admin</th>}
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr>
                  <td colSpan={isAdmin ? 7 : 6} className="px-4 py-10 text-center text-muted-foreground">
                    Loading recruiter leaderboard…
                  </td>
                </tr>
              )}
              {!loading && displayRows.length === 0 && (
                <tr>
                  <td colSpan={isAdmin ? 7 : 6} className="px-4 py-10 text-center text-muted-foreground">
                    {status === "finished" ? "No recruiters recorded." : "No recruiters on the board yet. Start recruiting!"}
                  </td>
                </tr>
              )}
              {!loading &&
                displayRows.map((r) => {
                  const isTopThree = r.prize_rank != null && r.prize_rank <= prizePlaces;
                  const medal =
                    r.prize_rank === 1
                      ? "bg-sand text-sand-foreground"
                      : r.prize_rank === 2
                        ? "bg-teal/80 text-background"
                        : r.prize_rank === 3
                          ? "bg-coral/90 text-white"
                          : "bg-muted text-muted-foreground";
                  return (
                    <tr key={r.player_key} className="border-t border-border/40 hover:bg-secondary/30">
                      <td className="px-4 py-3">
                        <span className={`inline-flex size-7 items-center justify-center rounded font-bold text-xs ${medal}`}>
                          {r.prize_rank ?? "-"}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-medium">
                        <Link
                          to="/players/$key"
                          params={{ key: r.player_key }}
                          className="hover:underline underline-offset-2"
                          style={{ color: titleColor(r.lifetimeSp) }}
                        >
                          <span className="inline-flex items-center gap-1">
                            {isTopThree && <Trophy className="size-3.5 text-sand" />}
                            {r.displayName}
                          </span>
                        </Link>
                        {r.prize_rank == null && (
                          <Badge variant="outline" className="ml-2 text-[10px] text-muted-foreground" title="Points are shown but don't count for prizes or the community goal">
                            Not eligible for prizes
                          </Badge>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-display text-sand tabular-nums">
                        {r.total_points.toLocaleString()}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">{r.image_upload_count}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{r.referral_signup_count}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{r.referral_jackpot_count}</td>
                      {isAdmin && (
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            disabled={busyKey === r.player_key}
                            onClick={() => void setEligible(r.player_key, r.prize_rank == null)}
                            className="text-xs underline underline-offset-2 text-muted-foreground hover:text-foreground disabled:opacity-50"
                          >
                            {r.prize_rank == null ? "Make eligible" : "Mark not eligible"}
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
