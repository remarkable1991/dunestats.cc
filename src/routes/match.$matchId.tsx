import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useShowAllRatingTracks } from "@/hooks/use-rating-tracks";
import { PlayModePicker } from "@/components/PlayModePicker";
import { MatchVideo, SpoilerToggle, youtubeId } from "@/components/MatchVideo";
import { useRoles } from "@/hooks/use-roles";
import { TournamentPlayModeBadge, type PlayMode } from "@/components/TournamentPlayModeBadge";
import { SupabaseImage } from "@/components/SupabaseImage";
import { signedUrlOrR2, unsignedSignUrl, uploadToR2 } from "@/lib/storage-r2";
import { useRef, useCallback, useEffect, useState } from "react";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { Navbar } from "@/components/Navbar";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { GuidedZoomVerifier, type GuidedStepFocus } from "@/components/GuidedZoomVerifier";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Copy, Link as LinkIcon, Trophy, Medal, Award, Maximize2, Loader2, ArrowLeft, Pencil, Swords, ShieldCheck, MonitorOff, History, ScanSearch } from "lucide-react";
import { TournamentTag } from "@/components/EloDelta";
import { usePlayerTitles, colorForKey } from "@/lib/player-title";
import { leaderRouteFor } from "@/lib/leader-slug";
import { useLeaderPortraits } from "@/lib/leader-portraits";
import { applyFirstPlayer, telemetryPayload, influenceEfficiency, type FactionKey, type TelemetryPlayer } from "@/lib/match-telemetry";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Info } from "lucide-react";
import { CANONICAL_LEADERS } from "@/lib/leader-translate";
import { RenameMatchPlayerDialog } from "@/components/RenameMatchPlayerDialog";
import { RecalculateMatchRatingsDialog } from "@/components/RecalculateMatchRatingsDialog";
import { ReportIssueDialog } from "@/components/ReportIssueDialog";
import { LeagueVoidPanel } from "@/components/LeagueVoid";
import { LeagueRankMovement } from "@/components/LeagueRankMovement";
import type { LeagueRankSnapshot } from "@/lib/league-rank-history";
import {
  FACTIONS,
  FactionInfluenceTrackBoard,
  alliancesHeldBy,
} from "@/components/FactionInfluenceTrackBoard";
import {
  AgentRow,
  HighCouncilSeats,
  ResourceBadges,
  SwordmasterSpace,
  WurmToken,
} from "@/components/MatchBoardOverlay";


export const Route = createFileRoute("/match/$matchId")({
  head: ({ params }) => ({
    meta: [
      { title: `Match ${params.matchId} · Strategy Arena` },
      { name: "description", content: `Dune Imperium match ${params.matchId} — results, leaders, and scores.` },
      { property: "og:title", content: `Match ${params.matchId}` },
      { property: "og:description", content: `Dune Imperium match ${params.matchId} — results, leaders, and scores.` },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { property: "og:url", content: `https://dunestats.cc/match/${params.matchId}` },
    ],
    links: [{ rel: "canonical", href: `https://dunestats.cc/match/${params.matchId}` }],
  }),
  component: MatchDetailsPage,
});

type ResultRow = {
  placement: number;
  player_name: string;
  leader_name: string | null;
  points: number;
  elo_delta: number | null;
  elo_delta_overall: number | null;
  spice: number | null;
  solaris: number | null;
  water: number | null;
  is_leaver: boolean | null;
  player_slot: number | null;
  turn_order: number | null;
  player_color: "Green" | "Yellow" | "Red" | "Blue" | string | null;
  has_first_player: boolean | null;
  has_high_council: boolean | null;
  has_swordmaster: boolean | null;
  emperor_level: number | null;
  emperor_alliance: boolean | null;
  spacing_guild_level: number | null;
  spacing_guild_alliance: boolean | null;
  bene_gesserit_level: number | null;
  bene_gesserit_alliance: boolean | null;
  fremen_level: number | null;
  fremen_alliance: boolean | null;
};

type RatingTotals = {
  version: number | null;
  overall: number | null;
  vp: number | null;
};

type GameRow = {
  id: string;
  public_match_id: string | null;
  created_at: string;
  game_version: "base" | "ix" | "uprising";
  board_version: string | null;
  has_rise_of_ix: boolean;
  has_epic_mode: boolean;
  has_immortality: boolean;
  has_base_leaders: boolean;
  end_round: number | null;
  image_url: string | null;
  tournament_num: number | null;
  is_league?: boolean | null;
  conflict_title: string | null;
  play_mode?: string | null;
  youtube_url?: string | null;
  ai_scan_status: "Yes" | "No" | "Issue detected" | string | null;
  ai_scan_summary: string | null;
  game_results: ResultRow[];
};

const PLAYER_COLORS: Record<string, string> = {
  green: "#22c55e",
  yellow: "#eab308",
  red: "#ef4444",
  blue: "#3b82f6",
};

function colorHex(c: string | null | undefined): string {
  return PLAYER_COLORS[(c ?? "").toLowerCase().trim()] ?? "#8b8b8b";
}


const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type LeagueDetail = { season: number | null; deltas: Record<string, number>; totals: Record<string, number>; ranks: Record<string, LeagueRankSnapshot> };
type LinkedLobby = { id: number; is_league: boolean | null; season_num: number | null; season_id: number | null };
type MatchExtras = { vpDeltas: Record<string, number>; totals: Record<string, RatingTotals>; linkedLobby: LinkedLobby | null; league: LeagueDetail };

const NO_DELTAS: Record<string, number> = {};
const NO_TOTALS: Record<string, RatingTotals> = {};
const NO_LEAGUE: LeagueDetail = { season: null, deltas: {}, totals: {}, ranks: {} };

const playerKeysOf = (g: GameRow) => Array.from(new Set(g.game_results.map((r) => r.player_name.toLowerCase().trim())));

async function loadMatch(matchId: string): Promise<GameRow | null> {
  const select =
    "id, public_match_id, created_at, is_league, game_version, board_version, has_rise_of_ix, has_epic_mode, has_immortality, has_base_leaders, end_round, image_url, tournament_num, conflict_title, play_mode, youtube_url, ai_scan_status, ai_scan_summary, game_results(placement, player_name, leader_name, points, elo_delta, elo_delta_overall, spice, solaris, water, is_leaver, player_slot, turn_order, player_color, has_first_player, has_high_council, has_swordmaster, emperor_level, emperor_alliance, spacing_guild_level, spacing_guild_alliance, bene_gesserit_level, bene_gesserit_alliance, fremen_level, fremen_alliance)";
  let q = supabase.from("games").select(select).limit(1);
  q = UUID_RE.test(matchId)
    ? q.or(`public_match_id.eq.${matchId},id.eq.${matchId}`)
    : q.eq("public_match_id", matchId);
  const { data } = await q.maybeSingle();
  return (data as GameRow | null) ?? null;
}

/** Sandbox VP deltas, current totals, the linked lobby and League deltas, all requested at once. */
async function loadMatchExtras(g: GameRow): Promise<MatchExtras> {
  const keys = playerKeysOf(g);
  const [{ data: sbrs }, { data: prs }, { data: sbrats }, { data: lobbyRow }, { data: ds }] = await Promise.all([
    supabase
      .from("sandbox_game_results")
      .select("player_name, elo_delta_overall")
      .eq("game_id", g.id),
    supabase
      .from("player_ratings")
      .select("player_key, game_version, elo")
      .in("player_key", keys)
      .in("game_version", [g.game_version, "overall"]),
    supabase
      .from("sandbox_player_ratings")
      .select("player_key, overall_vp_elo")
      .in("player_key", keys),
    supabase
      .from("active_async_matches")
      .select("id, is_league, season_num, season_id")
      .eq("linked_game_id", g.id)
      .maybeSingle(),
    g.is_league
      ? supabase.from("league_match_rating_deltas" as never).select("player_key,season,elo_delta,rank_before,rank_after").eq("game_id", g.id)
      : Promise.resolve({ data: null }),
  ]);
  const vpDeltas: Record<string, number> = {};
  (sbrs ?? []).forEach((r) => {
    if (!r.player_name || r.elo_delta_overall === null || r.elo_delta_overall === undefined) return;
    vpDeltas[r.player_name.toLowerCase().trim()] = Number(r.elo_delta_overall);
  });
  const tmap: Record<string, RatingTotals> = {};
  keys.forEach((k) => (tmap[k] = { version: null, overall: null, vp: null }));
  (prs ?? []).forEach((r) => {
    if (!r.player_key) return;
    const k = r.player_key.toLowerCase().trim();
    if (!tmap[k]) tmap[k] = { version: null, overall: null, vp: null };
    if (r.game_version === "overall") tmap[k].overall = Number(r.elo);
    else if (r.game_version === g.game_version) tmap[k].version = Number(r.elo);
  });
  (sbrats ?? []).forEach((r) => {
    if (!r.player_key) return;
    const k = r.player_key.toLowerCase().trim();
    if (!tmap[k]) tmap[k] = { version: null, overall: null, vp: null };
    if (r.overall_vp_elo !== null && r.overall_vp_elo !== undefined) tmap[k].vp = Number(r.overall_vp_elo);
  });
  let league = NO_LEAGUE;
  if (g.is_league) {
    const drows = (ds ?? []) as unknown as { player_key: string; season: number; elo_delta: number; rank_before: number | null; rank_after: number | null }[];
    let season: number | null = drows[0]?.season ?? null;
    if (season == null) season = lobbyRow?.season_num ?? lobbyRow?.season_id ?? null;
    const deltas: Record<string, number> = {};
    const ranks: Record<string, LeagueRankSnapshot> = {};
    drows.forEach((d) => {
      const playerKey = d.player_key.toLowerCase().trim();
      deltas[playerKey] = Number(d.elo_delta);
      ranks[playerKey] = { rank_before: d.rank_before, rank_after: d.rank_after };
    });
    const totalsL: Record<string, number> = {};
    if (season != null) {
      const { data: lr } = await supabase.from("player_league_ratings").select("player_key,elo").eq("season", season).in("player_key", keys);
      (lr ?? []).forEach((r) => (totalsL[r.player_key.toLowerCase().trim()] = Number(r.elo)));
    }
    league = { season, deltas, totals: totalsL, ranks };
  }
  return { vpDeltas, totals: tmap, linkedLobby: lobbyRow ?? null, league };
}

function MatchDetailsPage() {
  const { matchId } = Route.useParams();
  const queryClient = useQueryClient();
  // Cached for a minute, so going back and forth between the match list and a match is instant.
  const matchQuery = useQuery({ queryKey: ["match-detail", matchId], queryFn: () => loadMatch(matchId), staleTime: 60_000 });
  const game = matchQuery.data ?? null;
  const loading = matchQuery.isPending;
  const notFoundState = !loading && !game;
  const extrasQuery = useQuery({
    queryKey: ["match-extras", game?.id ?? "", game?.game_version ?? "", !!game?.is_league, game ? playerKeysOf(game).join("|") : ""],
    queryFn: () => loadMatchExtras(game as GameRow),
    enabled: !!game,
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  });
  const vpDeltas = extrasQuery.data?.vpDeltas ?? NO_DELTAS;
  const totals = extrasQuery.data?.totals ?? NO_TOTALS;
  const league = extrasQuery.data?.league ?? NO_LEAGUE;
  const linkedLobby = extrasQuery.data?.linkedLobby ?? null;
  const [signedImg, setSignedImg] = useState<string | null>(null);
  const [imgLoading, setImgLoading] = useState(false);
  const [tourneyTable, setTourneyTable] = useState<{ round: string; table: string } | null>(null);
  const [canEdit, setCanEdit] = useState(false);
  const [isMatchStaff, setIsMatchStaff] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [verificationStart, setVerificationStart] = useState(0);
  const [playerOrder, setPlayerOrder] = useState<"placement" | "slot" | "turn">("placement");
  const [leaverBusy, setLeaverBusy] = useState<string | null>(null);

  const titles = usePlayerTitles();
  const { isContentCreator, isAdmin } = useRoles();
  const [revealed, setRevealed] = useState(false);
  const { showAll: showAllTracks, setShowAll: setShowAllTracks } = useShowAllRatingTracks();

  // After an edit, reload this match in place (the page stays mounted) and mark the match list as outdated.
  useEffect(() => {
    if (reloadKey === 0) return;
    void queryClient.invalidateQueries({ queryKey: ["match-detail", matchId] });
    void queryClient.invalidateQueries({ queryKey: ["match-extras"] });
    void queryClient.invalidateQueries({ queryKey: ["matches"], refetchType: "none" });
    void queryClient.invalidateQueries({ queryKey: ["matches-recent"], refetchType: "none" });
  }, [reloadKey, matchId, queryClient]);

  // Can the signed-in user edit this match? (admin or a participant)
  useEffect(() => {
    if (!game) return;
    let cancelled = false;
    void (async () => {
      const { data: userRes } = await supabase.auth.getUser();
      const uid = userRes.user?.id;
      if (!uid) { if (!cancelled) { setCanEdit(false); setIsMatchStaff(false); } return; }
      const names = new Set(game.game_results.map((r) => r.player_name.toLowerCase().trim()));
      const [{ data: roles }, { data: prof }, { data: claimed }] = await Promise.all([
        supabase.from("user_roles").select("role").eq("user_id", uid),
        supabase.from("profiles").select("username").eq("id", uid).maybeSingle(),
        supabase.from("player_ratings").select("player_key").eq("claimed_by", uid),
      ]);
      if (cancelled) return;
      // Admins and match moderators may edit any match, verified or not.
      const staff = (roles ?? []).some((r) => r.role === "admin" || r.role === "match_moderator");
      const mine = new Set<string>();
      if (prof?.username) mine.add(prof.username.toLowerCase().trim());
      (claimed ?? []).forEach((r) => r.player_key && mine.add(r.player_key.toLowerCase().trim()));
      setIsMatchStaff(staff);
      setCanEdit(staff || [...mine].some((n) => names.has(n)));
    })();
    return () => { cancelled = true; };
  }, [game?.id]);



  const leaderSlugs = game
    ? Array.from(
        new Set(
          game.game_results
            .map((r) => (r.leader_name ? leaderRouteFor(r.leader_name) : null))
            .filter((v): v is NonNullable<typeof v> => v !== null)
            .map((v) => v.slug),
        ),
      )
    : [];
  const portraits = useLeaderPortraits(leaderSlugs);

  const openImage = async () => {
    if (!game?.image_url || signedImg) return;
    if (/^https?:\/\//i.test(game.image_url)) {
      setSignedImg(game.image_url);
      return;
    }
    setImgLoading(true);
    // Prefer the tokened signed URL; the <SupabaseImage> fallback chain
    // retries with the unsigned /sign URL if the tokened one fails to load.
    try {
      const { data } = await supabase.storage
        .from("match-screenshots")
        .createSignedUrl(game.image_url, 60 * 60);
      setSignedImg(data?.signedUrl ?? unsignedSignUrl("match-screenshots", game.image_url));
    } catch {
      setSignedImg(unsignedSignUrl("match-screenshots", game.image_url));
    }
    setImgLoading(false);
  };

  // Eagerly load the screenshot so we can render a thumbnail preview.
  useEffect(() => {
    if (!game?.image_url || signedImg) return;
    void openImage();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game?.image_url]);

  // Resolve which tournament round/table this game belongs to (for deep-link tag)
  useEffect(() => {
    if (!game || !game.tournament_num) { setTourneyTable(null); return; }
    let cancelled = false;
    void (async () => {
      const names = game.game_results.map((r) => r.player_name);
      const keys = new Set(names.map((n) => n.toLowerCase().trim()));
      const { data } = await supabase
        .from("tournament_matches")
        .select("round_type, table_identifier, player_name")
        .eq("tournament_num", game.tournament_num as number);
      if (cancelled || !data) return;
      const groups = new Map<string, { round: string; table: string; players: Set<string> }>();
      for (const r of data) {
        const k = `${r.round_type}__${r.table_identifier}`;
        const g = groups.get(k) ?? { round: r.round_type, table: r.table_identifier, players: new Set<string>() };
        g.players.add((r.player_name ?? "").toLowerCase().trim());
        groups.set(k, g);
      }
      let best: { round: string; table: string } | null = null;
      for (const g of groups.values()) {
        const matched = [...keys].every((k) => g.players.has(k));
        if (matched && g.players.size === keys.size) { best = { round: g.round, table: g.table }; break; }
      }
      setTourneyTable(best);
    })();
    return () => { cancelled = true; };
  }, [game?.id, game?.tournament_num]);

  const hasEndboard = useHasEndboard(game ? (game.public_match_id ?? game.id) : "", game);

  const copyLink = async () => {
    if (!game) return;
    const id = game.public_match_id ?? game.id;
    const url = `https://dunestats.cc/match/${id}`;
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Match link copied!");
    } catch {
      toast.error("Could not copy link");
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen">
        <Navbar />
        <div className="container mx-auto px-4 py-16 flex justify-center">
          <Loader2 className="size-6 animate-spin text-sand" />
        </div>
      </div>
    );
  }

  if (notFoundState || !game) {
    return (
      <div className="min-h-screen">
        <Navbar />
        <div className="container mx-auto px-4 py-16 text-center">
          <h1 className="font-display text-3xl mb-2">Match not found</h1>
          <p className="text-muted-foreground mb-6">
            No match exists with ID <span className="font-mono">{matchId}</span>.
          </p>
          <Link to="/matches">
            <Button variant="outline"><ArrowLeft className="size-4" /> All matches</Button>
          </Link>
        </div>
      </div>
    );
  }

  const displayId = game.public_match_id ?? game.id;
  const slotSorted = [...game.game_results].sort(
    (a, b) => (a.player_slot ?? a.placement) - (b.player_slot ?? b.placement),
  );
  const orderedPlayers = [...game.game_results].sort((a, b) => {
    if (playerOrder === "slot") return (a.player_slot ?? 99) - (b.player_slot ?? 99);
    if (playerOrder === "turn") return (a.turn_order ?? 99) - (b.turn_order ?? 99);
    return a.placement - b.placement;
  });
  const hasSlots = game.game_results.some((r) => r.player_slot !== null && r.player_slot !== undefined);
  const hasTurns = game.game_results.some((r) => r.turn_order !== null && r.turn_order !== undefined);

  const toggleLeaver = async (playerName: string, value: boolean) => {
    setLeaverBusy(playerName);
    try {
      await saveMatchDetails(
        {
          p_game_id: game.id,
          p_end_round: game.end_round,
          p_board_version: game.board_version,
          p_has_rise_of_ix: game.has_rise_of_ix,
          p_has_epic_mode: game.has_epic_mode,
          p_has_immortality: game.has_immortality,
          p_has_base_leaders: game.has_base_leaders,
          p_conflict_title: game.conflict_title,
          p_ai_scan_status: manualReviewStatus(game.ai_scan_status),
          p_players: game.game_results.map((r) => ({
            player_name: r.player_name,
            spice: r.spice,
            solaris: r.solaris,
            water: r.water,
            is_leaver: r.player_name === playerName ? value : (r.is_leaver ?? false),
            player_color: r.player_color,
            player_slot: r.player_slot,
            turn_order: r.turn_order,
            has_first_player: r.has_first_player,
            has_high_council: r.has_high_council,
            has_swordmaster: r.has_swordmaster,
          })),
        },
        value ? "Marked as leaver" : "Leaver mark removed",
      );
      setReloadKey((k) => k + 1);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not update leaver status");
    } finally {
      setLeaverBusy(null);
    }
  };



  const saveInfluence = async (next: TelemetryPlayer[], message: string) => {
    if (hasEndboard === false) {
      toast.error(NO_ENDBOARD_MSG);
      return;
    }
    try {
      await saveMatchDetails(
        {
          p_game_id: game.id,
          p_end_round: game.end_round,
          p_board_version: game.board_version,
          p_has_rise_of_ix: game.has_rise_of_ix,
          p_has_epic_mode: game.has_epic_mode,
          p_has_immortality: game.has_immortality,
          p_has_base_leaders: game.has_base_leaders,
          p_conflict_title: game.conflict_title,
          p_ai_scan_status: manualReviewStatus(game.ai_scan_status),
          p_players: next.map(telemetryPayload),
        },
        message,
      );
      setReloadKey((k) => k + 1);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save influence");
    }
  };

  const markVerified = async (status: "Manually verified" | "No" = "Manually verified") => {
    try {
      await saveMatchDetails(
        {
          p_game_id: game.id,
          p_end_round: game.end_round,
          p_board_version: game.board_version,
          p_has_rise_of_ix: game.has_rise_of_ix,
          p_has_epic_mode: game.has_epic_mode,
          p_has_immortality: game.has_immortality,
          p_has_base_leaders: game.has_base_leaders,
          p_conflict_title: game.conflict_title,
          p_ai_scan_status: status,
          p_players: game.game_results.map((r) =>
            status === "No"
              ? {
                  // "No scan" wipes all screenshot-derived telemetry.
                  player_name: r.player_name,
                  spice: null,
                  solaris: null,
                  water: null,
                  is_leaver: r.is_leaver ?? false,
                  player_color: null,
                  player_slot: null,
                  turn_order: null,
                  has_first_player: false,
                  has_high_council: false,
                  has_swordmaster: false,
                  emperor_level: null,
                  emperor_alliance: null,
                  spacing_guild_level: null,
                  spacing_guild_alliance: null,
                  bene_gesserit_level: null,
                  bene_gesserit_alliance: null,
                  fremen_level: null,
                  fremen_alliance: null,
                }
              : {
                  player_name: r.player_name,
                  spice: r.spice,
                  solaris: r.solaris,
                  water: r.water,
                  is_leaver: r.is_leaver ?? false,
                  player_color: r.player_color,
                  player_slot: r.player_slot,
                  turn_order: r.turn_order,
                  has_first_player: r.has_first_player,
                  has_high_council: r.has_high_council,
                  has_swordmaster: r.has_swordmaster,
                },
          ),
        },
        status === "No" ? "Status reset to no scan" : "Marked as manually verified",
      );
      setReloadKey((k) => k + 1);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not update status");
    }
  };

  const tags: string[] = [];
  if (game.board_version) tags.push(game.board_version === "uprising" ? "Uprising" : "Base");
  if (game.has_rise_of_ix) tags.push("Rise of Ix");
  if (game.has_epic_mode) tags.push("Epic");
  if (game.has_immortality) tags.push("Immortality");
  if (game.has_base_leaders) tags.push("Base Leaders");
  const roundTag =
    game.end_round !== null && game.end_round !== undefined
      ? game.conflict_title
        ? `Round ${game.end_round} · ${game.conflict_title}`
        : `Round ${game.end_round}`
      : game.conflict_title;
  if (roundTag) tags.push(roundTag);


  const created = new Date(game.created_at);

  return (
    <div className="min-h-screen">
      <Navbar />
      <div className="container mx-auto px-4 py-10 max-w-4xl">
        <Link to="/matches" className="text-sm text-muted-foreground hover:text-sand inline-flex items-center gap-1 mb-4">
          <ArrowLeft className="size-4" /> All matches
        </Link>

        <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
          <div>
            <h1 className="font-display text-3xl flex items-center gap-2">
              <LinkIcon className="size-6 text-sand" />
              <span className="font-mono">#{displayId}</span>
            </h1>
            <p className="text-muted-foreground text-sm mt-1">
              {created.toLocaleString()} · {relativeTime(created)}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => setVerificationStart((value) => value + 1)}>
              <ScanSearch className="size-4" /> Start verification
            </Button>
            <Button variant="outline" onClick={copyLink}>
              <Copy className="size-4" /> Copy link
            </Button>
            {game.is_league && (
              <label className="flex items-center gap-2 text-sm text-muted-foreground px-2">
                <input type="checkbox" checked={showAllTracks} onChange={(e) => void setShowAllTracks(e.target.checked)} />
                Show all stats
              </label>
            )}
            {canEdit && (
              <EditMatchDialog game={game} isStaff={isMatchStaff} onSaved={() => setReloadKey((k) => k + 1)} />
            )}
            {isAdmin && !game.tournament_num && (
              <RenameMatchPlayerDialog
                gameId={game.id}
                players={game.game_results.map((r) => r.player_name)}
                onRenamed={() => setReloadKey((k) => k + 1)}
              />
            )}
            {isAdmin && (
              <RecalculateMatchRatingsDialog gameId={game.id} onRecalculated={() => setReloadKey((k) => k + 1)} />
            )}
          </div>
        </div>


        <div className="flex flex-wrap items-center gap-2 mb-6">
          {linkedLobby && (game.is_league || linkedLobby.is_league) && (
            <Link
              to="/lfg/$id"
              params={{ id: String(linkedLobby.id) }}
              className="inline-flex items-center gap-1 rounded border border-teal/50 bg-teal/10 px-2 py-0.5 text-xs text-teal hover:underline"
            >
              <Trophy className="size-3" /> LFG #{linkedLobby.id}
              {(linkedLobby.season_num ?? linkedLobby.season_id) != null && ` · S${linkedLobby.season_num ?? linkedLobby.season_id}`}
            </Link>
          )}
          <TournamentTag num={game.tournament_num} round={tourneyTable?.round} table={tourneyTable?.table} />
          {game.ai_scan_status === "Yes" && (
            <span className="text-xs px-2 py-0.5 rounded border border-amber-500/50 bg-amber-500/10 text-amber-400">
              AI Verified
            </span>
          )}
          {game.ai_scan_status === "Manually reviewed" && (
            <span className="text-xs px-2 py-0.5 rounded border border-emerald-500/50 bg-emerald-500/10 text-emerald-400">
              Manually Reviewed
            </span>
          )}
          {game.ai_scan_status === "Manually verified" && (
            <span className="text-xs px-2 py-0.5 rounded border border-emerald-500/50 bg-emerald-500/10 text-emerald-400">
              ✓ Manually Verified
            </span>
          )}
          {isMatchStaff && game.ai_scan_status !== "Manually verified" && (
            <Button size="sm" variant="outline" className="h-6 px-2 text-xs" onClick={() => void markVerified()}>
              Manually verified completed
            </Button>
          )}
          {isMatchStaff && game.ai_scan_status && game.ai_scan_status !== "No" && (
            <Button
              size="sm"
              variant="ghost"
              className="h-6 px-2 text-xs text-muted-foreground"
              title="Reset the status to 'No scan' (e.g. when someone edited this match by mistake)"
              onClick={() => void markVerified("No")}
            >
              Set to no scan
            </Button>
          )}
          {canEdit && !isMatchStaff && game.ai_scan_status === "Manually verified" && (
            <span className="text-xs px-2 py-0.5 rounded border border-amber-500/50 bg-amber-500/10 text-amber-400">
              Locked — changes are reported to a moderator
            </span>
          )}
          {game.ai_scan_status === "Needs review" && (
            <span
              title={game.ai_scan_summary ?? "Reported for review"}
              className="text-xs px-2 py-0.5 rounded border border-coral/50 bg-coral/10 text-coral cursor-help"
            >
              ⚑ Needs review
            </span>
          )}
          <ReportIssueDialog key={linkedLobby?.id ?? "none"} matchId={game.public_match_id ?? game.id} voidTarget={linkedLobby?.is_league && game.is_league ? { lobbyId: linkedLobby.id, gameId: game.id } : null} onReported={() => setReloadKey((k) => k + 1)} />
          {game.ai_scan_status === "Issue detected" && (
            <span
              title={game.ai_scan_summary ?? "Scan review needed"}
              className="text-xs px-2 py-0.5 rounded border border-amber-500/50 bg-amber-500/10 text-amber-400 cursor-help"
            >
              ⚠ Scan Review Needed
            </span>
          )}

          {tags.map((t) => (
            <span key={t} className="text-xs px-2 py-0.5 rounded bg-secondary/60 text-secondary-foreground">
              {t}
            </span>
          ))}
          {canEdit ? (
            <PlayModePicker
              value={(game.play_mode as PlayMode | null) ?? null}
              onChange={async (m) => {
                const { error } = await supabase.rpc("set_game_play_mode" as never, {
                  p_game_id: game.id,
                  p_mode: m,
                } as never);
                if (error) toast.error(error.message);
                else setReloadKey((k) => k + 1);
              }}
            />
          ) : game.play_mode === "live" || game.play_mode === "async" ? (
            <TournamentPlayModeBadge num={null} mode={game.play_mode} />
          ) : null}
        </div>

        {linkedLobby?.is_league && game.is_league && <LeagueVoidPanel lobbyId={linkedLobby.id} roster={game.game_results.map((r) => r.player_name)} canVote />}
        <MatchVideo gameId={game.id} url={game.youtube_url ?? null} canEdit={isContentCreator} onSaved={() => setReloadKey((k) => k + 1)} />
        {youtubeId(game.youtube_url) && <SpoilerToggle hidden={!revealed} onToggle={() => setRevealed((v) => !v)} />}

        {youtubeId(game.youtube_url) && !revealed ? (
          <SpoilerRoster players={slotSorted} />
        ) : (<>
        <LandsraadBar players={slotSorted} />

        <div className="grid gap-6 md:grid-cols-[1fr_auto]">
          <div className="flex flex-col sm:flex-row items-start gap-3 min-w-0">
          <Card className="p-4 border-border/60 bg-card/70 flex-1 min-w-0 w-full">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-1.5">
                <h2 className="font-display text-lg">Players</h2>
                <InfluenceMetricInfo />
              </div>
              {(hasSlots || hasTurns) && (
                <div className="flex items-center gap-1 text-xs">
                  <span className="text-muted-foreground mr-1">Order by</span>
                  {([
                    { k: "placement" as const, label: "Placement", show: true },
                    { k: "slot" as const, label: "Player slot", show: hasSlots },
                    { k: "turn" as const, label: "Turn order", show: hasTurns },
                  ]).filter((o) => o.show).map((o) => (
                    <button
                      key={o.k}
                      onClick={() => setPlayerOrder(o.k)}
                      className={`px-2 py-1 rounded border ${
                        playerOrder === o.k
                          ? "border-sand/60 bg-sand/15 text-sand"
                          : "border-border/50 text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {o.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="space-y-2">
              {orderedPlayers.map((r, i) => {
                const leaderRoute = r.leader_name ? leaderRouteFor(r.leader_name) : null;
                const portrait = leaderRoute ? portraits[leaderRoute.slug] : null;
                const key = r.player_name.toLowerCase().trim();
                const t = totals[key];
                const vpDelta = vpDeltas[key];
                const hex = colorHex(r.player_color);
                return (
                  <div
                    key={i}
                    className="border border-border/40 rounded px-3 py-2 bg-background/40 border-l-4"
                    style={{ borderLeftColor: hex }}
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex flex-col items-center gap-1">
                        <PlacementBadge placement={r.placement} />
                        {canEdit ? (
                          <button
                            type="button"
                            title="Leaver — This player left this match"
                            onClick={() => void toggleLeaver(r.player_name, !r.is_leaver)}
                            disabled={leaverBusy === r.player_name}
                            className={`flex items-center justify-center rounded p-1 cursor-pointer transition-colors ${
                              r.is_leaver
                                ? "text-coral bg-coral/10"
                                : "text-muted-foreground/50 hover:text-foreground"
                            } ${leaverBusy === r.player_name ? "opacity-60 pointer-events-none" : ""}`}
                          >
                            <MonitorOff className="size-3.5" />
                          </button>
                        ) : (
                          r.is_leaver && (
                            <span
                              title="Leaver — This player left this match"
                              className="flex items-center justify-center rounded p-1 text-coral bg-coral/10"
                            >
                              <MonitorOff className="size-3.5" />
                            </span>
                          )
                        )}
                      </div>
                      <div className="relative shrink-0">
                        {leaderRoute ? (
                          <Link
                            to="/leaders/$origin/$slug"
                            params={{ origin: leaderRoute.origin, slug: leaderRoute.slug }}
                            className="block"
                            title={r.leader_name ?? ""}
                          >
                            <div
                              className="size-11 rounded-full overflow-hidden bg-card/60"
                              style={{ boxShadow: `0 0 0 2px ${hex}, 0 0 10px ${hex}66` }}
                            >
                              {portrait ? (
                                <SupabaseImage bucket="leader-portraits" src={portrait} alt="" className="w-full h-full object-cover" />
                              ) : (
                                <div className="w-full h-full flex items-center justify-center text-muted-foreground">
                                  <Swords className="size-4" />
                                </div>
                              )}
                            </div>
                          </Link>
                        ) : (
                          <div
                            className="size-11 rounded-full bg-card/60 flex items-center justify-center text-muted-foreground"
                            style={{ boxShadow: `0 0 0 2px ${hex}` }}
                          >
                            <Swords className="size-4" />
                          </div>
                        )}
                        {r.has_first_player && (
                          <span
                            title="First player"
                            className="absolute -top-1 -left-1 size-4 rounded-full bg-[#b87333] border border-amber-200/60 text-[8px] flex items-center justify-center text-amber-50"
                          >
                            1
                          </span>
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <Link
                            to="/players/$key"
                            params={{ key }}
                            className="block truncate font-medium hover:underline underline-offset-2"
                            style={{ color: colorForKey(titles, r.player_name) }}
                          >
                            {r.player_name}
                          </Link>
                        </div>
                        <div className="flex items-center gap-2 text-xs text-muted-foreground min-w-0">
                          {leaderRoute ? (
                            <Link
                              to="/leaders/$origin/$slug"
                              params={{ origin: leaderRoute.origin, slug: leaderRoute.slug }}
                              className="truncate hover:text-sand"
                            >
                              {r.leader_name}
                            </Link>
                          ) : (
                            <span className="truncate">{r.leader_name ?? "—"}</span>
                          )}
                        </div>
                        <ResourcePips spice={r.spice} solaris={r.solaris} water={r.water} />
                      </div>

                      <div className="flex flex-col items-end gap-1">
                        <div className="flex items-center gap-1">
                          {alliancesHeldBy(r).map((f) => (
                            <img
                              key={f.key}
                              src={f.token}
                              alt=""
                              aria-hidden
                              title={`${f.label} alliance`}
                              className="size-4 shrink-0 rounded-full"
                              style={{ boxShadow: `0 0 6px ${f.accent}66` }}
                            />
                          ))}
                          {r.has_swordmaster !== null && r.has_swordmaster !== undefined && (
                            <AgentSilhouettes count={r.has_swordmaster ? 3 : 2} hex={hex} />
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          {r.turn_order !== null && r.turn_order !== undefined && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded-full border border-border/60 text-muted-foreground">
                              Seat {r.turn_order}
                            </span>
                          )}
                          <span className="size-11 rounded-full border-2 border-sand/70 bg-sand/10 flex items-center justify-center font-display text-sand text-xl tabular-nums">
                            {r.points}
                          </span>
                        </div>
                      </div>

                    </div>
                    {game.is_league && (
                      <div className="mt-2 grid grid-cols-1 gap-2 text-[11px] tabular-nums">
                        <EloTrack
                          label={league.season ? `League S${league.season}` : "League"}
                          delta={league.deltas[key] ?? null}
                          total={league.totals[key] ?? null}
                          rankBefore={league.ranks[key]?.rank_before}
                          rankAfter={league.ranks[key]?.rank_after}
                        />
                      </div>
                    )}
                    {(!game.is_league || showAllTracks) && (
                    <div className="mt-2 grid grid-cols-3 gap-2 text-[11px] tabular-nums">
                      <EloTrack label="All" delta={r.elo_delta_overall} total={t?.overall ?? null} />
                      <EloTrack label={versionShort(game.game_version)} delta={r.elo_delta} total={t?.version ?? null} />
                      <EloTrack label="All VP" delta={vpDelta ?? null} total={t?.vp ?? null} />
                    </div>
                    )}
                    <InfluenceEfficiencyBadges
                      player={r as unknown as TelemetryPlayer}
                      all={game.game_results as unknown as TelemetryPlayer[]}
                    />

                  </div>
                );
              })}
            </div>
          </Card>

          {game.game_results.some(
            (r) =>
              r.emperor_level !== null ||
              r.spacing_guild_level !== null ||
              r.bene_gesserit_level !== null ||
              r.fremen_level !== null,
          ) || canEdit ? (
            <FactionInfluenceTrackBoard
              players={slotSorted}
              canEdit={canEdit}
              onUpdateInfluence={saveInfluence}
            />
          ) : null}
          </div>


          <div className="w-full md:w-64 space-y-3">
            <ScoringScreenshotCard
              imageUrl={game.image_url}
              signedImg={signedImg}
              imgLoading={imgLoading}
              onOpen={openImage}
            />
            <VerificationCard
              game={game}
              displayId={displayId}
              canEdit={canEdit}
              isMatchStaff={isMatchStaff}
              startRequest={verificationStart}
              onSaved={() => setReloadKey((k) => k + 1)}
            />
          </div>

        </div>

        <div className="mt-6 flex justify-end">
          <ConflictCard title={game.conflict_title} endRound={game.end_round} />
        </div>

        <MatchHistoryLog gameId={game.id} reloadKey={reloadKey} />
        </>)}

      </div>
    </div>
  );
}

function SpoilerRoster({ players }: { players: ResultRow[] }) {
  return (
    <Card className="p-4 border-border/60 bg-card/70">
      <h2 className="font-display text-lg mb-3">Players</h2>
      <ul className="grid gap-2 sm:grid-cols-2">
        {players.map((p, i) => (
          <li key={i} className="flex items-center gap-2 rounded border border-border/60 px-3 py-2">
            <span className="size-2.5 rounded-full" style={{ backgroundColor: colorHex(p.player_color) }} />
            <span className="font-medium">{p.player_name}</span>
            <span className="text-muted-foreground text-sm truncate">{p.leader_name ?? "Unknown leader"}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

type AuditRow = {
  id: string;
  actor_name: string | null;
  actor_user_id: string | null;
  source: string;
  action: string;
  entity: string;
  entity_label: string | null;
  changes: Record<string, unknown> | null;
  created_at: string;
};

const FIELD_LABELS: Record<string, string> = {
  placement: "placement",
  player_name: "player name",
  leader_name: "leader",
  points: "points",
  spice: "spice",
  solaris: "solaris",
  water: "water",
  is_leaver: "leaver",
  player_color: "colour",
  player_slot: "slot",
  turn_order: "turn order",
  has_first_player: "first player",
  has_high_council: "High Council",
  has_swordmaster: "Swordmaster",
  emperor_level: "Emperor influence",
  emperor_alliance: "Emperor alliance",
  spacing_guild_level: "Spacing Guild influence",
  spacing_guild_alliance: "Spacing Guild alliance",
  bene_gesserit_level: "Bene Gesserit influence",
  bene_gesserit_alliance: "Bene Gesserit alliance",
  fremen_level: "Fremen influence",
  fremen_alliance: "Fremen alliance",
  ai_scan_status: "review status",
  ai_scan_summary: "scan summary",
  conflict_title: "conflict",
  end_round: "end round",
  board_version: "board",
  has_rise_of_ix: "Rise of Ix",
  has_epic_mode: "Epic mode",
  has_immortality: "Immortality",
  has_base_leaders: "Base leaders",
  image_url: "scoring screenshot",
  tournament_num: "tournament",
  elo_delta: "Elo change",
  elo_delta_overall: "overall Elo change",
};

function fmtValue(v: unknown): string {
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v === "boolean") return v ? "yes" : "no";
  const s = String(v);
  return s.length > 40 ? `${s.slice(0, 40)}…` : s;
}

function sourceLabel(source: string): { text: string; cls: string } {
  switch (source) {
    case "upload":
      return { text: "Upload", cls: "border-sand/40 text-sand" };
    case "manual":
      return { text: "Manual edit", cls: "border-teal/40 text-teal" };
    default:
      return { text: "Database / automation", cls: "border-border/60 text-muted-foreground" };
  }
}

function MatchHistoryLog({ gameId, reloadKey }: { gameId: string; reloadKey: number }) {
  const [rows, setRows] = useState<AuditRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      const { data } = await supabase
        .from("match_audit_log")
        .select("id, actor_name, actor_user_id, source, action, entity, entity_label, changes, created_at")
        .eq("game_id", gameId)
        .order("created_at", { ascending: false })
        .limit(200);
      if (cancelled) return;
      setRows((data as AuditRow[]) ?? []);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [gameId, reloadKey]);

  if (loading) return null;

  const visible = showAll ? rows : rows.slice(0, 10);

  return (
    <Card className="mt-6 p-4 border-border/60 bg-card/70">
      <div className="flex items-center gap-2 mb-3">
        <History className="size-4 text-sand" />
        <h2 className="font-display text-lg">Change log</h2>
        <span className="text-xs text-muted-foreground">{rows.length} entries</span>
      </div>
      {rows.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          No recorded changes yet. Future edits to this match will be logged here.
        </p>
      ) : (
        <div className="space-y-2">
          {visible.map((r) => {
            const src = sourceLabel(r.source);
            const entries = Object.entries(r.changes ?? {});
            return (
              <div
                key={r.id}
                className="rounded border border-border/40 bg-background/40 px-3 py-2 text-xs"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`px-1.5 py-0.5 rounded border ${src.cls}`}>{src.text}</span>
                  <span className="font-medium">
                    {r.action === "created"
                      ? "Match recorded"
                      : r.action === "player_added"
                        ? `Player added: ${r.entity_label}`
                        : r.action === "player_removed"
                          ? `Player removed: ${r.entity_label}`
                          : r.entity === "player"
                            ? `Updated ${r.entity_label}`
                            : "Updated match"}
                  </span>
                  <span className="text-muted-foreground">
                    by {r.actor_name ?? (r.actor_user_id ? "a signed-in user" : "system")}
                  </span>
                  <span className="text-muted-foreground ml-auto" title={new Date(r.created_at).toLocaleString()}>
                    {new Date(r.created_at).toLocaleString()}
                  </span>
                </div>
                {entries.length > 0 && r.action === "updated" && (
                  <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-muted-foreground">
                    {entries.map(([field, val]) => {
                      const v = val as { from?: unknown; to?: unknown };
                      return (
                        <span key={field}>
                          <span className="text-foreground/80">{FIELD_LABELS[field] ?? field}</span>:{" "}
                          {fmtValue(v?.from)} → <span className="text-sand">{fmtValue(v?.to)}</span>
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
          {rows.length > visible.length && (
            <button
              onClick={() => setShowAll(true)}
              className="text-xs text-sand hover:underline underline-offset-2"
            >
              Show all {rows.length} entries
            </button>
          )}
        </div>
      )}
    </Card>
  );
}

function PlacementBadge({ placement }: { placement: number }) {
  const styles: Record<number, { bg: string; icon: React.ReactNode }> = {
    1: { bg: "bg-yellow-500/20 text-yellow-300 border-yellow-500/50", icon: <Trophy className="size-3" /> },
    2: { bg: "bg-zinc-400/20 text-zinc-200 border-zinc-400/50", icon: <Medal className="size-3" /> },
    3: { bg: "bg-orange-600/20 text-orange-300 border-orange-600/50", icon: <Award className="size-3" /> },
  };
  const s = styles[placement] ?? { bg: "bg-secondary/60 text-secondary-foreground border-border/60", icon: null };
  return (
    <span className={`inline-flex items-center gap-1 border rounded-md px-2 py-1 font-display text-sm w-14 justify-center ${s.bg}`}>
      {s.icon}
      {placement}
    </span>
  );
}

function versionShort(v: "base" | "ix" | "uprising"): string {
  return v === "base" ? "BA" : v === "ix" ? "IX" : "UP";
}

function fmtDelta(n: number | null | undefined): string | null {
  if (n === null || n === undefined || Number.isNaN(Number(n))) return null;
  const v = Number(n);
  return `${v > 0 ? "+" : ""}${v.toFixed(1)}`;
}

function EloTrack({
  label,
  delta,
  total,
  rankBefore,
  rankAfter,
}: {
  label: string;
  delta: number | null | undefined;
  total: number | null | undefined;
  rankBefore?: number | null;
  rankAfter?: number | null;
}) {
  const d = fmtDelta(delta);
  const tone = delta === null || delta === undefined
    ? "text-muted-foreground"
    : Number(delta) > 0
      ? "text-emerald-400"
      : Number(delta) < 0
        ? "text-red-400"
        : "text-muted-foreground";
  return (
    <Link
      to="/leaderboard"
      className="rounded border border-border/40 bg-background/40 px-2 py-1 hover:border-sand/60 hover:bg-sand/5 transition-colors"
      title="View leaderboard"
    >
      <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</div>
      <div className="flex items-baseline gap-1">
        <span className="font-display text-sand text-sm">
          {total !== null && total !== undefined ? Math.round(Number(total)) : "—"}
        </span>
        {d && <span className={`text-[11px] ${tone}`}>({d})</span>}
      </div>
      {rankAfter != null && <LeagueRankMovement rankBefore={rankBefore} rankAfter={rankAfter} className="mt-1" />}
    </Link>
  );
}

function relativeTime(d: Date): string {
  const diff = Date.now() - d.getTime();
  const s = Math.floor(diff / 1000);
  if (s < 60) return "just now";
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const days = Math.floor(h / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months}mo ago`;
  return `${Math.floor(months / 12)}y ago`;
}

// keep notFound import usage happy for tree-shaking check
void notFound;

/** Popover explaining the two influence efficiency metrics. */
function InfluenceMetricInfo() {
  return (
    <Popover>
      <PopoverTrigger
        aria-label="Influence metric guide"
        className="text-muted-foreground hover:text-sand transition-colors"
      >
        <Info className="size-4" />
      </PopoverTrigger>
      <PopoverContent className="w-80 text-xs leading-relaxed space-y-2">
        <div className="font-display text-sm text-sand">Influence Metric Guide</div>
        <p>
          <span className="font-medium text-foreground">VP/Bump (Yield Efficiency):</span>{" "}
          Measures direct point return per track bump spent. Benchmark target is{" "}
          <span className="tabular-nums">0.500</span> (1 VP per 2 bumps). Dataset average is{" "}
          <span className="tabular-nums">0.367</span>.
        </p>
        <p>
          <span className="font-medium text-foreground">Bump Productive % (Allocation Quality):</span>{" "}
          Percentage of bumps spent that generated VPs or provided necessary 1-step defensive
          protection for Alliance tokens. Lower percentages indicate bumps stranded at Levels 1, 3,
          or lost/over-defended Alliance tracks.
        </p>
      </PopoverContent>
    </Popover>
  );
}

/** Per-player VP/Bump and Bump Productive % badges. */
function InfluenceEfficiencyBadges({
  player,
  all,
}: {
  player: TelemetryPlayer;
  all: TelemetryPlayer[];
}) {
  const eff = influenceEfficiency(player, all);
  if (eff.vpPerBump === null || eff.productivePct === null) return null;
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] tabular-nums">
      <span
        className="px-2 py-0.5 rounded-full border border-border/60 bg-background/40"
        title={`${eff.factionVp} faction VP over ${eff.totalBumps} bumps`}
      >
        <span className="text-muted-foreground mr-1">VP/Bump</span>
        {eff.vpPerBump.toFixed(3)}
        <span className="text-muted-foreground ml-1">
          ({eff.factionVp} VP / {eff.totalBumps} bumps)
        </span>
      </span>

      <span className="px-2 py-0.5 rounded-full border border-border/60 bg-background/40">
        <span className="text-muted-foreground mr-1">Bump Productive</span>
        {eff.productivePct.toFixed(1)}%
      </span>
    </div>
  );
}


function ResourcePips({
  spice,
  solaris,
  water,
}: {
  spice: number | null;
  solaris: number | null;
  water: number | null;
}) {
  const items: Array<[string, string, number | null]> = [
    ["🟠", "Spice", spice],
    ["⚪", "Solaris", solaris],
    ["💧", "Water", water],
  ];
  const shown = items.filter(([, , v]) => v !== null && v !== undefined);
  if (shown.length === 0) return null;
  return (
    <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground tabular-nums">
      {shown.map(([icon, label, v]) => (
        <span key={label} title={label} className="inline-flex items-center gap-1">
          <span aria-hidden>{icon}</span>
          {v}
        </span>
      ))}
    </div>
  );
}

type PlayerForm = {
  player_name: string;
  leader_name: string | null;
  placement: number;
  spice: string;
  solaris: string;
  water: string;
  is_leaver: boolean;
  player_color: string;
  player_slot: string;
  turn_order: string;
  has_first_player: boolean;
  has_high_council: boolean;
  has_swordmaster: boolean;
};

/**
 * Any manual change to a match marks it as "Manually reviewed".
 * A match already confirmed complete ("Manually verified") stays that way.
 */
const manualReviewStatus = (status: string | null | undefined) =>
  status === "Manually verified" ? null : "Manually reviewed";

/**
 * Saves match details. Returns false when the match is locked (already
 * manually verified): the attempt is logged server-side and the match is
 * flagged as "Issue detected" for a moderator to review.
 */
async function saveMatchDetails(args: Record<string, unknown>, successMessage: string): Promise<boolean> {
  const client = supabase as unknown as {
    rpc: (
      fn: string,
      a: Record<string, unknown>,
    ) => PromiseLike<{ data: { locked?: boolean; message?: string } | null; error: { message: string } | null }>;
  };
  const { data, error } = await client.rpc("update_match_details", args);
  if (error) throw new Error(error.message);
  if (data?.locked) {
    toast.warning(
      data.message ?? "This match is manually verified. Your change was logged and flagged for review.",
    );
    return false;
  }
  toast.success(successMessage);
  return true;
}

const numToStr = (n: number | null | undefined) =>
  n === null || n === undefined ? "" : String(n);

function EditMatchDialog({ game, isStaff, onSaved }: { game: GameRow; isStaff: boolean; onSaved: () => void }) {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [endRound, setEndRound] = useState(numToStr(game.end_round));
  const [board, setBoard] = useState<"base" | "uprising">(
    game.board_version === "uprising" ? "uprising" : "base",
  );
  const [ix, setIx] = useState(game.has_rise_of_ix);
  const [immo, setImmo] = useState(game.has_immortality);
  const [epic, setEpic] = useState(game.has_epic_mode);
  const [baseLeaders, setBaseLeaders] = useState(game.has_base_leaders);
  const [conflictTitle, setConflictTitle] = useState(game.conflict_title ?? "");
  const [players, setPlayers] = useState<PlayerForm[]>([]);
  const [editOrder, setEditOrder] = useState<"placement" | "slot" | "turn">("placement");
  const orderedIndexes = players
    .map((_, i) => i)
    .sort((a, b) => {
      const pa = players[a]!;
      const pb = players[b]!;
      const num = (v: string) => (v.trim() === "" ? 99 : Number(v));
      if (editOrder === "slot") return num(pa.player_slot) - num(pb.player_slot);
      if (editOrder === "turn") return num(pa.turn_order) - num(pb.turn_order);
      return pa.placement - pb.placement;
    });

  const reset = useCallback(() => {
    setEndRound(numToStr(game.end_round));
    setBoard(game.board_version === "uprising" ? "uprising" : "base");
    setIx(game.has_rise_of_ix);
    setImmo(game.has_immortality);
    setEpic(game.has_epic_mode);
    setBaseLeaders(game.has_base_leaders);
    setConflictTitle(game.conflict_title ?? "");
    setPlayers(
      [...game.game_results]
        .sort((a, b) => a.placement - b.placement)
        .map((r) => ({
          player_name: r.player_name,
          leader_name: r.leader_name,
          placement: r.placement,
          spice: numToStr(r.spice),
          solaris: numToStr(r.solaris),
          water: numToStr(r.water),
          is_leaver: r.is_leaver ?? false,
          player_color: r.player_color ?? "",
          player_slot: numToStr(r.player_slot),
          turn_order: numToStr(r.turn_order),
          has_first_player: r.has_first_player ?? false,
          has_high_council: r.has_high_council ?? false,
          has_swordmaster: r.has_swordmaster ?? false,
        })),
    );
  }, [game]);

  useEffect(() => { reset(); }, [reset]);

  const setPlayer = (i: number, patch: Partial<PlayerForm>) =>
    setPlayers((ps) => ps.map((p, idx) => (idx === i ? { ...p, ...patch } : p)));

  const save = async () => {
    setSaving(true);
    try {
      await saveMatchDetails(
        {
          p_game_id: game.id,
          p_end_round: endRound.trim() === "" ? null : Number(endRound),
          p_board_version: board,
          p_has_rise_of_ix: ix,
          p_has_epic_mode: epic,
          p_has_immortality: immo,
          p_has_base_leaders: baseLeaders,
          p_conflict_title: conflictTitle.trim() === "" ? null : conflictTitle.trim(),
          p_ai_scan_status: manualReviewStatus(game.ai_scan_status),
          p_players: players.map((p) => ({
            player_name: p.player_name,
            ...(isStaff && p.leader_name ? { leader_name: p.leader_name } : {}),
            spice: p.spice.trim() === "" ? null : Number(p.spice),
            solaris: p.solaris.trim() === "" ? null : Number(p.solaris),
            water: p.water.trim() === "" ? null : Number(p.water),
            is_leaver: p.is_leaver,
            player_color: p.player_color || null,
            player_slot: p.player_slot.trim() === "" ? null : Number(p.player_slot),
            turn_order: p.turn_order.trim() === "" ? null : Number(p.turn_order),
            has_first_player: p.has_first_player,
            has_high_council: p.has_high_council,
            has_swordmaster: p.has_swordmaster,
          })),
        },
        "Match details updated!",
      );
      setOpen(false);
      onSaved();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save match details");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (o) reset(); }}>
      <DialogTrigger asChild>
        <Button variant="outline">
          <Pencil className="size-4" /> Edit match details
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-display">Edit match details</DialogTitle>
        </DialogHeader>

        <div className="space-y-5">
          <section className="space-y-3">
            <h3 className="text-sm font-medium text-muted-foreground uppercase tracking-wider">
              Match settings
            </h3>
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <Label className="text-xs">End round (optional)</Label>
                <Input
                  type="number"
                  min={1}
                  max={10}
                  value={endRound}
                  onChange={(e) => setEndRound(e.target.value)}
                  placeholder="—"
                />
              </div>
              <div>
                <Label className="text-xs">Board version</Label>
                <select
                  value={board}
                  onChange={(e) => setBoard(e.target.value === "uprising" ? "uprising" : "base")}
                  className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="base">Base</option>
                  <option value="uprising">Uprising</option>
                </select>
              </div>
            </div>
            <div>
              <Label className="text-xs">Conflict title</Label>
              <Input
                value={conflictTitle}
                onChange={(e) => setConflictTitle(e.target.value)}
                placeholder="e.g. Battle for Imperial Basin"
              />
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <ToggleRow label="Rise of Ix" checked={ix} onChange={setIx} />
              <ToggleRow label="Immortality" checked={immo} onChange={setImmo} />
              <ToggleRow label="Epic Mode" checked={epic} onChange={setEpic} />
              <ToggleRow label="Base Leaders" checked={baseLeaders} onChange={setBaseLeaders} />
            </div>
          </section>

          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-medium text-muted-foreground uppercase tracking-wider">
                Players
              </h3>
              <div className="flex items-center gap-1 text-xs">
                <span className="text-muted-foreground mr-1">Order by</span>
                {([
                  { k: "placement" as const, label: "Placement" },
                  { k: "slot" as const, label: "Player slot" },
                  { k: "turn" as const, label: "Turn order" },
                ]).map((o) => (
                  <button
                    key={o.k}
                    type="button"
                    onClick={() => setEditOrder(o.k)}
                    className={`px-2 py-1 rounded border ${
                      editOrder === o.k
                        ? "border-sand/60 bg-sand/15 text-sand"
                        : "border-border/50 text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {o.label}
                  </button>
                ))}
              </div>
            </div>
            {orderedIndexes.map((i) => {
              const p = players[i];
              if (!p) return null;
              const hex = colorHex(p.player_color);
              return (
              <div
                key={p.player_name + i}
                className="rounded-md border border-border/50 border-l-4 p-3 space-y-3 bg-background/40"
                style={{ borderLeftColor: hex }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0 flex items-center gap-2">
                    <span
                      className="size-5 rounded-full border border-border/60 shrink-0"
                      style={{ backgroundColor: hex }}
                      title={p.player_color || "No colour set"}
                    />
                    <div className="min-w-0">
                      <div className="font-medium truncate">
                        {p.placement}. {p.player_name}
                        <span className="ml-2 text-xs text-muted-foreground">
                          {p.player_color || "no colour"}
                          {p.player_slot ? ` · slot ${p.player_slot}` : ""}
                          {p.turn_order ? ` · turn ${p.turn_order}` : ""}
                        </span>
                      </div>
                      {isStaff ? (
                        <select
                          aria-label={`Leader for ${p.player_name}`}
                          value={p.leader_name ?? ""}
                          onChange={(e) => setPlayer(i, { leader_name: e.target.value })}
                          className="mt-1 h-8 rounded-md border border-input bg-background px-2 text-xs"
                        >
                          {p.leader_name && !(CANONICAL_LEADERS as readonly string[]).includes(p.leader_name) && (
                            <option value={p.leader_name}>{p.leader_name}</option>
                          )}
                          {CANONICAL_LEADERS.map((l) => <option key={l} value={l}>{l}</option>)}
                        </select>
                      ) : (
                        <div className="text-xs text-muted-foreground truncate">{p.leader_name ?? "—"}</div>
                      )}
                    </div>
                  </div>
                  <ToggleRow
                    label="Mark as leaver"
                    checked={p.is_leaver}
                    onChange={(v) => setPlayer(i, { is_leaver: v })}
                  />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <Label className="text-xs">🟠 Spice</Label>
                    <Input
                      type="number"
                      min={0}
                      value={p.spice}
                      onChange={(e) => setPlayer(i, { spice: e.target.value })}
                      placeholder="—"
                    />
                  </div>
                  <div>
                    <Label className="text-xs">⚪ Solaris</Label>
                    <Input
                      type="number"
                      min={0}
                      value={p.solaris}
                      onChange={(e) => setPlayer(i, { solaris: e.target.value })}
                      placeholder="—"
                    />
                  </div>
                  <div>
                    <Label className="text-xs">💧 Water</Label>
                    <Input
                      type="number"
                      min={0}
                      value={p.water}
                      onChange={(e) => setPlayer(i, { water: e.target.value })}
                      placeholder="—"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div>
                    <Label className="text-xs">Colour</Label>
                    <select
                      value={p.player_color}
                      onChange={(e) => setPlayer(i, { player_color: e.target.value })}
                      className="w-full h-9 rounded-md border border-input bg-background px-2 text-sm"
                    >
                      <option value="">—</option>
                      <option value="Green">Green</option>
                      <option value="Yellow">Yellow</option>
                      <option value="Red">Red</option>
                      <option value="Blue">Blue</option>
                    </select>
                  </div>
                  <div>
                    <Label className="text-xs">Slot</Label>
                    <Input
                      type="number"
                      min={1}
                      max={4}
                      value={p.player_slot}
                      onChange={(e) => setPlayer(i, { player_slot: e.target.value })}
                      placeholder="—"
                    />
                  </div>
                  <div>
                    <Label className="text-xs">Turn order</Label>
                    <Input
                      type="number"
                      min={1}
                      max={4}
                      value={p.turn_order}
                      onChange={(e) => setPlayer(i, { turn_order: e.target.value })}
                      placeholder="—"
                    />
                  </div>
                </div>
                <div className="grid sm:grid-cols-3 gap-2">
                  <ToggleRow
                    label="First player"
                    checked={p.has_first_player}
                    onChange={(v) => setPlayer(i, { has_first_player: v })}
                  />
                  <ToggleRow
                    label="High Council"
                    checked={p.has_high_council}
                    onChange={(v) => setPlayer(i, { has_high_council: v })}
                  />
                  <ToggleRow
                    label="Swordmaster"
                    checked={p.has_swordmaster}
                    onChange={(v) => setPlayer(i, { has_swordmaster: v })}
                  />
                </div>
              </div>
              );
            })}
          </section>

          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button onClick={save} disabled={saving}>
              {saving && <Loader2 className="size-4 animate-spin" />} Save changes
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ToggleRow({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex items-center gap-2 text-sm cursor-pointer">
      <Switch checked={checked} onCheckedChange={onChange} />
      <span>{label}</span>
    </label>
  );
}

function AgentSilhouettes({ count, hex }: { count: number; hex: string }) {
  return (
    <span className="flex items-center gap-1" title={`${count} agents`}>
      {Array.from({ length: count }).map((_, i) => (
        <span
          key={i}
          className="block size-2.5 rounded-t-full rounded-b-sm"
          style={{ backgroundColor: hex, opacity: 0.85 }}
        />
      ))}
    </span>
  );
}

/** Section A — Landsraad bar: High Council seats + Swordmaster recruits. */
function LandsraadBar({ players }: { players: ResultRow[] }) {
  const councilKnown = players.some((p) => p.has_high_council !== null && p.has_high_council !== undefined);
  const swordKnown = players.some((p) => p.has_swordmaster !== null && p.has_swordmaster !== undefined);
  const council = players.filter((p) => p.has_high_council);
  const sword = players.filter((p) => p.has_swordmaster);
  if (council.length === 0 && sword.length === 0) return null;
  return (
    <Card className="mb-6 p-4 border-border/60 bg-card/70">
      <div className="grid gap-4 md:grid-cols-[1fr_auto] md:items-center">
        {councilKnown && council.length > 0 && (
          <div>
            <h2 className="font-display text-sm uppercase tracking-wider text-muted-foreground mb-2">
              High Council
            </h2>
            <div className="flex flex-wrap gap-3">
              {council.map((p, i) => (
                <div key={i} className="flex items-center gap-2">
                  <span
                    className="size-9 rounded-full flex items-center justify-center text-[10px] font-display"
                    style={{ backgroundColor: colorHex(p.player_color), color: "#0b0b0b" }}
                  >
                    {i + 1}
                  </span>
                  <span className="text-xs text-muted-foreground max-w-[9rem] truncate">
                    {p.player_name}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
        {swordKnown && sword.length > 0 && (
          <div className="md:border-l md:border-border/50 md:pl-4">
            <h2 className="font-display text-sm uppercase tracking-wider text-muted-foreground mb-2">
              Swordmaster
            </h2>
            <div className="flex flex-wrap gap-3">
              {sword.map((p, i) => (
                <div key={i} className="flex items-center gap-1.5 text-xs">
                  <ShieldCheck className="size-4" style={{ color: colorHex(p.player_color) }} />
                  <span className="max-w-[9rem] truncate">{p.player_name}</span>
                  
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </Card>
  );
}


/** Section C — conflict banner + end round. */
function ConflictCard({
  title,
  endRound,
}: {
  title: string | null;
  endRound: number | null;
}) {
  if (!title && (endRound === null || endRound === undefined)) return null;
  return (
    <Card className="p-4 border-border/60 bg-card/70 w-full md:w-[26rem]">
      <h2 className="font-display text-lg leading-tight">{title ?? "Conflict"}</h2>
      {endRound !== null && endRound !== undefined && (
        <div className="text-xs text-muted-foreground mt-1">Round {endRound} of 10</div>
      )}
    </Card>
  );
}

const R2_MATCH_BASE = "https://pub-6fb62f34a2e3491fa0c7c71cc9a969fd.r2.dev/matches";

/** Public R2 URL for a match's processed content-area screenshot. */
const NO_ENDBOARD_MSG = "No endboard screenshot yet — please upload the endboard screenshot first.";

/** Probe whether an endboard screenshot exists (processed or raw). null = still checking. */
function useHasEndboard(id: string, reloadKey: unknown): boolean | null {
  const [has, setHas] = useState<boolean | null>(null);
  useEffect(() => {
    let cancelled = false;
    if (!id) return;
    const probe = (url: string) =>
      new Promise<boolean>((res) => {
        const img = new Image();
        img.onload = () => res(true);
        img.onerror = () => res(false);
        img.src = `${url}?t=${Date.now()}`;
      });
    void (async () => {
      const ok = (await probe(r2ContentAreaUrl(id))) || (await probe(r2EndboardRawUrl(id)));
      if (!cancelled) setHas(ok);
    })();
    return () => {
      cancelled = true;
    };
  }, [id, reloadKey]);
  return has;
}

function r2ContentAreaUrl(id: string): string {
  return `${R2_MATCH_BASE}/${id}/${id}-content-area.png`;
}

/** Public R2 URL for the raw endboard screenshot uploaded by a player. */
function r2EndboardRawUrl(id: string): string {
  return `${R2_MATCH_BASE}/${id}/${id}-endboard-raw.png`;
}

/** Storage path (bucket-relative) for the raw endboard screenshot. */
function endboardPathFor(id: string): string {
  return `matches/${id}/${id}-endboard-raw.png`;
}

/** AWS Lambda function URL that extracts board telemetry from an endboard image. */
const TELEMETRY_LAMBDA_URL =
  "https://kduk2xkwx4snu7iwjm5lvwrgxi0sevgl.lambda-url.eu-north-1.on.aws/";


/** The original post-game scoring screenshot uploaded on submission. */
function ScoringScreenshotCard({
  imageUrl,
  signedImg,
  imgLoading,
  onOpen,
}: {
  imageUrl: string | null;
  signedImg: string | null;
  imgLoading: boolean;
  onOpen: () => Promise<void> | void;
}) {
  if (!imageUrl) return null;
  return (
    <Card className="p-3 border-border/60 bg-card/70">
      <h2 className="font-display text-sm mb-2 text-muted-foreground">Scoring screenshot</h2>
      <Dialog onOpenChange={(o) => { if (o) void onOpen(); }}>
        <DialogTrigger asChild>
          <button className="relative group w-full aspect-video rounded overflow-hidden border border-border/50 bg-background/40 flex items-center justify-center">
            {signedImg ? (
              <SupabaseImage
                bucket="match-screenshots"
                src={signedImg}
                fallbackSrc={/^https?:\/\//i.test(imageUrl) ? undefined : unsignedSignUrl("match-screenshots", imageUrl)}
                alt="Scoring screenshot preview"
                className="w-full h-full object-cover"
              />
            ) : (
              <span className="text-xs text-muted-foreground">
                {imgLoading ? <Loader2 className="size-4 animate-spin" /> : "No screenshot"}
              </span>
            )}
            <span className="absolute inset-0 flex items-center justify-center bg-background/60 opacity-0 group-hover:opacity-100 transition-opacity">
              <Maximize2 className="size-5 text-sand" />
            </span>
          </button>
        </DialogTrigger>
        <DialogContent className="max-w-4xl p-2 bg-background/95 backdrop-blur-md">
          {signedImg ? (
            <SupabaseImage
              bucket="match-screenshots"
              src={signedImg}
              fallbackSrc={/^https?:\/\//i.test(imageUrl) ? undefined : unsignedSignUrl("match-screenshots", imageUrl)}
              alt="Scoring screenshot"
              className="w-full h-auto rounded max-h-[85vh] object-contain"
            />
          ) : (
            <div className="flex items-center justify-center h-64 text-muted-foreground">
              <Loader2 className="size-6 animate-spin" />
            </div>
          )}
        </DialogContent>
      </Dialog>
    </Card>
  );
}

/**
 * Endboard telemetry screenshot: thumbnail card that opens the side-by-side
 * verification modal (interactive board telemetry left, screenshot right) and
 * lets authorised editors upload/replace the endboard capture.
 */
function VerificationCard({
  game,
  displayId,
  canEdit,
  isMatchStaff,
  startRequest,
  onSaved,
}: {
  game: GameRow;
  displayId: string;
  canEdit: boolean;
  isMatchStaff: boolean;
  startRequest: number;
  onSaved: () => void;
}) {
  const contentUrl = r2ContentAreaUrl(displayId);
  const rawUrl = r2EndboardRawUrl(displayId);
  const [bust, setBust] = useState(0);
  const [src, setSrc] = useState<string>(contentUrl);
  const suffix = bust ? `${src.includes("?") ? "&" : "?"}v=${bust}` : "";
  const [broken, setBroken] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [players, setPlayers] = useState<TelemetryPlayer[]>(game.game_results);
  const [saving, setSaving] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const awaitingScanResult = useRef(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragActive, setDragActive] = useState(false);
  const dragDepth = useRef(0);

  useEffect(() => {
    setSrc(contentUrl);
    setBroken(false);
  }, [contentUrl]);


  useEffect(() => {
    setPlayers(game.game_results);
  }, [game.game_results]);

  // "Start verification": open the check window, or the file picker when there is no screenshot yet.
  useEffect(() => {
    if (startRequest <= 0) return;
    if (!broken) setDialogOpen(true);
    else if (canEdit) fileInputRef.current?.click();
    else toast.info(NO_ENDBOARD_MSG);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startRequest]);

  // Once refreshed data lands after a scan, jump straight into review when needed.
  useEffect(() => {
    if (!awaitingScanResult.current) return;
    awaitingScanResult.current = false;
    if (game.ai_scan_status === "Issue detected") {
      toast.success("Analysis complete — a few things need a quick check");
      setDialogOpen(true);
    } else {
      toast.success("Analysis complete — everything looks good!");
    }
  }, [game]);

  const handleError = () => {
    if (src.startsWith(contentUrl)) {
      setSrc(rawUrl);
      return;
    }
    setBroken(true);
  };

  const handleUpload = async (file: File | null | undefined) => {
    if (!file || !canEdit || uploading || scanning) return;
    setUploading(true);
    setScanning(false);
    const { backupEndboard, restoreEndboard } = await import("@/lib/endboard-promote.functions");
    let backup: string | null = null;
    let uploaded = false;
    try {
      // 1. Keep the current screenshot (if any) as -raw-oldN.
      const b = await backupEndboard({ data: { matchId: displayId } }).catch(() => null);
      backup = b?.backup ?? null;
      // 2. Upload the new screenshot to the normal raw file the bot reads.
      const rawKey = `matches/${displayId}/${displayId}-endboard-raw.png`;
      const rawUrl = `${R2_MATCH_BASE}/${displayId}/${displayId}-endboard-raw.png`;
      await uploadToR2("match-screenshots", rawKey, file.type || "image/png", file);
      uploaded = true;
      toast.success("Screenshot uploaded — analyzing…");

      setUploading(false);
      setScanning(true);

      await new Promise((resolve) => setTimeout(resolve, 2000));

      const scanResponse = await fetch(TELEMETRY_LAMBDA_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ match_id: displayId, image_url: rawUrl }),
      });
      const result = (await scanResponse.json().catch(() => null)) as Record<string, unknown> | null;
      const gateErrors = result?.["gate_errors"] ?? result?.["gateErrors"] ?? result?.["errors"];
      const rejected =
        !scanResponse.ok ||
        !result ||
        result["success"] === false ||
        (Array.isArray(gateErrors) && gateErrors.length > 0);
      if (rejected) {
        // 3. Rejected: remove the new file and put the old one back.
        await restoreEndboard({ data: { matchId: displayId, backup } }).catch(() => null);
        toast.error("This screenshot doesn't match this game — nothing was changed.");
        return;
      }

      setBroken(false);
      setSrc(`${r2ContentAreaUrl(displayId)}?t=${Date.now()}`);
      setBust(Date.now());
      awaitingScanResult.current = true;
      onSaved();
    } catch {
      awaitingScanResult.current = false;
      if (uploaded || backup) await restoreEndboard({ data: { matchId: displayId, backup } }).catch(() => null);
      toast.error("Couldn't process the screenshot — nothing was changed. Please try again.");
    } finally {
      setUploading(false);
      setScanning(false);
    }
  };

  // Paste-from-clipboard support, same as the match results upload page.
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      if (!canEdit) return;
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const it of items) {
        if (it.kind === "file" && it.type.startsWith("image/")) {
          const f = it.getAsFile();
          if (f) {
            e.preventDefault();
            void handleUpload(f);
            return;
          }
        }
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canEdit, game.id]);

  const finishReview = async () => {
    const status = isMatchStaff ? "Manually verified" : manualReviewStatus(game.ai_scan_status);
    setSaving(true);
    try {
      await saveMatchDetails(
        {
          p_game_id: game.id,
          p_end_round: game.end_round,
          p_board_version: game.board_version,
          p_has_rise_of_ix: game.has_rise_of_ix,
          p_has_epic_mode: game.has_epic_mode,
          p_has_immortality: game.has_immortality,
          p_has_base_leaders: game.has_base_leaders,
          p_conflict_title: game.conflict_title,
          p_ai_scan_status: status,
          p_players: players.map(telemetryPayload),
        },
        isMatchStaff ? "Match marked as manually verified" : "Manual review finished",
      );
      setDialogOpen(false);
      onSaved();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save");
    } finally {
      setSaving(false);
    }
  };


  const persist = async (next: TelemetryPlayer[], message: string) => {
    if (broken) {
      toast.error(NO_ENDBOARD_MSG);
      return;
    }
    setPlayers(next);
    setSaving(true);
    try {
      await saveMatchDetails(
        {
          p_game_id: game.id,
          p_end_round: game.end_round,
          p_board_version: game.board_version,
          p_has_rise_of_ix: game.has_rise_of_ix,
          p_has_epic_mode: game.has_epic_mode,
          p_has_immortality: game.has_immortality,
          p_has_base_leaders: game.has_base_leaders,
          p_conflict_title: game.conflict_title,
          p_ai_scan_status: manualReviewStatus(game.ai_scan_status),
          p_players: next.map(telemetryPayload),
        },
        message,
      );
      onSaved();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save telemetry");
      setPlayers(game.game_results);
    } finally {
      setSaving(false);
    }
  };

  const slotOrdered = [...players].sort(
    (a, b) => (a.player_slot ?? a.placement) - (b.player_slot ?? b.placement),
  );
  const wurmAssigned = players.some((p) => p.has_first_player);

  // Guided zoom: bring the matching editor section, including the exact faction, to the top.
  const [focus, setFocus] = useState<
    { kind: "slot"; slot: number } | { kind: "faction"; faction: FactionKey } | { kind: "hc" } | null
  >(null);
  const stickyRef = useRef<HTMLDivElement>(null);
  const leftPaneRef = useRef<HTMLDivElement>(null);
  const onGuidedStep = (step: GuidedStepFocus) => setFocus(step);
  useEffect(() => {
    if (!focus) return;
    const pane = leftPaneRef.current;
    if (!pane) return;
    pane.style.scrollMarginTop = `${(stickyRef.current?.offsetHeight ?? 0) + 8}px`;
    pane.scrollIntoView({ block: "start", behavior: "smooth" });
  }, [focus]);

  const setFirstPlayer = (slot: number | null) => {
    if (!canEdit || !slot) return;
    void persist(applyFirstPlayer(players, slot, game.end_round), "First player updated");
  };

  const toggleSeat = (seat: number) => {
    if (!canEdit) return;
    const target = players.find((p) => (p.turn_order ?? 0) === seat);
    if (!target) return;
    const next = players.map((p) =>
      p.player_name === target.player_name ? { ...p, has_high_council: !p.has_high_council } : p,
    );
    void persist(next, target.has_high_council ? "Seat vacated" : "High Council seat taken");
  };

  const toggleSwordmaster = (name: string) => {
    if (!canEdit) return;
    const target = players.find((p) => p.player_name === name);
    if (!target) return;
    const value = target.has_swordmaster !== true;
    const next = players.map((p) => (p.player_name === name ? { ...p, has_swordmaster: value } : p));
    void persist(next, value ? "Swordmaster recruited" : "Swordmaster removed");
  };

  const setColor = (name: string, color: string) => {
    if (!canEdit) return;
    const next = players.map((p) =>
      p.player_name === name
        ? { ...p, player_color: color }
        : p.player_color?.toLowerCase() === color.toLowerCase()
          ? { ...p, player_color: null }
          : p,
    );
    void persist(next, `Colour set to ${color}`);
  };

  /** Move a player to another slot, swapping with whoever sits there, then re-derive turn order. */
  const setSlot = (name: string, slot: number) => {
    if (!canEdit) return;
    const target = players.find((p) => p.player_name === name);
    if (!target || target.player_slot === slot) return;
    const occupant = players.find((p) => p.player_slot === slot);
    let next = players.map((p) => {
      if (p.player_name === name) return { ...p, player_slot: slot };
      if (occupant && p.player_name === occupant.player_name)
        return { ...p, player_slot: target.player_slot };
      return p;
    });
    const firstSlot = next.find((p) => p.has_first_player)?.player_slot ?? null;
    if (firstSlot) next = applyFirstPlayer(next, firstSlot, game.end_round);
    void persist(next, "Slot order updated");
  };

  const setResource = (name: string, key: "spice" | "solaris" | "water", raw: string) => {
    if (!canEdit) return;
    const value = raw.trim() === "" ? null : Number(raw);
    if (value !== null && !Number.isFinite(value)) return;
    const target = players.find((p) => p.player_name === name);
    if (!target || target[key] === value) return;
    void persist(
      players.map((p) => (p.player_name === name ? { ...p, [key]: value } : p)),
      "Resources updated",
    );
  };

  /** Colours/slots need attention when one is missing or shared by two players. */
  const seatingIssue = (() => {
    const colors = players.map((p) => (p.player_color ?? "").toLowerCase().trim());
    const slots = players.map((p) => p.player_slot);
    const missing = colors.some((c) => !c) || slots.some((s) => !s);
    const dupColor = new Set(colors.filter(Boolean)).size !== colors.filter(Boolean).length;
    const dupSlot = new Set(slots.filter(Boolean)).size !== slots.filter(Boolean).length;
    return missing || dupColor || dupSlot;
  })();
  const [showAssign, setShowAssign] = useState(true);
  const assignOpen = canEdit && (showAssign || seatingIssue);




  return (
    <Card
      className={`relative p-3 bg-card/70 w-full transition-colors ${dragActive ? "border-2 border-dashed border-sand" : "border-border/60"}`}
      onDragEnter={(e) => { if (!canEdit || !e.dataTransfer.types.includes("Files")) return; e.preventDefault(); dragDepth.current += 1; setDragActive(true); }}
      onDragOver={(e) => { if (canEdit && e.dataTransfer.types.includes("Files")) e.preventDefault(); }}
      onDragLeave={() => { if (!canEdit) return; dragDepth.current = Math.max(0, dragDepth.current - 1); if (!dragDepth.current) setDragActive(false); }}
      onDrop={(e) => {
        if (!canEdit) return;
        e.preventDefault();
        dragDepth.current = 0;
        setDragActive(false);
        const file = Array.from(e.dataTransfer.files ?? []).find((f) => f.type.startsWith("image/"));
        if (file) void handleUpload(file);
        else toast.error("Please drop an image file");
      }}
    >
      {dragActive && (
        <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center rounded-lg bg-background/80 text-sm font-medium text-sand">
          Drop endboard screenshot to upload
        </div>
      )}
      <h2 className="font-display text-sm mb-2 text-muted-foreground">Endboard state</h2>
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogTrigger asChild>
          <button
            disabled={broken}
            className="relative group w-full aspect-video rounded overflow-hidden border border-border/50 bg-background/40 flex items-center justify-center disabled:cursor-default"
          >
            {broken ? (
              <span className="text-xs text-muted-foreground inline-flex items-center gap-2">
                {uploading || scanning ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    {uploading ? "Uploading…" : "Scanning endboard…"}
                  </>
                ) : (
                  "No endboard screenshot"
                )}
              </span>
            ) : (
              <img
                src={`${src}${suffix}`}
                onError={handleError}
                alt="Endboard screenshot preview"
                className="w-full h-full object-cover"
              />
            )}
            <span className="absolute inset-0 flex items-center justify-center bg-background/60 opacity-0 group-hover:opacity-100 transition-opacity">
              <Maximize2 className="size-5 text-sand" />
            </span>
          </button>
        </DialogTrigger>
        <DialogContent className="max-w-[95vw] xl:max-w-[1400px] p-4 bg-background/95 backdrop-blur-md max-h-[92vh] overflow-y-auto">

          <DialogHeader>
            <DialogTitle className="font-display flex items-center gap-2">
              Verify match #{displayId}
              {saving && <Loader2 className="size-4 animate-spin text-sand" />}
            </DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 lg:grid-cols-2">
            {/* Guided step-by-step zoom of the screenshot on every screen size. */}
            {!broken && (
              <div ref={stickyRef} className="lg:col-span-2 sticky top-0 z-10 -mx-1 px-1 pb-2 bg-background/95 backdrop-blur-md border-b border-border/40">
                <GuidedZoomVerifier
                  key={startRequest}
                  src={`${src}${suffix}`}
                  players={players}
                  onStepChange={onGuidedStep}
                  finishLabel={canEdit ? (isMatchStaff ? "Mark as manually verified" : "Finish manual review") : undefined}
                  finishing={saving}
                  onFinish={canEdit ? () => void finishReview() : undefined}
                  canEdit={canEdit}
                  onUpdateInfluence={(next, msg) => void persist(next, msg)}
                />
              </div>
            )}
            {/* Left pane — interactive board telemetry */}
            <div ref={leftPaneRef} className="flex flex-col gap-4">
              {!wurmAssigned && (
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <WurmToken unknown muted={false} />
                  First player not assigned{canEdit ? " — click a worm slot below" : ""}
                </div>
              )}

              {canEdit && (
                <div className="flex items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setShowAssign((v) => !v)}
                    className={`rounded border px-2 py-1 transition-colors ${
                      assignOpen
                        ? "border-sand/70 bg-sand/10 text-sand"
                        : "border-border/60 text-muted-foreground hover:bg-muted/30"
                    }`}
                  >
                    {assignOpen ? "Hide colour, slot & resources" : "Adjust colour, slot & resources"}
                  </button>
                  {seatingIssue && (
                    <span className="text-amber-500">
                      Colour or slot missing or duplicated
                    </span>
                  )}
                </div>
              )}



              <div className={`flex flex-col sm:flex-row items-start gap-3 ${focus?.kind === "slot" || focus?.kind === "faction" ? "order-first" : ""}`}>
              <div className="flex-1 min-w-0 w-full flex flex-col gap-2">
                {slotOrdered.map((p) => {
                  const hex = colorHex(p.player_color);
                  const focused = focus?.kind === "slot" && p.player_slot === focus.slot;
                  return (
                    <div
                      key={p.player_name}
                      className={`rounded-md border-2 bg-background/40 px-3 py-2 transition-all duration-300 ${
                        focused ? "order-first ring-2 ring-sand/70" : focus?.kind === "slot" ? "opacity-60" : ""
                      }`}
                      style={{ borderColor: hex, boxShadow: `inset 3px 0 0 ${hex}` }}
                    >
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={!canEdit}
                          onClick={() => setFirstPlayer(p.player_slot)}
                          title={
                            p.has_first_player
                              ? "First player"
                              : canEdit
                                ? "Make first player"
                                : "Not first player"
                          }
                          className={`shrink-0 rounded-full ${canEdit ? "cursor-pointer hover:scale-110" : "cursor-default"} transition-transform duration-200`}
                        >
                          <WurmToken muted={!p.has_first_player} />
                        </button>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1 min-w-0">
                            <span className="truncate text-sm font-medium">{p.player_name}</span>
                          </div>
                          <div className="text-[11px] text-muted-foreground truncate">
                            {p.leader_name ?? "—"}
                            {!assignOpen && p.player_slot ? ` · slot ${p.player_slot}` : ""}
                            {p.turn_order ? ` · turn ${p.turn_order}` : ""}
                          </div>
                          {assignOpen && (
                            <div className="mt-1 flex items-center gap-2">
                              <div className="flex items-center gap-1">
                                {Object.entries(PLAYER_COLORS).map(([name, chex]) => (
                                  <button
                                    key={name}
                                    type="button"
                                    title={`Set colour ${name}`}
                                    onClick={() => setColor(p.player_name, name)}
                                    className={`size-3.5 rounded-full border transition-transform hover:scale-110 ${
                                      (p.player_color ?? "").toLowerCase() === name
                                        ? "border-sand ring-1 ring-sand/70"
                                        : "border-border/60"
                                    }`}
                                    style={{ background: chex }}
                                  />
                                ))}
                              </div>
                              <label className="inline-flex items-center gap-1 text-[10px] uppercase tracking-wider text-muted-foreground">
                                Slot
                                <select
                                  value={p.player_slot ?? ""}
                                  onChange={(e) => setSlot(p.player_name, Number(e.target.value))}
                                  className="rounded border border-border/60 bg-background/60 px-1 py-0.5 text-[11px] text-foreground"
                                >
                                  <option value="">—</option>
                                  {[1, 2, 3, 4].map((s) => (
                                    <option key={s} value={s}>
                                      {s}
                                    </option>
                                  ))}
                                </select>
                              </label>
                            </div>
                          )}
                        </div>

                        <div className="flex items-end gap-1.5">
                          {alliancesHeldBy(p).map((f) => (
                            <img
                              key={f.key}
                              src={f.token}
                              alt=""
                              aria-hidden
                              title={`${f.label} alliance`}
                              className="size-4 shrink-0 rounded-full mb-0.5"
                              style={{ boxShadow: `0 0 6px ${f.accent}66` }}
                            />
                          ))}
                          <AgentRow
                            p={p}
                            canEdit={canEdit}
                            onToggleSwordmaster={() => toggleSwordmaster(p.player_name)}
                          />
                        </div>
                        <span className="size-9 shrink-0 rounded-full border-2 border-sand/70 bg-sand/10 flex items-center justify-center font-display text-sand tabular-nums">
                          {p.points}
                        </span>
                      </div>
                      {assignOpen ? (
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                          {(
                            [
                              ["🟠", "Spice", "spice"],
                              ["⚪", "Solaris", "solaris"],
                              ["💧", "Water", "water"],
                            ] as const
                          ).map(([icon, label, key]) => (
                            <label key={key} title={label} className="inline-flex items-center gap-1">
                              <span aria-hidden>{icon}</span>
                              <input
                                type="number"
                                defaultValue={p[key] ?? ""}
                                onBlur={(e) => setResource(p.player_name, key, e.target.value)}
                                className="w-14 rounded border border-border/60 bg-background/60 px-1 py-0.5 text-[11px] text-foreground tabular-nums"
                              />
                            </label>
                          ))}
                        </div>
                      ) : (
                        <ResourceBadges p={p} />
                      )}
                    </div>
                  );
                })}
              </div>

              <div
                className={`w-full sm:w-auto rounded-md transition-all ${
                  focus?.kind === "faction" ? "order-first" : ""
                }`}
              >
                <FactionInfluenceTrackBoard
                  players={players}
                  canEdit={canEdit}
                  onUpdateInfluence={(next, msg) => void persist(next, msg)}
                  compact
                  focusedFaction={focus?.kind === "faction" ? focus.faction : null}
                />
              </div>
              </div>

              <Card
                className={`p-3 border-border/60 bg-card/60 space-y-3 ${
                  focus?.kind === "hc" ? "order-first ring-2 ring-sand/70" : ""
                }`}
              >
                <HighCouncilSeats players={players} canEdit={canEdit} onToggleSeat={toggleSeat} />
                <SwordmasterSpace
                  players={players}
                  canEdit={canEdit}
                  onToggleSwordmaster={toggleSwordmaster}
                />
              </Card>

              {(game.conflict_title || game.end_round) && (
                <Card className="p-3 border-border/60 bg-card/60">
                  <div className="font-display text-base leading-tight">
                    {game.conflict_title ?? "Conflict"}
                  </div>
                  {game.end_round !== null && game.end_round !== undefined && (
                    <div className="text-xs text-muted-foreground mt-1">
                      Round {game.end_round} of 10
                    </div>
                  )}
                </Card>
              )}
            </div>

            {/* Right pane — full resolution screenshot (desktop only) */}
            <div className="hidden lg:flex rounded border border-border/50 bg-background/40 items-center justify-center overflow-hidden">
              {broken ? (
                <span className="text-xs text-muted-foreground p-8">Screenshot unavailable</span>
              ) : (
                <img
                  src={`${src}${suffix}`}
                  onError={handleError}
                  alt="Endboard screenshot"
                  className="w-full h-auto object-contain max-h-[80vh]"
                />
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {canEdit && (
        <label
          className="mt-2 flex cursor-pointer items-center justify-center gap-2 rounded border border-dashed border-sand/50 bg-sand/5 px-2 py-2 text-[11px] text-sand hover:bg-sand/10 transition-colors"
        >
          {uploading || scanning ? (
            <Loader2 className="size-3.5 animate-spin" />
          ) : (
            <Maximize2 className="size-3.5" />
          )}
          {uploading
            ? "Uploading…"
            : scanning
              ? "Scanning endboard…"
              : broken
                ? "Upload or drop endboard screenshot"
                : "Replace endboard (or drop image)"}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            disabled={uploading || scanning}
            onChange={(e) => {
              void handleUpload(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </label>
      )}
    </Card>
  );

}
