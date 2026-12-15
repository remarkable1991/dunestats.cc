import { useShowAllRatingTracks } from "@/hooks/use-rating-tracks";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { formatDistanceToNowStrict } from "date-fns";
import { DUPLICATE_SEARCH_DAYS, findDuplicatePairs, type DuplicateMatch } from "@/lib/duplicate-match";
import { SupabaseImage } from "@/components/SupabaseImage";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { Navbar } from "@/components/Navbar";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { deleteGame } from "@/lib/games.functions";
import { resolveUploaderNames } from "@/lib/uploader-names";
import { remainingPageStarts } from "@/lib/paged-fetch";
import { toast } from "sonner";
import { Youtube, ListOrdered, Search, Trash2, Loader2, Shield, ChevronLeft, ChevronRight, AlertTriangle } from "lucide-react";
import { ScreenshotButton } from "@/components/ScreenshotButton";
import { EloDeltaLine, TournamentTag } from "@/components/EloDelta";
import { usePlayerTitles, colorForKey } from "@/lib/player-title";
import { leaderRouteFor } from "@/lib/leader-slug";
import { useLeaderPortraits } from "@/lib/leader-portraits";
import { LeagueRankMovement } from "@/components/LeagueRankMovement";
import type { LeagueRankSnapshot } from "@/lib/league-rank-history";


export const Route = createFileRoute("/matches")({
  validateSearch: (search: Record<string, unknown>): { duplicates?: boolean } =>
    search.duplicates === true || search.duplicates === "true" ? { duplicates: true } : {},
  head: () => ({
    meta: [
      { title: "Dune: Imperium match history · DuneStats" },
      { name: "description", content: "Browse Dune: Imperium scorecards, filter League and tournament games, and review potential duplicate uploads." },
      { property: "og:title", content: "Dune: Imperium match history · DuneStats" },
      { property: "og:description", content: "Explore recorded scorecards and check potential duplicate uploads." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { property: "og:url", content: "https://dunestats.cc/matches" },
    ],
    links: [{ rel: "canonical", href: "https://dunestats.cc/matches" }],
  }),
  component: MatchesPage,
});

type ResultRow = {
  placement: number;
  player_name: string;
  leader_name: string | null;
  points: number;
  elo_delta: number | null;
  elo_delta_overall: number | null;
  player_slot?: number | null;
};
type GameRow = {
  id: string;
  public_match_id: string | null;
  created_at: string;
  created_by: string | null;
  game_version: "base" | "ix" | "uprising";
  board_version: string | null;
  has_rise_of_ix: boolean;
  has_epic_mode: boolean;
  has_immortality: boolean;
  has_base_leaders: boolean;
  image_url: string | null;
  tournament_num: number | null;
  ai_scan_status: string | null;
  play_mode: string | null;
  youtube_url: string | null;
  is_league: boolean;
  game_results: ResultRow[];
};

const VERSIONS: Array<{ k: "all" | "base" | "ix" | "uprising"; label: string }> = [
  { k: "all", label: "All" },
  { k: "base", label: "Base" },
  { k: "ix", label: "Rise of Ix" },
  { k: "uprising", label: "Uprising" },
];

const PAGE_SIZES = [20, 50, 100] as const;

const SCAN_STATUSES: Array<{ k: string; label: string }> = [
  { k: "Yes", label: "AI verified" },
  { k: "Manually reviewed", label: "Manually reviewed" },
  { k: "Manually verified", label: "Manually verified" },
  { k: "Issue detected", label: "Issue detected" },
  { k: "Needs review", label: "Needs review" },
  { k: "Roster mismatch", label: "Roster mismatch" },
  { k: "No", label: "No scan" },
];

function scanBadgeClass(status: string | null): string {
  switch (status) {
    case "Yes":
      return "border-amber-500/40 text-amber-400";
    case "Manually reviewed":
    case "Manually verified":
      return "border-emerald-500/40 text-emerald-400";
    case "Issue detected":
      return "border-amber-500/40 text-amber-400";
    case "Roster mismatch":
    case "Needs review":
      return "border-coral/40 text-coral";
    default:
      return "border-border/60 text-muted-foreground";
  }
}

function scanLabel(status: string | null): string {
  switch (status) {
    case "Yes":
      return "AI verified";
    case "No":
      return "No scan";
    default:
      return status ?? "No scan";
  }
}

type LeagueDelta = LeagueRankSnapshot & { elo_delta: number };
type MatchFilters = {
  version: (typeof VERSIONS)[number]["k"];
  q: string;
  mine: string | null;
  statuses: string[];
  pageSize: number;
  videoOnly: boolean;
  mode: "all" | "live" | "async";
  kind: "all" | "tournament" | "league";
  duplicatesOnly: boolean;
  page: number;
};
type MatchesBundle = {
  games: GameRow[];
  total: number;
  duplicateMatches: Map<string, DuplicateMatch>;
  uploaders: Record<string, string>;
  vpDeltas: Record<string, number>;
  leagueDeltas: Record<string, LeagueDelta>;
  tourneyTables: Record<string, { round: string; table: string }>;
};
const EMPTY_MATCHES: MatchesBundle = {
  games: [],
  total: 0,
  duplicateMatches: new Map(),
  uploaders: {},
  vpDeltas: {},
  leagueDeltas: {},
  tourneyTables: {},
};
const DUPLICATE_SCAN_PAGE = 500;
const DUPLICATE_SCAN_LIMIT = 5000;

/** A fresh filtered games query; each page request needs its own builder. */
function matchesQueryFor(f: MatchFilters) {
  const needle = f.q.replace(/[%,()*]/g, " ").trim();
  let query = supabase
    .from("games")
    .select(
      `id, public_match_id, created_at, created_by, game_version, board_version, has_rise_of_ix, has_epic_mode, has_immortality, has_base_leaders, image_url, tournament_num, ai_scan_status, play_mode, youtube_url, is_league, game_results(placement, player_name, leader_name, points, elo_delta, elo_delta_overall, player_slot)${needle ? ", hit:game_results!inner(player_name)" : ""}`,
      { count: "exact" },
    )
    .order("created_at", { ascending: false });
  if (f.version !== "all") query = query.eq("game_version", f.version);
  if (f.statuses.length === 0) {
    // No statuses selected: show nothing
    query = query.eq("ai_scan_status", "__none__");
  } else if (f.statuses.length < SCAN_STATUSES.length) {
    query = f.statuses.length === 1 ? query.eq("ai_scan_status", f.statuses[0]!) : query.in("ai_scan_status", f.statuses);
  }
  if (f.mine) query = query.eq("created_by", f.mine);
  if (f.videoOnly) query = query.not("youtube_url", "is", null);
  if (f.mode !== "all") query = query.eq("play_mode", f.mode);
  if (f.kind === "tournament") query = query.not("tournament_num", "is", null);
  if (f.kind === "league") query = query.eq("is_league", true);
  if (needle) query = query.or(`player_name.ilike.%${needle}%,leader_name.ilike.%${needle}%`, { referencedTable: "hit" });
  return query;
}

/** Recent games for the duplicate scan: the first page gives the total, the rest load at once. */
async function loadRecentGames(f: MatchFilters): Promise<GameRow[]> {
  const cutoff = new Date(Date.now() - DUPLICATE_SEARCH_DAYS * 24 * 60 * 60 * 1000).toISOString();
  const pageAt = (from: number) =>
    matchesQueryFor(f).gte("created_at", cutoff).range(from, from + DUPLICATE_SCAN_PAGE - 1);
  const first = await pageAt(0);
  if (first.error) return [];
  const recent = [...((first.data ?? []) as unknown as GameRow[])];
  const total = Math.min(first.count ?? 0, DUPLICATE_SCAN_LIMIT);
  const rest = await Promise.all(remainingPageStarts(total, recent.length, DUPLICATE_SCAN_PAGE).map(pageAt));
  for (const next of rest) {
    if (next.error) break;
    recent.push(...((next.data ?? []) as unknown as GameRow[]));
  }
  return recent;
}

async function loadUploaders(rows: GameRow[]): Promise<Record<string, string>> {
  const ids = Array.from(new Set(rows.map((g) => g.created_by).filter((v): v is string => !!v)));
  if (!ids.length) return {};
  const [{ data: prs }, { data: maps }, { data: profs }] = await Promise.all([
    supabase.from("player_ratings").select("claimed_by, display_name, games_played").in("claimed_by", ids),
    supabase.from("player_discord_map").select("claimed_by, display_name, player_key").in("claimed_by", ids),
    supabase.from("profiles").select("id, username").in("id", ids),
  ]);
  return resolveUploaderNames(prs ?? [], maps ?? [], profs ?? []);
}

// Sandbox VP-Elo deltas per (game_id, player_key)
async function loadVpDeltas(rows: GameRow[]): Promise<Record<string, number>> {
  const gameIds = rows.map((g) => g.id);
  if (!gameIds.length) return {};
  const { data: sbrs } = await supabase
    .from("sandbox_game_results")
    .select("game_id, player_name, elo_delta_overall")
    .in("game_id", gameIds);
  const vmap: Record<string, number> = {};
  (sbrs ?? []).forEach((r) => {
    if (!r.game_id || !r.player_name || r.elo_delta_overall === null || r.elo_delta_overall === undefined) return;
    vmap[`${r.game_id}::${r.player_name.toLowerCase().trim()}`] = Number(r.elo_delta_overall);
  });
  return vmap;
}

async function loadLeagueDeltas(rows: GameRow[]): Promise<Record<string, LeagueDelta>> {
  const leagueIds = rows.filter((g) => g.is_league).map((g) => g.id);
  if (!leagueIds.length) return {};
  const { data: lds } = await supabase.from("league_match_rating_deltas" as never).select("game_id,player_key,elo_delta,rank_before,rank_after").in("game_id", leagueIds);
  const lmap: Record<string, LeagueDelta> = {};
  ((lds ?? []) as unknown as { game_id: string; player_key: string; elo_delta: number; rank_before: number | null; rank_after: number | null }[]).forEach((d) => {
    lmap[`${d.game_id}::${d.player_key.toLowerCase().trim()}`] = { elo_delta: Number(d.elo_delta), rank_before: d.rank_before, rank_after: d.rank_after };
  });
  return lmap;
}

// Resolve tournament round/table per game (for deep-link tags)
async function loadTourneyTables(rows: GameRow[]): Promise<Record<string, { round: string; table: string }>> {
  const tourneyGames = rows.filter((g) => g.tournament_num != null);
  if (!tourneyGames.length) return {};
  const nums = Array.from(new Set(tourneyGames.map((g) => g.tournament_num as number)));
  const names = Array.from(
    new Set(tourneyGames.flatMap((g) => g.game_results.map((r) => r.player_name.toLowerCase().trim()))),
  );
  const { data: tms } = await supabase
    .from("tournament_matches")
    .select("tournament_num, round_type, table_identifier, player_name")
    .in("tournament_num", nums);
  const filtered = (tms ?? []).filter((r) => names.includes((r.player_name ?? "").toLowerCase().trim()));
  const groups = new Map<string, { num: number; round: string; table: string; players: Set<string> }>();
  for (const r of filtered) {
    const k = `${r.tournament_num}::${r.round_type}::${r.table_identifier}`;
    const g = groups.get(k) ?? { num: r.tournament_num, round: r.round_type, table: r.table_identifier, players: new Set<string>() };
    g.players.add((r.player_name ?? "").toLowerCase().trim());
    groups.set(k, g);
  }
  const map: Record<string, { round: string; table: string }> = {};
  for (const g of tourneyGames) {
    const gameKeys = new Set(g.game_results.map((r) => r.player_name.toLowerCase().trim()));
    for (const grp of groups.values()) {
      if (grp.num !== g.tournament_num) continue;
      if (grp.players.size !== gameKeys.size) continue;
      let all = true;
      for (const k of gameKeys) if (!grp.players.has(k)) { all = false; break; }
      if (all) { map[g.id] = { round: grp.round, table: grp.table }; break; }
    }
  }
  return map;
}

async function loadMatches(queryClient: QueryClient, f: MatchFilters): Promise<MatchesBundle> {
  let rows: GameRow[] = [];
  let total = 0;
  let duplicateMatches = new Map<string, DuplicateMatch>();
  if (f.duplicatesOnly) {
    // The scan does not depend on the page, so paging through duplicates reuses it.
    const { page: _page, pageSize: _pageSize, ...scan } = f;
    const recent = await queryClient.fetchQuery({
      queryKey: ["matches-recent", scan],
      queryFn: () => loadRecentGames(f),
      staleTime: 60_000,
    });
    duplicateMatches = findDuplicatePairs(recent);
    const duplicateRows = recent.filter((game) => duplicateMatches.has(game.id));
    total = duplicateRows.length;
    rows = duplicateRows.slice(f.page * f.pageSize, f.page * f.pageSize + f.pageSize);
  } else {
    const { data, count } = await matchesQueryFor(f).range(f.page * f.pageSize, f.page * f.pageSize + f.pageSize - 1);
    rows = (data ?? []) as unknown as GameRow[];
    total = count ?? 0;
  }
  const [uploaders, vpDeltas, leagueDeltas, tourneyTables] = await Promise.all([
    loadUploaders(rows),
    loadVpDeltas(rows),
    loadLeagueDeltas(rows),
    loadTourneyTables(rows),
  ]);
  return { games: rows, total, duplicateMatches, uploaders, vpDeltas, leagueDeltas, tourneyTables };
}

function MatchesPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { duplicates: duplicatesOnly } = Route.useSearch();
  const [userId, setUserId] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const { showAll: showAllTracks, setShowAll: setShowAllTracks } = useShowAllRatingTracks();
  const [busy, setBusy] = useState<string | null>(null);
  const [version, setVersion] = useState<(typeof VERSIONS)[number]["k"]>("all");
  const [scanStatuses, setScanStatuses] = useState<Set<string>>(new Set(SCAN_STATUSES.map((s) => s.k)));
  const [pageSize, setPageSize] = useState<(typeof PAGE_SIZES)[number]>(20);
  const [q, setQ] = useState("");
  const [onlyMine, setOnlyMine] = useState(false);
  const [page, setPage] = useState(0);
  const [videoOnly, setVideoOnly] = useState(false);
  const [mode, setMode] = useState<"all" | "live" | "async">("all");
  const [kind, setKind] = useState<"all" | "tournament" | "league">("all");
  const [debouncedQ, setDebouncedQ] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setDebouncedQ(q.trim()), 300);
    return () => clearTimeout(t);
  }, [q]);
  const titles = usePlayerTitles();


  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      const uid = data.session?.user.id ?? null;
      setUserId(uid);
      if (uid) {
        const { data: roles } = await supabase
          .from("user_roles")
          .select("role")
          .eq("user_id", uid);
        setIsAdmin((roles ?? []).some((r) => r.role === "admin"));
      }
    });
  }, []);

  useEffect(() => {
    setPage(0);
  }, [version, debouncedQ, onlyMine, scanStatuses, pageSize, videoOnly, mode, kind, duplicatesOnly]);

  const filters: MatchFilters = {
    version,
    q: debouncedQ,
    mine: onlyMine ? userId : null,
    statuses: SCAN_STATUSES.map((status) => status.k).filter((k) => scanStatuses.has(k)),
    pageSize,
    videoOnly,
    mode,
    kind,
    duplicatesOnly: duplicatesOnly === true,
    page,
  };
  const matchesKey = ["matches", filters] as const;
  // Cached pages show at once (for example after Back) and refresh in the background.
  const matchesQuery = useQuery({ queryKey: matchesKey, queryFn: () => loadMatches(queryClient, filters) });
  const bundle = matchesQuery.data ?? EMPTY_MATCHES;
  const { games, total, duplicateMatches, uploaders, vpDeltas, leagueDeltas, tourneyTables } = bundle;
  const loading = matchesQuery.isPending;

  const filtered = games;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));

  const leaderSlugs = Array.from(
    new Set(
      filtered
        .flatMap((g) => g.game_results.map((r) => (r.leader_name ? leaderRouteFor(r.leader_name) : null)))
        .filter((v) => v !== null)
        .map((v) => v!.slug),
    ),
  );
  const portraits = useLeaderPortraits(leaderSlugs);

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this match? ELO and stats it contributed will be reverted.")) return;
    setBusy(id);
    try {
      await deleteGame({ data: { game_id: id } });
      toast.success("Match deleted and ratings reverted.");
      queryClient.setQueryData<MatchesBundle>(matchesKey, (old) =>
        old ? { ...old, games: old.games.filter((g) => g.id !== id) } : old,
      );
      void queryClient.invalidateQueries({ queryKey: ["matches"], refetchType: "none" });
      void queryClient.invalidateQueries({ queryKey: ["matches-recent"], refetchType: "none" });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not delete match.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="min-h-screen">
      <Navbar />
      <div className="container mx-auto px-4 py-10">
        <div className="flex items-center gap-3 mb-2">
          <ListOrdered className="size-7 text-sand" />
          <h1 className="font-display text-3xl">Recorded matches</h1>
          {isAdmin && (
            <span className="ml-2 inline-flex items-center gap-1 text-xs uppercase tracking-wider text-coral border border-coral/40 rounded px-2 py-0.5">
              <Shield className="size-3" /> Admin
            </span>
          )}
        </div>
        <p className="text-muted-foreground mb-6">
          Every uploaded match. You can delete your own uploads; admins can delete any match.
        </p>

        <div className="flex flex-wrap gap-2 items-center mb-4">
          <div className="flex bg-card/60 border border-border/60 rounded-md p-1">
            {VERSIONS.map((v) => (
              <button
                key={v.k}
                onClick={() => setVersion(v.k)}
                className={`px-3 py-1 text-sm rounded ${
                  version === v.k ? "bg-sand text-sand-foreground" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {v.label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-1 items-center" title="Filter by scan status (multiple allowed)">
            {SCAN_STATUSES.map((s) => {
              const active = scanStatuses.has(s.k);
              return (
                <button
                  key={s.k}
                  onClick={() =>
                    setScanStatuses((prev) => {
                      const next = new Set(prev);
                      if (next.has(s.k)) next.delete(s.k);
                      else next.add(s.k);
                      return next;
                    })
                  }
                  className={`px-2.5 py-1 text-xs rounded border ${
                    active
                      ? "bg-sand text-sand-foreground border-sand"
                      : "text-muted-foreground border-border/60 bg-card/60 hover:text-foreground"
                  }`}
                >
                  {s.label}
                </button>
              );
            })}
          </div>
          <div className="flex bg-card/60 border border-border/60 rounded-md p-1">
            {(["all", "live", "async"] as const).map((m) => (
              <button key={m} onClick={() => setMode(m)} className={`px-3 py-1 text-sm rounded ${mode === m ? "bg-sand text-sand-foreground" : "text-muted-foreground hover:text-foreground"}`}>
                {m === "all" ? "Any format" : m === "live" ? "Live" : "Async"}
              </button>
            ))}
          </div>
          <div className="flex bg-card/60 border border-border/60 rounded-md p-1">
            {(["all", "tournament", "league"] as const).map((k) => (
              <button key={k} onClick={() => setKind(k)} className={`px-3 py-1 text-sm rounded ${kind === k ? "bg-sand text-sand-foreground" : "text-muted-foreground hover:text-foreground"}`}>
                {k === "all" ? "All games" : k === "tournament" ? "Tournament" : "League"}
              </button>
            ))}
          </div>
          <label className="flex items-center gap-2 text-sm text-muted-foreground px-2" title="On League games, also show overall and version Elo">
            <input type="checkbox" checked={showAllTracks} onChange={(e) => void setShowAllTracks(e.target.checked)} />
            Show all stats
          </label>
          <button
            onClick={() => navigate({ to: "/matches", search: duplicatesOnly ? {} : { duplicates: true } })}
            aria-pressed={!!duplicatesOnly}
            className={`px-3 py-1.5 text-sm rounded border inline-flex items-center gap-1 ${duplicatesOnly ? "bg-amber-500/20 text-amber-300 border-amber-500" : "text-muted-foreground border-border/60 bg-card/60 hover:text-foreground"}`}
            title={`Find matching player lineups from the last ${DUPLICATE_SEARCH_DAYS} days`}
          >
            <AlertTriangle className="size-4" /> Potential duplicates
          </button>
          <button
            onClick={() => setVideoOnly((v) => !v)}
            className={`px-3 py-1.5 text-sm rounded border inline-flex items-center gap-1 ${videoOnly ? "bg-coral/20 text-coral border-coral" : "text-muted-foreground border-border/60 bg-card/60 hover:text-foreground"}`}
          >
            <Youtube className="size-4" /> With video
          </button>
          <div className="relative">
            <Search className="absolute left-2 top-2.5 size-4 text-muted-foreground" />
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search player or leader…"
              className="pl-8 w-64"
            />
          </div>
          {userId && (
            <label className="flex items-center gap-2 text-sm text-muted-foreground ml-2">
              <input type="checkbox" checked={onlyMine} onChange={(e) => setOnlyMine(e.target.checked)} />
              Only my uploads
            </label>
          )}
          <span className="text-xs text-muted-foreground ml-auto">{total} matches</span>
          <select
            value={pageSize}
            onChange={(e) => setPageSize(Number(e.target.value) as (typeof PAGE_SIZES)[number])}
            className="h-8 rounded-md border border-border/60 bg-card/60 px-2 text-xs text-foreground"
            title="Matches per page"
          >
            {PAGE_SIZES.map((n) => (
              <option key={n} value={n}>
                {n} / page
              </option>
            ))}
          </select>
        </div>

        {loading ? (
          <p className="text-muted-foreground">Loading matches…</p>
        ) : (
          <div className="grid gap-3">
            {filtered.map((g) => {
              const duplicate = duplicateMatches.get(g.id);
              const canDelete = isAdmin || (userId && g.created_by === userId);
              const spoiler = videoOnly || !!g.youtube_url;
              const sorted = [...g.game_results].sort((a, b) =>
                spoiler ? (a.player_slot ?? 9) - (b.player_slot ?? 9) || a.player_name.localeCompare(b.player_name) : a.placement - b.placement,
              );
              const tags: string[] = [];
              if (g.board_version) tags.push(g.board_version === "uprising" ? "Uprising" : "Base");
              if (g.has_rise_of_ix) tags.push("Rise of Ix");
              if (g.has_epic_mode) tags.push("Epic");
              if (g.has_immortality) tags.push("Immortality");
              if (g.has_base_leaders) tags.push("Base Leaders");
              return (
                <Card key={g.id} className="p-4 border-border/60 bg-card/70">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <TournamentTag num={g.tournament_num} round={tourneyTables[g.id]?.round} table={tourneyTables[g.id]?.table} />
                      {g.youtube_url && (
                        <span className="text-xs px-2 py-0.5 rounded border border-coral/40 text-coral inline-flex items-center gap-1"><Youtube className="size-3" /> Video</span>
                      )}
                      {g.is_league && <span className="text-xs px-2 py-0.5 rounded border border-sand/40 text-sand">League</span>}
                      {duplicate && (
                        <Link
                          to="/match/$matchId"
                          params={{ matchId: duplicate.game.public_match_id ?? duplicate.game.id }}
                          className="inline-flex items-center gap-1 rounded border border-amber-500/60 bg-amber-500/10 px-2 py-0.5 text-xs text-amber-300 hover:bg-amber-500/20"
                          title={`${duplicate.matchCount}/${duplicate.playerCount} players match${duplicate.exactScorecard ? " with an identical scorecard" : ""}`}
                        >
                          <AlertTriangle className="size-3" /> Potential duplicate of #{duplicate.game.public_match_id ?? duplicate.game.id.slice(0, 8)} · {formatDistanceToNowStrict(new Date(duplicate.game.created_at), { addSuffix: true })}
                        </Link>
                      )}
                      {g.play_mode && <span className="text-xs px-2 py-0.5 rounded bg-secondary/60 text-secondary-foreground">{g.play_mode === "live" ? "Live" : "Async"}</span>}
                      {tags.map((t) => (
                        <span key={t} className="text-xs px-2 py-0.5 rounded bg-secondary/60 text-secondary-foreground">
                          {t}
                        </span>
                      ))}
                      <span
                        className={`text-xs px-2 py-0.5 rounded border ${scanBadgeClass(g.ai_scan_status)}`}
                        title={`AI scan status: ${g.ai_scan_status ?? "No"}`}
                      >
                        {scanLabel(g.ai_scan_status)}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {new Date(g.created_at).toLocaleString()}
                      </span>
                      {g.created_by && (
                        <span className="text-xs text-muted-foreground">
                          · Uploaded by{" "}
                          {uploaders[g.created_by] ? (
                            <Link
                              to="/players/$key"
                              params={{ key: uploaders[g.created_by].toLowerCase().trim() }}
                              className="hover:underline underline-offset-2"
                              style={{ color: colorForKey(titles, uploaders[g.created_by]) }}
                            >
                              {uploaders[g.created_by]}
                            </Link>
                          ) : (
                            <span>unknown</span>
                          )}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1">
                      <Link
                        to="/match/$matchId"
                        params={{ matchId: g.public_match_id ?? g.id }}
                        className="text-xs px-2 py-1 rounded border border-border/60 text-sand hover:bg-sand/10 font-mono"
                        title="View match page"
                      >
                        #{g.public_match_id ?? g.id.slice(0, 8)}
                      </Link>
                      {g.image_url && <ScreenshotButton url={g.image_url} />}
                      {canDelete && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => handleDelete(g.id)}
                        disabled={busy === g.id}
                      >
                        {busy === g.id ? (
                          <Loader2 className="size-4 animate-spin" />
                        ) : (
                          <Trash2 className="size-4 text-coral" />
                        )}
                      </Button>
                      )}
                    </div>
                  </div>
                  <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2">
                    {sorted.map((r, i) => {
                      const leaderRoute = r.leader_name ? leaderRouteFor(r.leader_name) : null;
                      const portrait = leaderRoute ? portraits[leaderRoute.slug] : null;
                      return (
                      <div
                        key={i}
                        className="flex items-center justify-between border border-border/40 rounded px-3 py-2 bg-background/40"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          {!spoiler && (
                          <span className="inline-flex size-6 items-center justify-center rounded bg-secondary/60 text-xs font-bold">
                            {r.placement}
                          </span>
                          )}
                          {leaderRoute && (
                            <Link
                              to="/leaders/$origin/$slug"
                              params={{ origin: leaderRoute.origin, slug: leaderRoute.slug }}
                              className="shrink-0"
                              title={r.leader_name ?? ""}
                            >
                              <div className="size-9 rounded overflow-hidden border border-border/50 bg-card/60">
                                {portrait ? (
                                  <SupabaseImage bucket="leader-portraits" src={portrait} alt="" className="w-full h-full object-cover" />
                                ) : (
                                  <div className="w-full h-full" />
                                )}
                              </div>
                            </Link>
                          )}
                          <div className="min-w-0">
                            <Link
                              to="/players/$key"
                              params={{ key: r.player_name.toLowerCase().trim() }}
                              className="block truncate font-medium hover:underline underline-offset-2"
                              style={{ color: colorForKey(titles, r.player_name) }}
                            >
                              {r.player_name}
                            </Link>
                            {leaderRoute ? (
                              <Link
                                to="/leaders/$origin/$slug"
                                params={{ origin: leaderRoute.origin, slug: leaderRoute.slug }}
                                className="block text-xs text-muted-foreground truncate hover:text-sand hover:underline underline-offset-2"
                              >
                                {r.leader_name}
                              </Link>
                            ) : (
                              <div className="text-xs text-muted-foreground truncate">{r.leader_name}</div>
                            )}
                            {!spoiler && (
                            <Link to="/leaderboard" className="hover:underline underline-offset-2">
                              {g.is_league && <LeagueDeltaLine result={leagueDeltas[`${g.id}::${r.player_name.toLowerCase().trim()}`]} />}
                              {(!g.is_league || showAllTracks) && <EloDeltaLine version={g.game_version} overall={r.elo_delta_overall} versionDelta={r.elo_delta} vpDelta={vpDeltas[`${g.id}::${r.player_name.toLowerCase().trim()}`]} />}
                            </Link>
                            )}
                          </div>
                        </div>
                        {!spoiler && <span className="font-display text-sand tabular-nums">{r.points}</span>}
                      </div>
                      );
                    })}
                  </div>
                </Card>
              );
            })}
            {filtered.length === 0 && (
              <p className="text-center text-muted-foreground py-10">No matches found.</p>
            )}
          </div>
        )}

        <div className="flex items-center justify-between mt-6 gap-3 flex-wrap">
          <p className="text-xs text-muted-foreground">
            {total} total matches{onlyMine ? " (yours)" : ""}
            {version !== "all" ? ` · ${VERSIONS.find((v) => v.k === version)?.label}` : ""}
          </p>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" disabled={page === 0 || loading} onClick={() => setPage((p) => Math.max(0, p - 1))}>
              <ChevronLeft className="size-4" /> Prev
            </Button>
            <span className="text-xs text-muted-foreground tabular-nums">Page {page + 1} / {pageCount}</span>
            <Button size="sm" variant="outline" disabled={page + 1 >= pageCount || loading} onClick={() => setPage((p) => p + 1)}>
              Next <ChevronRight className="size-4" />
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
function LeagueDeltaLine({ result }: { result: (LeagueRankSnapshot & { elo_delta: number }) | undefined }) {
  if (!result) return <div className="text-[11px] text-muted-foreground">League Elo pending</div>;
  const d = Math.round(result.elo_delta);
  return (
    <div className="text-[11px] tabular-nums">
      <div className={d > 0 ? "text-teal" : d < 0 ? "text-coral" : "text-muted-foreground"}>League {d > 0 ? "+" : ""}{d}</div>
      <LeagueRankMovement rankBefore={result.rank_before} rankAfter={result.rank_after} />
    </div>
  );
}
