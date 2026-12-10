import { FormatImage } from "@/components/FormatImage";
import { usePlayerTitles, colorForKey } from "@/lib/player-title";
import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Loader2, Users } from "lucide-react";
import { Link, useNavigate } from "@tanstack/react-router";
import { loadLobbyIdentities } from "@/lib/lfg-identity-loader";
import { applyDefaultPassword } from "@/components/LobbyPasswordRow";
import liveIcon from "@/assets/live-mode.png.asset.json";
import { LEAGUE_QUEUE_MODES, LIVE_QUEUE_MINUTES } from "@/lib/lfg-identities";
import { SELECT_COLS, seatsOf, type LfgRow } from "@/lib/lfg-seats";
import { oldestQueueLobby } from "@/lib/league-queue-lobby";
import { LobbyFormatIcons } from "@/components/LobbyFormatIcons";
import uprisingIcon from "@/assets/uprising.png.asset.json";
import ixIcon from "@/assets/ix.png.asset.json";
import immoIcon from "@/assets/immo.png.asset.json";
import choamIcon from "@/assets/choam.png.asset.json";
import epicIcon from "@/assets/epic.png.asset.json";

const MODE_ICON = { live: liveIcon.url } as const;
function iconFor(name: string): string | null {
  const n = name.toLowerCase();
  if (n.includes("uprising")) return uprisingIcon.url;
  if (n.includes("ix")) return ixIcon.url;
  if (n.includes("immortal")) return immoIcon.url;
  if (n.includes("choam")) return choamIcon.url;
  if (n.includes("epic")) return epicIcon.url;
  return null;
}
function presetExtras(p: Preset): string[] {
  const out = [...(p.expansions ?? []), ...(p.modules ?? [])];
  if (p.mode?.toLowerCase().includes("choam")) out.push("CHOAM");
  return out.map((x) => (x.toLowerCase().includes("choam") ? "CHOAM" : x)).filter((x, i, a) => a.indexOf(x) === i);
}
function FormatLine({ label, p }: { label: string; p: Preset }) {
  const parts = [p.board_type, ...presetExtras(p).map((x) => (x === "CHOAM" ? "CHOAM Module" : x))];
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      <span className="text-muted-foreground w-14">{label}</span>
      <span className="font-medium text-foreground">{p.name}</span>
      {parts.map((x) => {
        const ic = iconFor(x);
        return (
          <Badge key={x} variant="secondary" className="gap-1">
            {ic && <img src={ic} alt="" className="size-4 object-contain" />}
            {x}
          </Badge>
        );
      })}
      <span className="text-muted-foreground">
        {label === "Now" ? `until ${new Date(p.end_date).toLocaleDateString()}` : `from ${new Date(p.start_date).toLocaleDateString()}`}
      </span>
    </div>
  );
}

type QueueRow = {
  id: string;
  mode: string;
  user_id: string | null;
  player_key: string | null;
  display_name: string | null;
  discord_user_id: string | null;
  expires_at: string | null;
};
type Preset = { id: number; name: string; board_type: string; expansions: string[] | null; modules: string[] | null; mode: string | null; start_date: string; end_date: string; url?: string | null };

const DURATIONS = {
  live: LIVE_QUEUE_MINUTES.map((m) => ({ m, label: `${m} min` })),
  async: [1, 2, 6, 12].map((h) => ({ m: h * 60, label: `${h} h` })),
} as const;

function left(iso: string | null, now: number) {
  if (!iso) return "";
  const s = Math.max(0, Math.floor((new Date(iso).getTime() - now) / 1000));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return h ? `${h}h ${String(m).padStart(2, "0")}m` : `${m}:${String(sec).padStart(2, "0")}`;
}

/** LFG-admin-only pilot: Live-only League pre-lobby queue. */
export function MatchmakingQueuePanel({ userId, myIgn }: { userId: string | null; myIgn: string | null }) {
  const [rows, setRows] = useState<QueueRow[]>([]);
  const [lobbies, setLobbies] = useState<LfgRow[]>([]);
  const [lobbyError, setLobbyError] = useState("");
  const titles = usePlayerTitles();
  const [preset, setPreset] = useState<Preset | null>(null);
  const [nextPreset, setNextPreset] = useState<Preset | null>(null);
  const navigate = useNavigate();
  const [busy, setBusy] = useState<string | null>(null);
  const [dur, setDur] = useState<{ live: number; async: number }>({ live: 45, async: 360 });
  const [now, setNow] = useState(() => Date.now());
  const [identities, setIdentities] = useState<Awaited<ReturnType<typeof loadLobbyIdentities>>>({ names: {}, keys: {}, handles: {}, verified: {} });
  const [ratings, setRatings] = useState<Record<string, number>>({});
  const [season, setSeason] = useState<number | null>(null);
  const [ratingState, setRatingState] = useState<"loading" | "ready" | "error">("loading");
  const [loadError, setLoadError] = useState("");

  const load = useCallback(async () => {
    const [{ data, error }, lobbyResult] = await Promise.all([supabase
      .from("matchmaking_queue")
      .select("id,mode,user_id,player_key,display_name,discord_user_id,expires_at")
      .order("joined_at"), supabase.from("active_async_matches")
      .select(SELECT_COLS).eq("is_league", true).eq("mode", "live")
      .in("status", ["searching", "pending_creation"]).order("created_at")]);
    const games = lobbyResult.error ? [] : (lobbyResult.data ?? []) as LfgRow[];
    setLobbies(games);
    setLobbyError(lobbyResult.error ? "Could not load available League games" : "");
    if (error) { setLoadError("Could not load queue"); return; }
    setLoadError("");
    const list = (data ?? []) as QueueRow[];
    setRows(list);
    const ids = [...new Set([...list.flatMap((r) => r.discord_user_id ? [r.discord_user_id] : []),
      ...games.flatMap((r) => [...(r.player_ids ?? []), ...(r.host_id ? [r.host_id] : [])])])];
    setRatingState("loading");
    try {
      const resolved = ids.length ? await loadLobbyIdentities(ids) : { names: {}, keys: {}, handles: {}, verified: {} };
      setIdentities(resolved);
      const iso = new Date().toISOString();
      const { data: activeSeason, error: se } = await supabase.from("sp_seasons").select("id").lte("starts_at", iso).gt("ends_at", iso).order("starts_at", { ascending: false }).limit(1).maybeSingle();
      if (se || !activeSeason) throw new Error("No active season");
      setSeason(activeSeason.id);
      const keys = [...new Set(list.flatMap((r) => { const k = r.player_key || (r.discord_user_id ? resolved.keys[r.discord_user_id] : null); return k ? [k.trim().toLowerCase()] : []; }))];
      const { data: values, error: re } = keys.length ? await supabase.from("player_league_ratings").select("player_key,elo").eq("season", activeSeason.id).in("player_key", keys) : { data: [], error: null };
      if (re) throw re;
      setRatings(Object.fromEntries((values ?? []).map((r) => [r.player_key, Number(r.elo)])));
      setRatingState("ready");
    } catch { setRatingState("error"); }
  }, []);

  useEffect(() => {
    void load();
    const iso = new Date().toISOString();
    void supabase
      .from("league_presets")
      .select("id,name,board_type,expansions,modules,mode,start_date,end_date,url")
      .gt("end_date", iso)
      .order("start_date", { ascending: true })
      .order("id", { ascending: false })
      .limit(10)
      .then(({ data }) => {
        const list = (data ?? []) as Preset[];
        const now = Date.now();
        const cur = list
          .filter((p) => new Date(p.start_date).getTime() <= now)
          .sort((a, b) => b.start_date.localeCompare(a.start_date) || b.id - a.id)[0] ?? null;
        setPreset(cur);
        setNextPreset(list.find((p) => new Date(p.start_date).getTime() > now) ?? null);
      });
    const ch = supabase
      .channel("mm-queue")
      .on("postgres_changes", { event: "*", schema: "public", table: "matchmaking_queue" }, () => void load())
      .on("postgres_changes", { event: "*", schema: "public", table: "active_async_matches" }, () => void load())
      .subscribe();
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      supabase.removeChannel(ch);
      clearInterval(t);
    };
  }, [load]);

  const active = rows.filter((r) => !r.expires_at || new Date(r.expires_at).getTime() > now);
  const myKey = myIgn?.trim().toLowerCase() ?? null;
  const isMine = (r: QueueRow) => (!!userId && r.user_id === userId) || (!!myKey && r.player_key === myKey);

  const join = async (mode: "live" | "async") => {
    setBusy(mode);
    const { data, error } = await supabase.rpc("mm_join_queue" as never, { p_mode: mode, p_duration_minutes: dur[mode] } as never);
    setBusy(null);
    if (error) return toast.error(error.message);
    const res = data as { linked_discord?: boolean; seated?: boolean; lobby_id?: number; created?: boolean } | null;
    const linked = res?.linked_discord;
    if (res?.seated && res.lobby_id) {
      toast.success(res.created ? `4/4 reached — League table #${res.lobby_id} created` : `Seat taken in League table #${res.lobby_id}`);
      void navigate({ to: "/lfg/$id", params: { id: String(res.lobby_id) } });
      return;
    }
    toast.success(`Joined the ${mode === "live" ? "Live" : "ASync"} queue${linked ? "" : " (no linked Discord yet)"}`);
    void load();
  };
  const host = async (mode: "live" | "async") => {
    if (!preset) return toast.error("No active league format");
    setBusy(`host-${mode}`);
    const { data, error } = await supabase.rpc("lfg_create_lobby", {
      p_mode: mode,
      p_board: preset.board_type,
      p_expansions: presetExtras(preset),
      p_notes: "",
      p_password: "",
      p_expires_minutes: dur[mode],
      p_guest_players: [],
      p_is_league: true,
    });
    setBusy(null);
    const res = data as { ok?: boolean; error?: string; id?: number } | null;
    if (error || !res?.ok) return toast.error(res?.error ?? error?.message ?? "Could not host");
    if (res.id) await applyDefaultPassword(res.id).catch(() => toast.error("Table created, but the password could not be set"));
    toast.success(`League table created — password sa${res.id}`);
    if (res.id) void navigate({ to: "/lfg/$id", params: { id: String(res.id) } });
    void load();
  };
  const leave = async (mode: string) => {
    setBusy(mode);
    const { error } = await supabase.rpc("mm_leave_queue" as never, { p_mode: mode } as never);
    setBusy(null);
    if (error) return toast.error(error.message);
    toast.success("Left the queue");
    void load();
  };

  return (
    <Card className="p-4 space-y-4 border-primary/40">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="font-display text-lg">League queue</h2>
        </div>
      </div>
      <div className="space-y-1.5">
        {loadError && <p className="text-sm text-destructive">{loadError}</p>}
        {preset ? <FormatLine label="Now" p={preset} /> : <p className="text-xs text-muted-foreground">No active league format</p>}
        {preset?.url && <FormatImage url={preset.url} label={`${preset.name} format`} />}
        {nextPreset && <FormatLine label="Next" p={nextPreset} />}
        <Link to="/formats" className="inline-block text-xs text-primary hover:underline">All formats and dates</Link>
      </div>
      {lobbyError && <p className="text-sm text-destructive">{lobbyError}</p>}
      {!myIgn && <p className="text-sm text-destructive">Claim your in-game name first to join a queue.</p>}
      <div className="grid gap-4 md:grid-cols-2">
        {LEAGUE_QUEUE_MODES.map((mode) => {
          const list = active.filter((r) => r.mode === mode);
          const mine = list.find(isMine);
          const game = oldestQueueLobby(lobbies, mode, now);
          const seats = game ? seatsOf(game, identities.names, identities.keys, identities.handles, identities.verified) : [];
          const hostName = seats.find((seat) => seat.host)?.name || game?.web_player_names?.[0] || (game ? identities.names[game.host_id] : null);
          const seated = !!game && !!userId && (game.web_host_id === userId || (game.web_player_ids ?? []).includes(userId)
            || seats.some((seat) => seat.identityVerified !== false && !!myKey && seat.playerKey === myKey));
          return (
            <div key={mode} className="rounded-md border border-border p-3 space-y-3">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 font-medium"><img src={MODE_ICON[mode]} alt="" className="size-5 object-contain" />{mode === "live" ? "Live" : "ASync"}</span>
                <span className="flex items-center gap-1 text-sm text-muted-foreground"><Users className="size-4" />{list.length}/4</span>
              </div>
              {game && <div className="space-y-2 border-y border-border py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Link to="/lfg/$id" params={{ id: String(game.id) }} className="font-medium hover:underline">
                    {hostName ? `${hostName}'s Game` : "League game"} · #{game.id}
                  </Link>
                  <span className="text-sm text-muted-foreground">{seats.length}/4</span>
                </div>
                <LobbyFormatIcons row={game} />
                <div className="flex flex-wrap gap-x-3 gap-y-1 text-sm text-muted-foreground">
                  {seats.map((seat, i) => seat.playerKey
                    ? <Link key={i} to="/players/$key" params={{ key: seat.playerKey }} className="hover:underline" style={{ color: colorForKey(titles, seat.playerKey) }}>{seat.name}</Link>
                    : <span key={i}>{seat.name}</span>)}
                </div>
              </div>}
              <ul className="space-y-1 text-sm min-h-6">
                {list.length === 0 && <li className="text-muted-foreground">Nobody waiting yet</li>}
                {list.map((r) => {
                  const key = (r.player_key || (r.discord_user_id ? identities.keys[r.discord_user_id] : null))?.trim().toLowerCase();
                  const name = r.discord_user_id ? identities.names[r.discord_user_id] || r.display_name || `Discord user ${r.discord_user_id}` : r.display_name || r.player_key || "Web player";
                  return (
                  <li key={r.id} className="flex justify-between gap-2">
                    <span className={isMine(r) ? "text-primary font-medium" : ""}>
                      {key ? <Link to="/players/$key" params={{ key }} className="hover:underline" style={{ color: colorForKey(titles, key) }}>{name}</Link> : name}
                      {key && <Badge variant="outline" className="ml-2" title={ratingState === "ready" ? `Season ${season} League Elo${ratings[key] === undefined ? " · Starting rating" : ""}` : "League Elo unavailable"}>{ratingState === "loading" ? "…" : ratingState === "error" ? "Elo unavailable" : `${Math.round(ratings[key] ?? 1000).toLocaleString()} Elo`}</Badge>}
                      {r.discord_user_id && <span className="ml-1 text-xs text-muted-foreground">· Discord</span>}
                    </span>
                    <span className="tabular-nums text-muted-foreground">{left(r.expires_at, now)}</span>
                  </li>
                ); })}
              </ul>
              {!game && <div className="flex flex-wrap gap-1">
                {DURATIONS[mode].map((d) => (
                  <Button key={d.m} size="sm" variant={dur[mode] === d.m ? "default" : "outline"}
                    onClick={() => setDur((s) => ({ ...s, [mode]: d.m }))}>{d.label}</Button>
                ))}
              </div>}
              <div className="flex gap-2">
                <Button size="sm" disabled={!myIgn || busy === mode} onClick={() => seated && game
                  ? void navigate({ to: "/lfg/$id", params: { id: String(game.id) } }) : void join(mode)}>
                  {busy === mode && <Loader2 className="size-4 animate-spin" />}
                  {game ? seated ? "Open game" : "Join game" : mine ? "Restart timer" : "Join queue"}
                </Button>
                <Button size="sm" variant="secondary" disabled={!myIgn || !preset || busy === `host-${mode}`} onClick={() => void host(mode)}>
                  {busy === `host-${mode}` && <Loader2 className="size-4 animate-spin" />}
                  Host lobby now
                </Button>
                {mine && <Button size="sm" variant="outline" disabled={busy === mode} onClick={() => void leave(mode)}>Leave</Button>}
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}
