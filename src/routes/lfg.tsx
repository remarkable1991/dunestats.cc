import { useLastSeen } from "@/hooks/use-presence";
import { PresenceDot } from "@/components/PresenceDot";
import { createFileRoute, Link } from "@tanstack/react-router";
import { usePlayerTitles, colorForKey } from "@/lib/player-title";
import { type LfgRow, SELECT_COLS, UNKNOWN_NAME, leagueKey, seatsOf, isHost, isMember } from "@/lib/lfg-seats";
import { LfgNotificationDashboard } from "@/components/LfgNotificationDashboard";
import { LobbyStartControls } from "@/components/LobbyStartControls";
import { LobbyPasswordRow } from "@/components/LobbyPasswordRow";
import { LobbyFormatIcons } from "@/components/LobbyFormatIcons";
import { CancelLobbyButton } from "@/components/CancelLobbyButton";
import { LeaveLobbyButton } from "@/components/LeaveLobbyButton";
import { isOverdueLeague } from "@/lib/lfg-overdue";
import { JoinPromptDialog, RemovedNotice } from "@/components/LfgSeatPrompts";
import { QUICK_CHATS } from "@/lib/lfg-quick-chats";
import { canLeaveLobby } from "@/lib/lobby-leave";
import { PlayedLobbyHistory } from "@/components/PlayedLobbyHistory";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Navbar } from "@/components/Navbar";
import { loadLobbyIdentities } from "@/lib/lfg-identity-loader";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Slider } from "@/components/ui/slider";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { MatchmakingQueuePanel } from "@/components/MatchmakingQueuePanel";
import { LeagueSeasonBanner } from "@/components/LeagueSeasonBanner";
import { Switch } from "@/components/ui/switch";
import {
  Users,
  Gamepad2,
  MessageSquare,
  Eye,
  EyeOff,
  Copy,
  Plus,
  ExternalLink,
  Loader2,
  Globe,
  Clock,
  UserPlus,
  Settings,
  X,
  Trophy,
} from "lucide-react";
import asyncIcon from "@/assets/async-mode.png.asset.json";
import liveIcon from "@/assets/live-mode.png.asset.json";
import uprisingIcon from "@/assets/uprising.png.asset.json";
import ixIcon from "@/assets/ix.png.asset.json";
import immoIcon from "@/assets/immo.png.asset.json";
import epicIcon from "@/assets/epic.png.asset.json";
import choamIcon from "@/assets/choam.png.asset.json";
import baseLeadersIcon from "@/assets/base-leaders.png.asset.json";

export const Route = createFileRoute("/lfg")({
  head: () => ({
    meta: [
      { title: "LFG hub · Strategy Arena" },
      {
        name: "description",
        content:
          "Find a Dune: Imperium group in seconds. Live and async lobbies from Discord and the web, with open seats, passwords and quick chat.",
      },
      { property: "og:title", content: "LFG hub · Strategy Arena" },
      {
        property: "og:description",
        content: "Open Dune: Imperium lobbies from Discord and the web — join a seat and play.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:url", content: "https://dunestats.cc/lfg" },
    ],
    links: [{ rel: "canonical", href: "https://dunestats.cc/lfg" }],
  }),
  component: LfgPage,
});

export type { LfgRow };


const PING_COOLDOWN_MS = 45 * 60 * 1000;

const EXPANSION_OPTIONS = [
  { key: "Rise of IX", label: "Rise of Ix", icon: ixIcon.url },
  { key: "Epic Mode", label: "Epic Mode", icon: epicIcon.url },
  { key: "Immortality", label: "Immortality", icon: immoIcon.url },
  { key: "Base Leaders", label: "Base Leaders", icon: baseLeadersIcon.url },
  { key: "CHOAM", label: "CHOAM Module", icon: choamIcon.url },
] as const;

type BoardType = "Uprising" | "Base Game";

function expansionUnavailableReason(key: string, board: BoardType, exps: string[]) {
  if ((key === "Base Leaders" || key === "CHOAM") && board !== "Uprising") {
    return "Available with Uprising only";
  }
  if (key === "Epic Mode" && !exps.includes("Rise of IX")) {
    return "Enable Rise of Ix first";
  }
  return null;
}

function validExpansions(board: BoardType, exps: string[]) {
  return exps.filter((key) => {
    if ((key === "Base Leaders" || key === "CHOAM") && board !== "Uprising") return false;
    if (key === "Epic Mode" && !exps.includes("Rise of IX")) return false;
    return true;
  });
}

function toggleExpansion(board: BoardType, exps: string[], key: string) {
  if (expansionUnavailableReason(key, board, exps)) return exps;
  if (!exps.includes(key)) return [...exps, key];
  const next = exps.filter((item) => item !== key);
  return key === "Rise of IX" ? next.filter((item) => item !== "Epic Mode") : next;
}

function isLive(r: LfgRow) {
  return (r.mode ?? "async").toLowerCase() === "live";
}

function hasExp(r: LfgRow, needle: string) {
  const all = [...(r.expansions ?? []), ...(r.modules ?? [])].join(" ").toLowerCase();
  return all.includes(needle);
}

type LeagueDisplay = { season: number | null; ratings: Record<string, number>; status: "loading" | "ready" | "error" };

function isExpired(r: LfgRow, now: number) {
  return !r.expires_at || new Date(r.expires_at).getTime() <= now;
}

function useCountdown(target: string | null) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!target) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [target]);
  if (!target) return null;
  const diff = new Date(target).getTime() - now;
  if (diff <= 0) return "starting now";
  const m = Math.floor(diff / 60000);
  const s = Math.floor((diff % 60000) / 1000);
  const h = Math.floor(m / 60);
  return h > 0 ? `${h}h ${m % 60}m` : `${m}m ${String(s).padStart(2, "0")}s`;
}

function formatCooldown(milliseconds: number) {
  const seconds = Math.max(0, Math.ceil(milliseconds / 1000));
  const minutes = Math.floor(seconds / 60);
  return `${String(minutes).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}

function DiscordMark() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
      <path d="M19.54 5.34A16.3 16.3 0 0 0 15.44 4l-.5 1.02a15.15 15.15 0 0 0-5.85 0L8.56 4a16.7 16.7 0 0 0-4.1 1.35C1.86 9.2 1.16 12.94 1.52 16.63a16.6 16.6 0 0 0 5.03 2.55l1.22-1.66a10.6 10.6 0 0 1-1.92-.93l.47-.36c3.7 1.72 7.72 1.72 11.38 0l.48.36c-.62.37-1.27.68-1.93.93l1.22 1.66a16.55 16.55 0 0 0 5.02-2.55c.43-4.28-.73-7.98-2.95-11.29ZM8.82 14.37c-1.12 0-2.04-1.03-2.04-2.3s.9-2.3 2.04-2.3c1.14 0 2.06 1.04 2.04 2.3 0 1.27-.9 2.3-2.04 2.3Zm6.36 0c-1.12 0-2.04-1.03-2.04-2.3s.9-2.3 2.04-2.3c1.14 0 2.06 1.04 2.04 2.3 0 1.27-.9 2.3-2.04 2.3Z" />
    </svg>
  );
}

function LfgPage() {
  const [rows, setRows] = useState<LfgRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"all" | "league" | "live" | "async">("all");
  const [userId, setUserId] = useState<string | null>(null);
  const [myIgn, setMyIgn] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [casualNoticeOpen, setCasualNoticeOpen] = useState(false);
  const [discordNames, setDiscordNames] = useState<Record<string, string>>({});
  const [discordKeys, setDiscordKeys] = useState<Record<string, string>>({});
  const [discordHandles, setDiscordHandles] = useState<Record<string, string>>({});
  const [discordVerified, setDiscordVerified] = useState<Record<string, boolean>>({});
  const [leagueDisplays, setLeagueDisplays] = useState<Record<number, LeagueDisplay>>({});
  const [isLfgAdmin, setIsLfgAdmin] = useState(false);
  const [myDiscordId, setMyDiscordId] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(t);
  }, []);

  const load = useCallback(async () => {
    const { data } = await supabase
      .from("active_async_matches")
      .select(SELECT_COLS)
      .eq("status", "searching")
      .order("created_at", { ascending: false });
    setRows((data as unknown as LfgRow[]) ?? []);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
    const channel = supabase
      .channel("lfg-hub")
      .on("postgres_changes", { event: "*", schema: "public", table: "active_async_matches" }, () => {
        load();
      })
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [load]);

  useEffect(() => {
    let active = true;
    const resolve = async (uid: string | null) => {
      if (!active) return;
      setUserId(uid);
      if (!uid) {
        setMyIgn(null);
        setIsLfgAdmin(false);
        return;
      }
      const { data } = await supabase.rpc("lfg_my_ign");
      if (active) setMyIgn((data as string | null) ?? null);
      const { data: link } = await supabase
        .from("player_discord_map")
        .select("discord_user_id")
        .eq("claimed_by", uid)
        .not("discord_user_id", "is", null)
        .limit(1)
        .maybeSingle();
      if (active) setMyDiscordId(link?.discord_user_id ?? null);
      const { data: roles } = await supabase.from("user_roles").select("role").eq("user_id", uid);
      if (active) {
        setIsLfgAdmin(
          (roles ?? []).some((r) => r.role === "admin" || (r.role as string) === "lfg_admin"),
        );
      }
    };
    supabase.auth.getSession().then(({ data }) => resolve(data.session?.user.id ?? null));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => resolve(s?.user.id ?? null));
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  // Resolve Discord user IDs to in-game names via player_discord_map
  useEffect(() => {
    const ids = [
      ...new Set(
        rows
          .flatMap((r) => [...(r.player_ids ?? []), ...(r.web_host_id ? [] : [r.host_id])])
          .filter(Boolean),
      ),
    ];
    const missing = ids.filter((id) => !(id in discordNames));
    if (missing.length === 0) return;
    let active = true;
    void loadLobbyIdentities(missing).then((result) => {
      if (!active) return;
      setDiscordNames((prev) => ({ ...prev, ...result.names }));
      setDiscordKeys((prev) => ({ ...prev, ...result.keys }));
      setDiscordHandles((prev) => ({ ...prev, ...result.handles }));
      setDiscordVerified((prev) => ({ ...prev, ...result.verified }));
    }).catch(() => { if (active) setDiscordNames((prev) => ({ ...prev, ...Object.fromEntries(missing.map((id) => [id, UNKNOWN_NAME])) })); });
    return () => {
      active = false;
    };
  }, [rows, discordNames]);

  // Batch only visible pilot lobby participants; do not load the whole League ladder.
  useEffect(() => {
    const lobbies = rows.filter((row) => row.is_league);
    if (!lobbies.length) {
      setLeagueDisplays({});
      return;
    }
    let active = true;
    const refresh = async () => {
      const pending: Record<number, LeagueDisplay> = {};
      for (const row of lobbies) pending[row.id] = { season: row.season_num ?? row.season_id, ratings: {}, status: "loading" };
      setLeagueDisplays(pending);
      try {
        if (lobbies.some((row) => pending[row.id].season === null)) {
          const { data, error } = await supabase.from("sp_seasons").select("id,starts_at,ends_at");
          if (error) throw error;
          for (const row of lobbies) {
            if (pending[row.id].season !== null) continue;
            const created = new Date(row.created_at).getTime();
            pending[row.id].season = data?.find((season) => created >= new Date(season.starts_at).getTime() && created < new Date(season.ends_at).getTime())?.id ?? null;
          }
        }
        const seasons = [...new Set(Object.values(pending).flatMap((entry) => entry.season === null ? [] : [entry.season]))];
        const keys = [...new Set(lobbies.flatMap((row) => seatsOf(row, discordNames, discordKeys, discordHandles, discordVerified).flatMap((seat) => seat.playerKey ? [seat.playerKey] : [])))];
        const ratings: { player_key: string; season: number; elo: number }[] = [];
        if (keys.length && seasons.length) {
          for (let offset = 0; ; offset += 1000) {
            const { data, error } = await supabase.from("player_league_ratings").select("player_key,season,elo").in("season", seasons).in("player_key", keys).range(offset, offset + 999);
            if (error) throw error;
            ratings.push(...(data ?? []));
            if (!data || data.length < 1000) break;
          }
        }
        for (const entry of Object.values(pending)) {
          entry.status = entry.season === null ? "error" : "ready";
          for (const rating of ratings) {
            if (rating.season === entry.season && Number.isFinite(Number(rating.elo))) entry.ratings[leagueKey(rating.player_key)] = Number(rating.elo);
          }
        }
      } catch {
        for (const entry of Object.values(pending)) entry.status = "error";
      }
      if (active) setLeagueDisplays({ ...pending });
    };
    void refresh();
    const timer = setInterval(refresh, 60000);
    return () => { active = false; clearInterval(timer); };
  }, [rows, discordNames, discordKeys, isLfgAdmin]);

  const filtered = useMemo(
    () =>
      rows.filter(
        (r) =>
          !isExpired(r, now) && (tab === "all" ? true : tab === "league" ? !!r.is_league : tab === "live" ? isLive(r) : !isLive(r)),
      ),
    [rows, tab, now, isLfgAdmin],
  );

  return (
    <div className="min-h-screen">
      <Navbar />
      <main className="container mx-auto px-4 py-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-display text-gradient-sand">Looking for group</h1>
            <p className="text-sm text-muted-foreground mt-1">
              {loading
                ? "Loading lobbies…"
                : `${rows.filter((r) => !isExpired(r, now)).length} open lobb${rows.filter((r) => !isExpired(r, now)).length === 1 ? "y" : "ies"} right now`}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
          {isLfgAdmin && <Button variant="outline" asChild><Link to="/admin/lfg-history"><Clock className="size-4" />Match & Lobby History</Link></Button>}
          {isLfgAdmin && <Button variant="outline" asChild><Link to="/admin/formats"><Settings className="size-4" />League formats</Link></Button>}
          <LfgNotificationDashboard userId={userId} />
          <Button onClick={() => setCasualNoticeOpen(true)} className="gap-2">
            <Plus className="size-4" />
            Create LFG
          </Button>
          </div>
        </div>

        <LeagueSeasonBanner />
        {<MatchmakingQueuePanel userId={userId} myIgn={myIgn} />}

        <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
          <TabsList>
            <TabsTrigger value="all">All matches</TabsTrigger>
            {<TabsTrigger value="league">League matches</TabsTrigger>}
            <TabsTrigger value="live">Live matches</TabsTrigger>
            <TabsTrigger value="async">ASync matches</TabsTrigger>
          </TabsList>
        </Tabs>

        {loading ? (
          <div className="flex items-center gap-2 text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Loading…
          </div>
        ) : filtered.length === 0 ? (
          <Card className="bg-card/70 border-border/60 shadow-arena p-10 text-center">
            <Users className="size-8 mx-auto text-muted-foreground mb-3" />
            <p className="text-muted-foreground">No open lobbies here yet. Be the first to create one.</p>
          </Card>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {filtered.map((r) => (
              <LfgCard
                key={r.id}
                row={r}
                userId={userId}
                myIgn={myIgn}
                myDiscordId={myDiscordId}
                discordNames={discordNames}
                discordKeys={discordKeys}
                discordHandles={discordHandles}
                discordVerified={discordVerified}
                leagueDisplay={leagueDisplays[r.id]}
                canManage={
                  isLfgAdmin ||
                  isHost(r, seatsOf(r, discordNames, discordKeys, discordHandles, discordVerified), {
                    userId,
                    discordId: myDiscordId,
                    ign: myIgn,
                  })
                }
                onChanged={load}
              />
            ))}
          </div>
        )}
        <PlayedLobbyHistory />
      </main>
      <Dialog open={casualNoticeOpen} onOpenChange={setCasualNoticeOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>This creates a casual game</DialogTitle>
            <DialogDescription>
              Lobbies made here don't count for the League — no League Elo is gained or lost, and the result
              doesn't need an end-board screenshot. Want a ranked game instead? Host from the League queue above.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCasualNoticeOpen(false)}>
              Back
            </Button>
            <Button
              onClick={() => {
                setCasualNoticeOpen(false);
                setCreateOpen(true);
              }}
            >
              Continue with casual game
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <CreateLfgDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        userId={userId}
        myIgn={myIgn}
        isLfgAdmin={isLfgAdmin}
        onCreated={load}
      />
    </div>
  );
}

function ExpansionBadge({ src, title }: { src: string; title: string }) {
  return (
    <span
      title={title}
      className="inline-flex size-7 items-center justify-center rounded-full border border-border/60 bg-background/60"
    >
      <img src={src} alt={title} className="size-4 object-contain" />
    </span>
  );
}

function LfgCard({
  row,
  userId,
  myIgn,
  discordNames,
  myDiscordId,
  discordKeys,
  discordHandles,
  discordVerified,
  leagueDisplay,
  canManage,
  onChanged,
}: {
  row: LfgRow;
  userId: string | null;
  myIgn: string | null;
  myDiscordId: string | null;
  discordNames: Record<string, string>;
  discordKeys: Record<string, string>;
  discordHandles: Record<string, string>;
  discordVerified: Record<string, boolean>;
  leagueDisplay?: LeagueDisplay;
  canManage: boolean;
  onChanged: () => void;
}) {
  const [manageOpen, setManageOpen] = useState(false);
  const [reveal, setReveal] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pingBusy, setPingBusy] = useState(false);
  const [localPromptedAt, setLocalPromptedAt] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [addName, setAddName] = useState("");
  const [addBusy, setAddBusy] = useState(false);
  const [joinPromptOpen, setJoinPromptOpen] = useState(false);
  const live = isLive(row);
  const seats = seatsOf(row, discordNames, discordKeys, discordHandles, discordVerified);
  const titles = usePlayerTitles();
  const lastSeen = useLastSeen(seats.map((x) => (x.web ? x.webUserId : null)));
  const open = Math.max(0, 4 - seats.length);
  const countdown = useCountdown(row.auto_start_at);
  const seated = isMember(row, seats, { userId, discordId: myDiscordId, ign: myIgn });
  const accent = live ? "var(--teal)" : "var(--coral)";

  // Tick every second so an active lobby flips to "Expired" the moment it lapses
  const [cardNow, setCardNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setCardNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const expired = isExpired(row, cardNow);
  const hostSeatName = seats.find((s) => s.host)?.name ?? null;
  const hostName = hostSeatName && hostSeatName !== UNKNOWN_NAME ? hostSeatName : null;
  const displayId = row.match_id ?? String(row.id);
  const promptedAt = localPromptedAt ?? row.last_prompted_at;
  const pingRemaining = promptedAt
    ? Math.max(0, new Date(promptedAt).getTime() + PING_COOLDOWN_MS - cardNow)
    : 0;

  const call = async (fn: "lfg_join_seat" | "lfg_start_game") => {
    setBusy(true);
    const { data, error } = await supabase.rpc(fn, { p_id: row.id });
    setBusy(false);
    const res = data as { ok?: boolean; error?: string } | null;
    if (error || !res?.ok) {
      toast.error(res?.error ?? error?.message ?? "Something went wrong");
      return;
    }
    toast.success(fn === "lfg_join_seat" ? "Seat taken" : "Game started");
    if (fn === "lfg_join_seat") setJoinPromptOpen(true);
    onChanged();
  };

  const quickChat = async (code: string, label: string) => {
    const { error } = await supabase.from("lobby_quick_chats").insert({
      lobby_id: row.id,
      sender_name: myIgn ?? "Web player",
      message_code: code,
    });
    if (error) toast.error(error.message);
    else toast.success(`Sent: ${label}`);
  };

  const pingRole = async () => {
    setPingBusy(true);
    const { error } = await supabase.from("lobby_quick_chats").insert({
      lobby_id: row.id,
      sender_name: myIgn ?? "Web player",
      message_code: "ping",
    });
    setPingBusy(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    setLocalPromptedAt(new Date().toISOString());
    toast.success("Role ping requested");
  };

  const addPlayer = async () => {
    const name = addName.trim();
    if (!name) return;
    setAddBusy(true);
    const { data, error } = await supabase.rpc("lfg_add_guest", { p_id: row.id, p_name: name });
    setAddBusy(false);
    const res = data as { ok?: boolean; error?: string } | null;
    if (error || !res?.ok) {
      toast.error(res?.error ?? error?.message ?? "Could not add that player");
      return;
    }
    toast.success(`${name} marked as already in this game`);
    setAddName("");
    setAddOpen(false);
    onChanged();
  };

  const discordUrl =
    row.guild_id && row.channel_id && row.message_id
      ? `https://discord.com/channels/${row.guild_id}/${row.channel_id}/${row.message_id}`
      : null;

  return (
    <Card className="bg-card/70 border-border/60 shadow-arena p-4 space-y-4">
      <JoinPromptDialog open={joinPromptOpen} onOpenChange={setJoinPromptOpen} lobbyId={row.id} displayId={displayId} password={row.lobby_password || null} senderName={myIgn ?? "Web player"} />
      <RemovedNotice lobbyId={row.id} displayId={displayId} seated={seated} status={row.status} who={userId} />
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <img src={live ? liveIcon.url : asyncIcon.url} alt={live ? "Live" : "Async"} className="size-6 shrink-0" />
          <div className="min-w-0">
            <Link to="/lfg/$id" params={{ id: String(row.id) }} className="block font-display break-words text-primary hover:underline">
              {hostName ? <><span style={{ color: colorForKey(titles, seats.find((s) => s.host)?.playerKey) }}>{hostName}</span>{`'s Game [ID: ${displayId}]`}</> : `New Match Open! [ID: ${displayId}]`}
            </Link>
            <div className="text-xs uppercase tracking-wide" style={{ color: accent }}>
              {live ? "Live" : "ASync"} · {row.board_type?.replace(/<[^>]*>/g, "").trim() || "Not specified"}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap justify-end gap-1">
          {isOverdueLeague(row) && (
            <span className="inline-flex items-center rounded-full border border-amber-500/50 bg-amber-500/15 px-2 py-0.5 text-xs font-medium text-amber-500">Overdue · Pending report</span>
          )}
          {row.is_league && (
            <span className="inline-flex items-center gap-1 rounded-full border border-primary/50 bg-primary/15 px-2 py-0.5 text-xs font-medium text-primary">
              <Trophy className="size-3" /> League{leagueDisplay?.season != null ? ` · S${leagueDisplay.season}` : ""}
            </span>
          )}
          <LobbyFormatIcons row={row} />
          {canManage && (
            <Button
              variant="ghost"
              size="icon"
              className="size-7"
              title="Lobby settings"
              aria-label="Lobby settings"
              onClick={() => setManageOpen(true)}
            >
              <Settings className="size-4" />
            </Button>
          )}
        </div>
      </div>

      {row.message_text?.trim() ? (
        <p className="text-sm text-muted-foreground line-clamp-2">{row.message_text.replace(/<[^>]*>/g, "").trim()}</p>
      ) : null}

      <div className="rounded-lg border border-border/60 bg-background/40 p-2 space-y-1.5">
        {Array.from({ length: 4 }).map((_, i) => {
          const seat = seats[i];
          return (
            <div
              key={i}
              className="flex items-center justify-between rounded-full border border-border/50 bg-card/60 px-3 py-1.5 text-sm"
            >
              {seat ? (
                 <span className="flex min-w-0 items-center gap-2 truncate">
                  {seat.web && (seat.webUserId ? <PresenceDot lastSeen={lastSeen[seat.webUserId]} /> : null)}
                  {seat.web && <Globe className="size-3.5 text-teal" />}
                  {seat.playerKey && seat.name !== UNKNOWN_NAME ? (
                    <Link
                      to="/players/$key"
                      params={{ key: seat.playerKey }}
                      className="truncate hover:underline underline-offset-2"
                      style={{ color: colorForKey(titles, seat.playerKey) }}
                    >
                      {seat.name}
                    </Link>
                  ) : (
                    <span className={`truncate ${seat.name === UNKNOWN_NAME ? "text-muted-foreground italic" : ""}`}>
                      {seat.name}
                    </span>
                  )}
                  {seat.host && (
                    <span className="shrink-0 rounded-full border border-border/60 px-1.5 text-[10px] uppercase tracking-wide text-muted-foreground">
                      Host
                    </span>
                  )}
               {seat && row.is_league && (
                 <span
                   className="ml-2 shrink-0 whitespace-nowrap text-xs tabular-nums text-primary"
                   title={!seat.playerKey ? "Link an in-game name to show League Elo" : leagueDisplay?.status === "error" ? "League Elo unavailable" : leagueDisplay?.status !== "ready" ? "Loading League Elo" : `Season ${leagueDisplay.season} League Elo${leagueDisplay.ratings[seat.playerKey] === undefined ? " · Starting rating" : ""}`}
                 >
                   {!seat.playerKey || leagueDisplay?.status === "error" ? "— Elo" : leagueDisplay?.status !== "ready" ? "… Elo" : `${Math.round(leagueDisplay.ratings[seat.playerKey] ?? 1000)} Elo`}
                 </span>
               )}
                </span>
              ) : (
                <span className="text-muted-foreground text-xs">Empty seat</span>
              )}
              {!seat && userId && !expired && (
                <button
                  disabled={busy}
                  onClick={() => call("lfg_join_seat")}
                  className="text-xs text-primary hover:underline disabled:opacity-50"
                >
                  [ + Join seat ]
                </button>
              )}
            </div>
          );
        })}
      </div>

      <LobbyPasswordRow row={row} canEdit={canManage} onSaved={onChanged} />

      <div className="flex items-center gap-2 text-sm">
        {expired ? (
          <span className="inline-flex items-center rounded-full border border-destructive/50 bg-destructive/10 px-2 py-0.5 text-xs font-medium text-destructive">
            Expired
          </span>
        ) : (
          <>
            <span className="relative flex size-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-60" style={{ backgroundColor: accent }} />
              <span className="relative inline-flex size-2 rounded-full" style={{ backgroundColor: accent }} />
            </span>
            {countdown ? (
              <span className="flex items-center gap-1">
                <Clock className="size-3.5" /> Auto-start in {countdown}
              </span>
            ) : (
              <span>Waiting for players ({seats.length}/4)</span>
            )}
          </>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {canManage && <CancelLobbyButton id={row.id} status={row.status} linked={!!row.linked_game_id} onCancelled={onChanged} />}
        {canLeaveLobby(row, userId, myDiscordId) && <LeaveLobbyButton id={row.id} onLeft={onChanged} />}
        <Button asChild variant="outline" size="sm">
          <Link to="/lfg/$id" params={{ id: String(row.id) }}>Open lobby page</Link>
        </Button>
        {discordUrl && (
          <Button asChild variant="outline" size="sm" title="Open in Discord">
            <a href={discordUrl} target="_blank" rel="noreferrer" aria-label="Open in Discord">
              <span className="inline-flex size-4 items-center justify-center">
                <DiscordMark />
              </span>
              Open in Discord
              <ExternalLink className="size-2.5 opacity-60" />
            </a>
          </Button>
        )}
        {seated && !expired && (
          <>
            <LobbyStartControls row={row} count={seats.length} member={isMember(row, seats, { userId, discordId: myDiscordId, ign: myIgn })} onChanged={onChanged} />
            <Button
              size="sm"
              variant="secondary"
              disabled={pingBusy || pingRemaining > 0}
              onClick={pingRole}
            >
              {pingRemaining > 0 ? `Available in ${formatCooldown(pingRemaining)}` : "📢 Ping Role"}
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm">
                  <MessageSquare className="size-4" />
                  Quick chat
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {QUICK_CHATS.map((q) => (
                  <DropdownMenuItem key={q.code} onClick={() => quickChat(q.code, q.label)}>
                    <span className="mr-2">{q.emoji}</span>
                    {q.label}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
            {open > 0 && (
              <Button variant="outline" size="sm" onClick={() => setAddOpen(true)}>
                <UserPlus className="size-4" />
                Add player
              </Button>
            )}
          </>
        )}
        <Dialog open={addOpen} onOpenChange={setAddOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Add a player already in this game</DialogTitle>
              <DialogDescription>
                Use this to fill a seat for someone who is already playing with you but is not on the site — a
                friend at the table or a player you arranged outside Discord. It does not invite anyone.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-2">
              <Label htmlFor={`add-player-${row.id}`}>Player name</Label>
              <Input
                id={`add-player-${row.id}`}
                value={addName}
                onChange={(e) => setAddName(e.target.value)}
                placeholder="Their in-game name"
              />
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setAddOpen(false)}>
                Cancel
              </Button>
              <Button onClick={addPlayer} disabled={addBusy || !addName.trim()}>
                {addBusy && <Loader2 className="size-4 animate-spin" />}
                Add player
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
        {open > 0 && !seated && !expired && (
          <span className="text-xs text-muted-foreground">
            {open} seat{open === 1 ? "" : "s"} open
          </span>
        )}
      </div>
      {canManage && (
        <ManageLfgDialog
          open={manageOpen}
          onOpenChange={setManageOpen}
          row={row}
          discordNames={discordNames}
          onSaved={onChanged}
        />
      )}
    </Card>
  );
}

function ManageLfgDialog({
  open,
  onOpenChange,
  row,
  discordNames,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  row: LfgRow;
  discordNames: Record<string, string>;
  onSaved: () => void;
}) {
  const [mode, setMode] = useState<"live" | "async">(isLive(row) ? "live" : "async");
  const [board, setBoard] = useState<BoardType>(
    (row.board_type ?? "").toLowerCase().includes("base") ? "Base Game" : "Uprising",
  );
  const [exps, setExps] = useState<string[]>(row.expansions ?? []);
  const [notes, setNotes] = useState(row.message_text?.replace(/<[^>]*>/g, "").trim() ?? "");
  const [password, setPassword] = useState(row.lobby_password ?? "");
  const [minutes, setMinutes] = useState(() => {
    if (!row.expires_at) return isLive(row) ? 180 : 900;
    const left = Math.round((new Date(row.expires_at).getTime() - Date.now()) / 60000);
    return Math.min(1440, Math.max(5, left));
  });
  const [guests, setGuests] = useState<string[]>(row.guest_players ?? []);
  const [guestsEdited, setGuestsEdited] = useState(false);
  const [removedWeb, setRemovedWeb] = useState<string[]>([]);
  const [removedDiscord, setRemovedDiscord] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setMode(isLive(row) ? "live" : "async");
    setBoard((row.board_type ?? "").toLowerCase().includes("base") ? "Base Game" : "Uprising");
    const nextBoard = (row.board_type ?? "").toLowerCase().includes("base") ? "Base Game" : "Uprising";
    setExps(validExpansions(nextBoard, row.expansions ?? []));
    setNotes(row.message_text?.replace(/<[^>]*>/g, "").trim() ?? "");
    setPassword(row.lobby_password ?? "");
    setGuests(row.guest_players ?? []);
    setGuestsEdited(false);
    setRemovedWeb([]);
    setRemovedDiscord([]);
  }, [open, row]);

  const toggleExp = (key: string) => setExps((prev) => toggleExpansion(board, prev, key));

  const changeBoard = (next: BoardType) => {
    setBoard(next);
    setExps((prev) => validExpansions(next, prev));
  };

  const webSeats = (row.web_player_ids ?? []).map((id, i) => ({
    id,
    name: (row.web_player_names ?? [])[i]?.trim() || UNKNOWN_NAME,
    host: !!row.web_host_id && id === row.web_host_id,
  }));
  const discordSeats = (row.player_ids ?? []).map((id) => ({
    id,
    name: discordNames[id] ?? UNKNOWN_NAME,
    host: !row.web_host_id && id === row.host_id,
  }));

  const save = async () => {
    setBusy(true);
    const { data, error } = await supabase.rpc("lfg_update_lobby", {
      p_id: row.id,
      p_mode: row.is_league ? row.mode ?? "live" : mode,
      p_board: row.is_league ? row.board_type ?? "" : board,
      p_expansions: row.is_league ? row.expansions ?? [] : exps,
      p_notes: row.is_league ? row.message_text : notes,
      p_password: password,
      p_expires_minutes: row.is_league ? 0 : minutes,
      p_guest_players: guestsEdited ? guests.map((g) => g.trim()).filter(Boolean) : (null as unknown as string[]), // PostgREST accepts SQL NULL; generated optional array type omits it.
      p_remove_web_ids: removedWeb,
      p_remove_discord_ids: removedDiscord,
    });
    setBusy(false);
    const res = data as { ok?: boolean; error?: string } | null;
    if (error || !res?.ok) {
      toast.error(res?.error ?? error?.message ?? "Could not save the lobby");
      return;
    }
    toast.success("Lobby updated");
    onOpenChange(false);
    onSaved();
  };

  const seatRow = (
    key: string,
    name: string,
    host: boolean,
    removed: boolean,
    onToggle: () => void,
  ) => (
    <div
      key={key}
      className={`flex items-center justify-between rounded-full border border-border/50 bg-card/60 px-3 py-1.5 text-sm ${removed ? "opacity-50 line-through" : ""}`}
    >
      <span className={`truncate ${name === UNKNOWN_NAME ? "text-muted-foreground italic" : ""}`}>
        {name}
        {host ? " · Host" : ""}
      </span>
      {!host && (
        <button className="text-xs text-muted-foreground hover:text-destructive" onClick={onToggle}>
          {removed ? "Undo" : <X className="size-3.5" />}
        </button>
      )}
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Lobby settings</DialogTitle>
          <DialogDescription>
            Change this lobby's setup and manage who is in it. The host seat cannot be removed.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          <div className="space-y-2">
            <Label>Players</Label>
            <div className="space-y-1.5">
              {webSeats.map((s) =>
                seatRow(`w-${s.id}`, s.name, s.host, removedWeb.includes(s.id), () =>
                  setRemovedWeb((p) => (p.includes(s.id) ? p.filter((x) => x !== s.id) : [...p, s.id])),
                ),
              )}
              {discordSeats.map((s) =>
                seatRow(`d-${s.id}`, s.name, s.host, removedDiscord.includes(s.id), () =>
                  setRemovedDiscord((p) =>
                    p.includes(s.id) ? p.filter((x) => x !== s.id) : [...p, s.id],
                  ),
                ),
              )}
              {guests.map((g, i) => (
                <div key={`g-${i}`} className="flex items-center gap-2">
                  <Input
                    value={g}
                    onChange={(e) => { setGuestsEdited(true); setGuests((p) => p.map((x, j) => (j === i ? e.target.value : x))); }}
                    placeholder="Player name"
                  />
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Remove player"
                    onClick={() => { setGuestsEdited(true); setGuests((p) => p.filter((_, j) => j !== i)); }}
                  >
                    <X className="size-4" />
                  </Button>
                </div>
              ))}
              {webSeats.length + discordSeats.length + guests.length < 4 && (
                <Button variant="outline" size="sm" onClick={() => { setGuestsEdited(true); setGuests((p) => [...p, ""]); }}>
                  <UserPlus className="size-4" />
                  Add player
                </Button>
              )}
            </div>
          </div>

          {row.is_league ? <div className="space-y-2"><p className="text-sm text-primary">League preset locked</p><LobbyFormatIcons row={row} /></div> : <>
          <div className="space-y-2">
            <Label>Mode</Label>
            <RadioGroup value={mode} onValueChange={(v) => setMode(v as typeof mode)} className="flex gap-4">
              <label className="flex items-center gap-2 text-sm">
                <RadioGroupItem value="live" />
                <img src={liveIcon.url} alt="" className="size-4" /> Live
              </label>
              <label className="flex items-center gap-2 text-sm">
                <RadioGroupItem value="async" />
                <img src={asyncIcon.url} alt="" className="size-4" /> ASync
              </label>
            </RadioGroup>
          </div>

          <div className="space-y-2">
            <Label>Board</Label>
            <RadioGroup value={board} onValueChange={(v) => changeBoard(v as BoardType)} className="flex gap-4">
              <label className="flex items-center gap-2 text-sm">
                <RadioGroupItem value="Uprising" />
                <img src={uprisingIcon.url} alt="" className="size-4" /> Uprising
              </label>
              <label className="flex items-center gap-2 text-sm">
                <RadioGroupItem value="Base Game" /> Base game
              </label>
            </RadioGroup>
          </div>

          <div className="space-y-2">
            <Label>Expansions</Label>
            <div className="grid grid-cols-2 gap-2">
              {EXPANSION_OPTIONS.map((e) => {
                const unavailable = expansionUnavailableReason(e.key, board, exps);
                return (
                  <label
                    key={e.key}
                    className={`flex items-center gap-2 text-sm ${unavailable ? "cursor-not-allowed opacity-45" : "cursor-pointer"}`}
                    title={unavailable ?? undefined}
                  >
                    <Checkbox
                      checked={exps.includes(e.key)}
                      disabled={!!unavailable}
                      onCheckedChange={() => toggleExp(e.key)}
                    />
                    <img src={e.icon} alt="" className="size-4 object-contain" />
                    {e.label}
                  </label>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor={`edit-notes-${row.id}`}>Notes</Label>
            <Input id={`edit-notes-${row.id}`} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>

          </>}
          <div className="space-y-2">
            <Label htmlFor={`edit-pass-${row.id}`}>Password</Label>
            <Input
              id={`edit-pass-${row.id}`}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Leave empty for none"
            />
          </div>

          {!row.is_league && <div className="space-y-2">
            <Label>
              Expires in {minutes >= 60 ? `${Math.round(minutes / 60)} hours` : `${minutes} minutes`}
            </Label>
            <Slider min={5} max={1440} step={5} value={[minutes]} onValueChange={(v) => setMinutes(v[0])} />
          </div>}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={save} disabled={busy}>
            {busy && <Loader2 className="size-4 animate-spin" />}
            Save changes
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function CreateLfgDialog({
  open,
  onOpenChange,
  userId,
  myIgn,
  isLfgAdmin,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  userId: string | null;
  myIgn: string | null;
  isLfgAdmin: boolean;
  onCreated: () => void;
}) {
  const [mode, setMode] = useState<"live" | "async">("async");
  const [board, setBoard] = useState<BoardType>("Uprising");
  const [exps, setExps] = useState<string[]>([]);
  const [notes, setNotes] = useState("");
  const [password, setPassword] = useState("None");
  const [guests, setGuests] = useState("");
  const [isLeague, setIsLeague] = useState(false);
  const [liveMinutes, setLiveMinutes] = useState(180);
  const [asyncHours, setAsyncHours] = useState(15);
  const [busy, setBusy] = useState(false);

  const toggleExp = (key: string) => setExps((prev) => toggleExpansion(board, prev, key));

  const changeBoard = (next: BoardType) => {
    setBoard(next);
    setExps((prev) => validExpansions(next, prev));
  };

  const submit = async () => {
    const guestPlayers = guests
      .split(",")
      .map((name) => name.trim())
      .filter(Boolean);
    if (guestPlayers.length > 2) {
      toast.error("You can add up to 2 guest players.");
      return;
    }
    setBusy(true);
    const { data, error } = await supabase.rpc("lfg_create_lobby", {
      p_mode: mode,
      p_board: board,
      p_expansions: exps,
      p_notes: notes,
      p_password: password.trim().toLowerCase() === "none" ? "" : password,
      p_expires_minutes: mode === "live" ? liveMinutes : asyncHours * 60,
      p_guest_players: guestPlayers,
      p_is_league: false,
    });
    setBusy(false);
    const res = data as { ok?: boolean; error?: string } | null;
    if (error || !res?.ok) {
      toast.error(res?.error ?? error?.message ?? "Could not create the lobby");
      return;
    }
    toast.success("Lobby created — it goes live once the bot picks it up.");
    onOpenChange(false);
    onCreated();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Create an LFG lobby</DialogTitle>
          <DialogDescription>Your lobby is shared with web players and the Discord community.</DialogDescription>
        </DialogHeader>

        {!userId ? (
          <p className="text-sm text-destructive">Sign in to create a lobby.</p>
        ) : !myIgn ? (
          <p className="text-sm text-destructive">You must claim your in-game name to create a lobby.</p>
        ) : (
          <div className="space-y-5">
            <div className="rounded-md border border-primary/40 bg-primary/10 px-4 py-3 text-center">
              <p className="font-display text-lg text-foreground">Lobby Name: {myIgn}'s Game</p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="lfg-ign">In-Game Name</Label>
              <Input id="lfg-ign" value={myIgn} readOnly aria-readonly="true" />
            </div>

            <div className="space-y-2">
              <Label>Mode</Label>
              <RadioGroup value={mode} onValueChange={(v) => setMode(v as typeof mode)} className="flex gap-4">
                <label className="flex items-center gap-2 text-sm">
                  <RadioGroupItem value="live" />
                  <img src={liveIcon.url} alt="" className="size-4" /> Live (scheduled / instant)
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <RadioGroupItem value="async" />
                  <img src={asyncIcon.url} alt="" className="size-4" /> ASync (turn-based)
                </label>
              </RadioGroup>
            </div>

            <div className="space-y-2">
              <Label>Board</Label>
              <RadioGroup value={board} onValueChange={(v) => changeBoard(v as BoardType)} className="flex gap-4">
                <label className="flex items-center gap-2 text-sm">
                  <RadioGroupItem value="Uprising" />
                  <img src={uprisingIcon.url} alt="" className="size-4" /> Uprising
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <RadioGroupItem value="Base Game" /> Base game
                </label>
              </RadioGroup>
            </div>

            <div className="space-y-2">
              <Label>Expansions</Label>
              <div className="grid grid-cols-2 gap-2">
                {EXPANSION_OPTIONS.map((e) => {
                  const unavailable = expansionUnavailableReason(e.key, board, exps);
                  return (
                    <label
                      key={e.key}
                      className={`flex items-center gap-2 text-sm ${unavailable ? "cursor-not-allowed opacity-45" : "cursor-pointer"}`}
                      title={unavailable ?? undefined}
                    >
                      <Checkbox
                        checked={exps.includes(e.key)}
                        disabled={!!unavailable}
                        onCheckedChange={() => toggleExp(e.key)}
                      />
                      <img src={e.icon} alt="" className="size-4 object-contain" />
                      {e.label}
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="lfg-notes">Notes</Label>
              <Input
                id="lfg-notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="House rules, timing, anything else"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="lfg-pass">Password</Label>
              <Input id="lfg-pass" value={password} onChange={(e) => setPassword(e.target.value)} />
            </div>

            <div className="space-y-2">
              <Label htmlFor="lfg-guests">Players already joining you (optional)</Label>
              <Input
                id="lfg-guests"
                value={guests}
                onChange={(e) => setGuests(e.target.value)}
                placeholder="Friend 1, Friend 2"
              />
              <p className="text-xs text-muted-foreground">
                Mark people who are already playing with you, so their seats show as taken. Up to two names,
                separated by a comma. This does not invite them.
              </p>
            </div>

            <div className="space-y-2">
              <Label>
                {mode === "live" ? `Expires in ${liveMinutes} minutes` : `Expires in ${asyncHours} hours`}
              </Label>
              {mode === "live" ? (
                <Slider min={5} max={180} step={5} value={[liveMinutes]} onValueChange={(v) => setLiveMinutes(v[0])} />
              ) : (
                <Slider min={1} max={24} step={1} value={[asyncHours]} onValueChange={(v) => setAsyncHours(v[0])} />
              )}
            </div>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={busy || !userId || !myIgn}>
            {busy && <Loader2 className="size-4 animate-spin" />}
            Create lobby
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function isAdminLeague(admin: boolean, on: boolean) {
  return admin && on;
}
