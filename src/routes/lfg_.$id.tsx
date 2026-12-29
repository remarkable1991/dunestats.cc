import { useLastSeen } from "@/hooks/use-presence";
import { PresenceDot } from "@/components/PresenceDot";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { applyLeagueElo } from "@/lib/league-lobby-detect";
import { LobbyResultUpload } from "@/components/LobbyResultUpload";
import { unlinkLobbyResult, promoteLobbyToLeague, substituteLobbyPlayer } from "@/lib/lfg-history.functions";
import { useServerFn } from "@tanstack/react-start";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { lobbyChatsOptions, lobbyEventsOptions, lobbyIdentitiesOptions, lobbyKey, lobbyMatchCodeOptions, lobbyRatingsOptions, lobbyResultOptions, lobbyRowOptions, lobbyUuidNamesOptions } from "@/lib/lfg-lobby-data";
import { resolveEventText, seatedUuidNames, unresolvedEventUuids } from "@/lib/lfg-lobby-load";
import { Navbar } from "@/components/Navbar";
import { LobbyLinkedResult } from "@/components/LobbyLinkedResult";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { ArrowLeft, Globe, UserMinus, Link2, Loader2, RefreshCw, Upload, Users, Trophy, Clock } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { usePlayerTitlesFor, colorForKey } from "@/lib/player-title";
import { type LfgRow, SELECT_COLS, UNKNOWN_NAME, leagueKey, seatsOf, isMember, isHost, type Seat } from "@/lib/lfg-seats";
import { LobbyPasswordRow } from "@/components/LobbyPasswordRow";
import { LobbyFormatIcons } from "@/components/LobbyFormatIcons";
import { LeagueFormatImage } from "@/components/LeagueFormatImage";
import { ReportIssueDialog } from "@/components/ReportIssueDialog";
import { LeagueVoidPanel } from "@/components/LeagueVoid";
import { CancelLobbyButton } from "@/components/CancelLobbyButton";
import { ReopenLobbyButton } from "@/components/ReopenLobbyButton";
import { LeaveLobbyButton } from "@/components/LeaveLobbyButton";
import { OverdueReportsList } from "@/components/OverdueLeague";
import { isOverdueLeague } from "@/lib/lfg-overdue";
import { RemovedNotice } from "@/components/LfgSeatPrompts";
import { CHAT_LABEL } from "@/lib/lfg-quick-chats";
import { LobbyStartControls } from "@/components/LobbyStartControls";
import { canLeaveLobby } from "@/lib/lobby-leave";
import liveIcon from "@/assets/live-mode.png.asset.json";
import asyncIcon from "@/assets/async-mode.png.asset.json";

export const Route = createFileRoute("/lfg_/$id")({
  head: ({ params }) => ({
    meta: [
      { title: `Lobby #${params.id} · Strategy Arena LFG` },
      { name: "description", content: "Lobby details: roster, activity, result upload and player links for this Dune: Imperium game." },
      { property: "og:title", content: `Lobby #${params.id} · Strategy Arena LFG` },
      { property: "og:description", content: "See who is in this Dune: Imperium lobby and report its result." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: LobbyPage,
});

function fmt(ts: string | null | undefined) {
  return ts ? new Date(ts).toLocaleString() : "—";
}

function LobbyPage() {
  const { id } = Route.useParams();
  const queryClient = useQueryClient();
  const rowQuery = useQuery(lobbyRowOptions(id));
  const chatsQuery = useQuery(lobbyChatsOptions(id));
  const eventsQuery = useQuery(lobbyEventsOptions(id));
  const row = rowQuery.data ?? null;
  const chats = chatsQuery.data ?? [];
  const events = eventsQuery.data ?? [];
  const [userId, setUserId] = useState<string | null>(null);
  const [myIgn, setMyIgn] = useState<string | null>(null);
  const [myDiscordId, setMyDiscordId] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [linkCode, setLinkCode] = useState("");
  const [linkBusy, setLinkBusy] = useState(false);
  const [addName, setAddName] = useState("");
  const [addBusy, setAddBusy] = useState(false);
  const navigate = useNavigate();
  const [doneInfo, setDoneInfo] = useState<{ matchId: string | null; already: boolean } | null>(null);

  // Follow-up lookups start together as soon as the lobby arrives, and none of them blocks the page.
  const seatedNames = useMemo(() => seatedUuidNames(row), [row]);
  const unknownUuids = useMemo(() => unresolvedEventUuids(events, seatedNames), [events, seatedNames]);
  const uuidQuery = useQuery(lobbyUuidNamesOptions(id, unknownUuids));
  const uuidNames = useMemo(() => ({ ...(uuidQuery.data ?? {}), ...seatedNames }), [uuidQuery.data, seatedNames]);
  const discordIds = useMemo(() => (row ? [...new Set([...(row.player_ids ?? []), row.host_id].filter((v): v is string => !!v))].sort() : []), [row]);
  const identitiesQuery = useQuery(lobbyIdentitiesOptions(id, discordIds));
  const identities = discordIds.length ? identitiesQuery.data : undefined;
  const linkedGameId = row?.linked_game_id ?? null;
  const codeQuery = useQuery(lobbyMatchCodeOptions(id, linkedGameId));
  const linkedCode = !linkedGameId ? null : codeQuery.isSuccess ? codeQuery.data ?? linkedGameId : codeQuery.isError ? linkedGameId : null;
  const resultQuery = useQuery(lobbyResultOptions(linkedGameId));
  const gamePlayers = useMemo(() => (linkedGameId ? (resultQuery.data ?? []).map((x) => x.player_name) : []), [linkedGameId, resultQuery.data]);

  /** Refresh everything on this page after an action changed the lobby. */
  const load = useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: lobbyKey(id) }),
      queryClient.invalidateQueries({ queryKey: ["lfg-lobby-result"] }),
    ]);
  }, [id, queryClient]);
  const reloadRow = useCallback(() => { void queryClient.invalidateQueries({ queryKey: lobbyRowOptions(id).queryKey }); }, [id, queryClient]);

  // Live updates refresh only the part that changed.
  useEffect(() => {
    const ch = supabase
      .channel(`lfg-lobby-${id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "active_async_matches", filter: `id=eq.${id}` }, () => void queryClient.invalidateQueries({ queryKey: lobbyRowOptions(id).queryKey }))
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "lobby_quick_chats", filter: `lobby_id=eq.${id}` }, () => void queryClient.invalidateQueries({ queryKey: lobbyChatsOptions(id).queryKey }))
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "lfg_lobby_events", filter: `lobby_id=eq.${id}` }, () => void queryClient.invalidateQueries({ queryKey: lobbyEventsOptions(id).queryKey }))
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [id, queryClient]);

  useEffect(() => {
    let active = true;
    const resolve = async (uid: string | null) => {
      setUserId(uid);
      if (!uid) {
        setMyIgn(null);
        setMyDiscordId(null);
        setIsAdmin(false);
        return;
      }
      const [{ data: ign }, { data: link }, { data: roles }] = await Promise.all([
        supabase.rpc("lfg_my_ign"),
        supabase.from("player_discord_map").select("discord_user_id").eq("claimed_by", uid).not("discord_user_id", "is", null).limit(1).maybeSingle(),
        supabase.from("user_roles").select("role").eq("user_id", uid),
      ]);
      if (!active) return;
      setMyIgn((ign as string | null) ?? null);
      setMyDiscordId(link?.discord_user_id ?? null);
      setIsAdmin((roles ?? []).some((r) => r.role === "admin" || (r.role as string) === "lfg_admin"));
    };
    supabase.auth.getSession().then(({ data }) => resolve(data.session?.user.id ?? null));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => resolve(s?.user.id ?? null));
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const seats = useMemo(() => (row ? seatsOf(row, identities?.names ?? {}, identities?.keys ?? {}, identities?.handles ?? {}, identities?.verified ?? {}) : []), [row, identities]);
  const titles = usePlayerTitlesFor([...seats.map((s) => s.playerKey), ...gamePlayers]);
  const season = row?.is_league ? row.season_num ?? row.season_id ?? null : null;
  const ratingKeys = useMemo(() => [...new Set(seats.flatMap((s) => (s.playerKey ? [s.playerKey] : [])))].sort(), [seats]);
  const ratings = useQuery(lobbyRatingsOptions(id, season, ratingKeys)).data ?? {};
  const detailsFailed = chatsQuery.isError || eventsQuery.isError || identitiesQuery.isError || uuidQuery.isError || resultQuery.isError;
  const me = { userId, discordId: myDiscordId, ign: myIgn };
  const member = row ? isMember(row, seats, me) : false;
  const isCasual = row?.league_status === "casual";
  const closed = row?.status === "cancelled" || row?.status === "expired";
  const canReport = isAdmin || (!isCasual && !closed);
  const canManage = row ? isHost(row, seats, me) || isAdmin : false;
  const canUpload = !!row && !!row.is_league && canReport && !linkedGameId && (seats.length >= 4 || row.status === "started");
  const [unlinkBusy, setUnlinkBusy] = useState(false);
  const unlink = async (mode: "delete" | "league_pending" | "casual") => {
    if (!row) return;
    const text = mode === "delete" && !linkedCode ? "Cancel this game and revert any SP it gave? No match is linked, so no Elo changes." : mode === "delete" ? "Fully delete the linked match and revert all Elo/SP? This cannot be undone." : mode === "league_pending" ? "Unlink the match, revert any League Elo and put this lobby back to League waiting for a screenshot? The match stays as a casual game." : "Turn this lobby into a casual game? League Elo is reverted and uploads are closed until an admin promotes it back to League.";
    if (!confirm(text)) return;
    setUnlinkBusy(true);
    try { await unlinkLobbyResult({ data: { lobbyId: row.id, mode } }); toast.success("Done"); void load(); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Could not unlink"); }
    finally { setUnlinkBusy(false); }
  };
  const promote = async () => {
    if (!row) return;
    setUnlinkBusy(true);
    try { await promoteLobbyToLeague({ data: { lobbyId: row.id } }); toast.success("Back to League — waiting for a screenshot"); void load(); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Could not promote"); }
    finally { setUnlinkBusy(false); }
  };


  const removeSeat = async (seat: Seat) => {
    if (!row || seat.host) return;
    if (!confirm(`Remove ${seat.name} from this lobby?`)) return;
    const removedWeb = seat.webUserId ? [seat.webUserId] : [];
    const removedDiscord = seat.discordId ? [seat.discordId] : [];
    const k = seat.name.trim().toLowerCase();
    const guests = (row.guest_players ?? []).filter((g) => g.trim().toLowerCase() !== k && leagueKey(g) !== seat.playerKey);
    const { data, error } = await supabase.rpc("lfg_update_lobby", {
      p_id: row.id,
      p_mode: row.mode ?? "",
      p_board: row.board_type ?? "",
      p_expansions: row.expansions ?? [],
      p_notes: row.message_text ?? "",
      p_password: row.lobby_password ?? "",
      p_expires_minutes: 0,
      p_guest_players: guests,
      p_remove_web_ids: removedWeb,
      p_remove_discord_ids: removedDiscord,
    });
    const res = data as { ok?: boolean; error?: string } | null;
    if (error || !res?.ok) return toast.error(res?.error ?? error?.message ?? "Could not remove that player");
    toast.success(`${seat.name} removed from the lobby`);
    void load();
  };

  const addPlayer = async () => {
    if (!row || !addName.trim()) return;
    setAddBusy(true);
    const { data, error } = await supabase.rpc("lfg_add_guest", { p_id: row.id, p_name: addName.trim() });
    setAddBusy(false);
    const res = data as { ok?: boolean; error?: string } | null;
    if (error || !res?.ok) return toast.error(res?.error ?? error?.message ?? "Could not add that player");
    toast.success(`${addName.trim()} added to the lobby`);
    setAddName("");
    void load();
  };

  const linkGame = async () => {
    if (!row || !linkCode.trim()) return;
    setLinkBusy(true);
    const { data, error } = await supabase.rpc("lfg_link_game" as never, { p_id: row.id, p_public_match_id: linkCode.trim() } as never);
    setLinkBusy(false);
    const res = data as { ok?: boolean; error?: string } | null;
    if (error || !res?.ok) return toast.error(res?.error ?? error?.message ?? "Could not link that match");
    await applyLeagueElo(row.id);
    toast.success("Result linked to this lobby");
    setLinkCode("");
    void load();
  };

  if (!row && rowQuery.isPending) {
    return (
      <Shell>
        <div className="flex justify-center py-20" role="status" aria-label="Loading lobby"><Loader2 className="size-6 animate-spin text-muted-foreground" /></div>
      </Shell>
    );
  }
  if (!row && rowQuery.isError) {
    return (
      <Shell>
        <Card className="p-10 text-center space-y-4">
          <p className="text-muted-foreground">This lobby couldn't be loaded. Check your connection and try again.</p>
          <Button onClick={() => void rowQuery.refetch()} disabled={rowQuery.isFetching}>
            {rowQuery.isFetching ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />} Try again
          </Button>
        </Card>
      </Shell>
    );
  }
  if (!row) {
    return (
      <Shell>
        <Card className="p-10 text-center text-muted-foreground">This lobby doesn't exist or you don't have access to it.</Card>
      </Shell>
    );
  }

  const full = seats.length >= 4;
  const hostName = seats.find((seat) => seat.host)?.name;
  const lobbyName = hostName && hostName !== UNKNOWN_NAME ? `${hostName}'s Game` : "New Match Open!";
  const live = (row.mode ?? "async").toLowerCase() === "live";
  const started = row.status === "started";
  const openLobby = ["pending_creation", "posting", "searching"].includes(row.status);
  const discordUrl = row.guild_id && row.channel_id && row.message_id ? `https://discord.com/channels/${row.guild_id}/${row.channel_id}/${row.message_id}` : null;
  const timeline = [
    { at: row.created_at, text: "Lobby created" },
    ...chats.map((c) => ({ at: c.created_at ?? row.created_at, text: `${c.sender_name}: ${CHAT_LABEL[c.message_code] ?? c.message_code}` })),
    ...events.map((e) => ({ at: e.created_at, text: resolveEventText(e.kind === "join" || e.kind === "leave" || !e.actor_name ? e.detail : `${e.detail} (by ${e.actor_name})`, uuidNames) })),
    ...(row.auto_start_at ? [{ at: row.auto_start_at, text: "Auto-start time" }] : []),
    ...(row.expires_at ? [{ at: row.expires_at, text: "Lobby expires" }] : []),
  ].sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime());

  return (
    <Shell>
      {(detailsFailed || rowQuery.isError) && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm">
          <span className="min-w-0 flex-1">{rowQuery.isError ? "Couldn't refresh this lobby, so it may be out of date." : "Some details on this page couldn't be loaded."}</span>
          <Button size="sm" variant="outline" className="shrink-0" onClick={() => void load()}><RefreshCw className="size-3.5" /> Try again</Button>
        </div>
      )}
      <RemovedNotice lobbyId={row.id} displayId={row.match_id ?? String(row.id)} seated={member} status={row.status} who={userId} />
      {row.is_league && (
        <div className="mb-4 space-y-3">
          {row.status === "started" && !row.linked_game_id && (isAdmin || (member && isOverdueLeague(row))) ? (
            <OverdueReportsList lobbyId={row.id} seatCount={seats.length}>
              <div className="flex flex-wrap items-center gap-3 border-t border-amber-500/30 pt-2">
                <p className="min-w-0 flex-1">{isAdmin && !(member && isOverdueLeague(row)) ? "Admin: add a player's Game History or record that the game wasn't played." : "This game started over 3 hours ago without a result. Was it played?"}</p>
                <Button asChild className="shrink-0">
                  <Link to="/lfg/$id/manualreport" params={{ id: String(row.id) }}>Report this game</Link>
                </Button>
              </div>
            </OverdueReportsList>
          ) : (
            <OverdueReportsList lobbyId={row.id} seatCount={seats.length} />
          )}
          {row.linked_game_id && <LeagueVoidPanel lobbyId={row.id} roster={seats.map((s) => s.name)} canVote={member} />}
        </div>
      )}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-3">
            <img src={live ? liveIcon.url : asyncIcon.url} alt={live ? "Live" : "ASync"} className="size-8 shrink-0 object-contain" />
            <h1 className="font-display text-3xl break-words">{lobbyName}</h1>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">Lobby {row.match_id ?? `#${row.id}`}</p>
          <p className="text-sm text-muted-foreground mt-1">
            {(row.mode ?? "async").toUpperCase()} · {row.board_type ?? "Board not set"}
            {[...(row.expansions ?? []), ...(row.modules ?? [])].length ? ` · ${[...(row.expansions ?? []), ...(row.modules ?? [])].join(", ")}` : ""}
          </p>
          <div className="mt-2"><LobbyFormatIcons row={row} /></div>
          {row.is_league && <div className="mt-3 max-w-[16rem]"><LeagueFormatImage at={row.started_at ?? row.created_at} /></div>}
        </div>
        <div className="flex flex-wrap gap-2">
          {row.is_league && (
            <span className="inline-flex items-center gap-1 rounded-full border border-primary/50 bg-primary/10 px-2.5 py-1 text-xs text-primary">
              <Trophy className="size-3.5" /> League · {row.league_status ?? "open"}
            </span>
          )}
          <span className="inline-flex items-center rounded-full border border-border/60 px-2.5 py-1 text-xs capitalize">{row.status}</span>
          <ReportIssueDialog key={linkedCode ?? "none"} lobbyId={row.id} matchId={linkedCode} voidTarget={row.is_league && row.linked_game_id ? { lobbyId: row.id, gameId: row.linked_game_id } : null} />
          {canManage && <CancelLobbyButton id={row.id} status={row.status} linked={!!row.linked_game_id} onCancelled={() => void load()} />}
          {isAdmin && closed && <ReopenLobbyButton id={row.id} onReopened={() => void load()} />}
          {canLeaveLobby(row, userId, myDiscordId) && <LeaveLobbyButton id={row.id} onLeft={() => void load()} />}
          <LobbyStartControls row={row} count={seats.length} member={member} onChanged={reloadRow} />
          {discordUrl && (
            <Button asChild size="sm" variant="outline"><a href={discordUrl} target="_blank" rel="noreferrer">Open in Discord</a></Button>
          )}
        </div>
      </div>
      <div className="max-w-md">
        {(member || canManage) ? (
          <LobbyPasswordRow row={row} canEdit={canManage} onSaved={() => void load()} />
        ) : (
          <p className="text-xs text-muted-foreground">Join this lobby to see its password.</p>
        )}
      </div>

      {row.message_text?.trim() && (
        <p className="text-sm text-muted-foreground">{row.message_text.replace(/<[^>]*>/g, "").trim()}</p>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2 bg-card/70 border-border/60 p-4 space-y-3">
          <h2 className="font-display text-lg flex items-center gap-2"><Users className="size-4" /> Players ({seats.length}/4)</h2>
          <div className="grid gap-2 sm:grid-cols-2">
            {Array.from({ length: 4 }).map((_, i) => {
              const seat = seats[i];
              return seat ? (
                <SeatCard
                  key={i}
                  seat={seat}
                  color={seat.playerKey ? colorForKey(titles, seat.playerKey) : undefined}
                  elo={row.is_league ? (seat.playerKey ? ratings[seat.playerKey] ?? 1000 : null) : null}
                  isAdmin={isAdmin}
                  onMapped={load}
                  lobbyId={row.id}
                  candidates={gamePlayers.filter((n) => !seats.some((x) => x.playerKey && leagueKey(n) === x.playerKey))}
                  onRemove={canManage && openLobby && !seat.host ? () => removeSeat(seat) : undefined}
                />
              ) : (
                <div key={i} className="rounded-lg border border-dashed border-border/60 p-4 text-sm text-muted-foreground">Open seat</div>
              );
            })}
          </div>
          {(canManage || member) && !full && openLobby && (
            <div className="flex gap-2 max-w-md">
              <Input value={addName} onChange={(e) => setAddName(e.target.value)} placeholder="Add player (in-game name)" className="h-9" />
              <Button size="sm" onClick={addPlayer} disabled={addBusy || !addName.trim()}>
                {addBusy ? <Loader2 className="size-4 animate-spin" /> : "Add player"}
              </Button>
            </div>
          )}
          {member && <p className="text-xs text-teal">You're recognised as a player in this lobby.</p>}
        </Card>

        <Card className="bg-card/70 border-border/60 p-4 space-y-3">
          <h2 className="font-display text-lg flex items-center gap-2"><Clock className="size-4" /> Activity</h2>
          <ol className="space-y-2 text-sm">
            {timeline.map((t, i) => (
              <li key={i} className="border-l-2 border-border/60 pl-3">
                <div className="text-xs text-muted-foreground">{fmt(t.at)}</div>
                <div>{t.text}</div>
              </li>
            ))}
          </ol>
          <p className="text-xs text-muted-foreground">Joins, leaves and setting changes are recorded from 8 Oct 2026 onwards.</p>
        </Card>
      </div>

      <Card className="bg-card/70 border-border/60 p-4 space-y-3">
        <h2 className="font-display text-lg flex items-center gap-2"><Upload className="size-4" /> Result</h2>
        {isCasual && <p className="text-sm text-muted-foreground">This lobby was turned into a casual game. It no longer takes League results.</p>}
        {isAdmin && (linkedCode || isCasual || (row.is_league && row.status === "started")) && (
          <div className="flex flex-wrap gap-2">
            {linkedCode && row.is_league && <Button size="sm" variant="outline" disabled={unlinkBusy} onClick={() => void unlink("league_pending")}>Unlink · back to League</Button>}
            {linkedCode && row.is_league && <Button size="sm" variant="outline" disabled={unlinkBusy} onClick={() => void unlink("casual")}>Make casual</Button>}
            {linkedCode && <Button size="sm" variant="destructive" disabled={unlinkBusy} onClick={() => void unlink("delete")}>Delete match &amp; unlink</Button>}
            {!linkedCode && !isCasual && row.is_league && row.status === "started" && <>
              <Button size="sm" variant="outline" disabled={unlinkBusy} onClick={() => void unlink("casual")}>Make casual</Button>
            </>}
            {isCasual && <Button size="sm" disabled={unlinkBusy} onClick={() => void promote()}>Promote to League</Button>}
          </div>
        )}
        {linkedCode ? (
          row.linked_game_id ? (
            <div className="space-y-2">
              <LobbyLinkedResult gameId={row.linked_game_id} code={linkedCode} isLeague={!!row.is_league} seats={seats} titles={titles} />
              <Button size="sm" variant="outline" onClick={() => setDoneInfo({ matchId: linkedCode, already: true })}>Add end board details</Button>
            </div>
          ) : (
            <p className="text-sm">Linked result: <Link to="/match/$matchId" params={{ matchId: linkedCode }} className="text-primary underline underline-offset-2">{linkedCode}</Link></p>
          )
        ) : linkedGameId ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground" role="status"><Loader2 className="size-4 animate-spin" /> Loading the linked result…</div>
        ) : !row.is_league ? (
          <p className="text-sm text-muted-foreground">Casual lobbies don't take result uploads here. Upload the game on the upload page.</p>
        ) : !(full || started) ? (
          <p className="text-sm text-muted-foreground">The result upload opens once the lobby is full or started.</p>
        ) : !canReport ? (
          isCasual ? null : <p className="text-sm text-muted-foreground">This lobby is closed.</p>
        ) : (
          <div className="space-y-3">
            {!userId && <p className="text-sm text-muted-foreground"><Link to="/auth" className="text-primary underline">Sign in</Link> to submit the result.</p>}
            {canUpload && (
              <>
                <LobbyResultUpload
                  row={row}
                  seats={seats}
                  userId={userId}
                  onDone={(matchId, already) => {
                    setDoneInfo({ matchId: matchId ?? null, already: !!already });
                    void load();
                  }}
                />
              </>
            )}
            <p className="text-xs text-muted-foreground">Already uploaded it? Paste the match ID (for example SPICE-CORIOLIS-8930) to link it:</p>
            <div className="flex gap-2 max-w-md">
              <Input value={linkCode} onChange={(e) => setLinkCode(e.target.value)} placeholder="Match ID" />
              <Button onClick={linkGame} disabled={linkBusy || !linkCode.trim()}>
                {linkBusy ? <Loader2 className="size-4 animate-spin" /> : <Link2 className="size-4" />} Link
              </Button>
            </div>
          </div>
        )}
      </Card>
      <Dialog open={!!doneInfo} onOpenChange={(o) => { if (!o) setDoneInfo(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{doneInfo?.already ? "This game was already uploaded" : "Match recorded!"}</DialogTitle>
            <DialogDescription>
              {doneInfo?.already
                ? `Someone already uploaded the result for this lobby${doneInfo.matchId ? ` (#${doneInfo.matchId})` : ""}, so yours wasn't saved twice. You can still add more details — like High Council seats, Swordmaster, or combat info — on the match page.`
                : "Your match is saved and the leaderboard is updated. Want to add more details — like High Council seats, Swordmaster, or combat info? Visit the match page to edit manually or upload an endboard screenshot for automatic analysis."}
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col sm:flex-row gap-2 mt-2">
            {doneInfo?.matchId && (
              <Button className="flex-1" onClick={() => { const id = doneInfo.matchId!; setDoneInfo(null); void navigate({ to: "/match/$matchId", params: { matchId: id } }); }}>
                Add match details
              </Button>
            )}
            <Button variant="outline" className="flex-1" onClick={() => setDoneInfo(null)}>Maybe later</Button>
          </div>
        </DialogContent>
      </Dialog>
    </Shell>
  );
}

function SeatCard({ seat, color, elo, isAdmin, onMapped, onRemove, lobbyId, candidates }: { seat: Seat; color?: string; elo: number | null; isAdmin: boolean; onMapped: () => void; onRemove?: () => void; lobbyId: number; candidates: string[] }) {
  const lastSeen = useLastSeen([seat.web ? seat.webUserId : null]);
  const [open, setOpen] = useState(false);
  const [subOpen, setSubOpen] = useState(false);
  const [subName, setSubName] = useState("");
  const [transferSp, setTransferSp] = useState(true);
  const substitute = useServerFn(substituteLobbyPlayer);
  const doSub = async () => {
    const oldKey = seat.playerKey ?? seat.name;
    if (!subName.trim() || !confirm(`Replace ${seat.name} with ${subName.trim()} in this lobby?${transferSp ? " Start SP moves to the new player." : ""}`)) return;
    setBusy(true);
    try {
      const res = await substitute({ data: { lobbyId, oldKey, newKey: subName.trim(), transferSp } });
      toast.success(`${seat.name} replaced by ${subName.trim()} · ${res?.sp_awards_moved ?? 0} SP awards moved`);
      setSubOpen(false);
      onMapped();
    } catch (e) { toast.error(e instanceof Error ? e.message : "Could not substitute"); }
    finally { setBusy(false); }
  };
  const [ign, setIgn] = useState("");
  const [handle, setHandle] = useState("");
  const [busy, setBusy] = useState(false);
  const save = async () => {
    if (!seat.discordId || !ign.trim()) return;
    if (!confirm(`Have you verified this Discord account and ${ign.trim()} belong to the same person? This replaces any previous IGN linked to this Discord account.`)) return;
    setBusy(true);
    const { data, error } = await supabase.rpc("lfg_admin_map_discord" as never, {
      p_discord_user_id: seat.discordId,
      p_discord_username: handle.trim().replace(/^@/, ""),
      p_player_key: ign.trim(),
      p_display_name: ign.trim(),
    } as never);
    setBusy(false);
    const res = data as { ok?: boolean; error?: string; previous_player_key?: string | null } | null;
    if (error || !res?.ok) return toast.error(res?.error ?? error?.message ?? "Could not save the link");
    const moved = res.previous_player_key && res.previous_player_key !== ign.trim().toLowerCase();
    toast.success(moved ? `Discord link moved from ${res.previous_player_key} to ${ign.trim()}` : `Discord account linked to ${ign.trim()}`);
    setOpen(false);
    onMapped();
  };

  return (
    <div className="rounded-lg border border-border/60 bg-background/40 p-3 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          {seat.web && <Globe className="size-3.5 text-teal shrink-0" />}
          {seat.playerKey && seat.name !== UNKNOWN_NAME ? (
            <Link to="/players/$key" params={{ key: seat.playerKey }} className="truncate font-medium hover:underline" style={{ color }}>{seat.name}</Link>
          ) : (
            <span className="truncate italic text-muted-foreground">{seat.name}</span>
          )}
          {seat.host && <span className="rounded-full border border-border/60 px-1.5 text-[10px] uppercase text-muted-foreground">Host</span>}
          {seat.web && seat.webUserId && <PresenceDot lastSeen={lastSeen[seat.webUserId]} withLabel />}
        </div>
        <div className="flex items-center gap-1">
          {elo !== null && <span className="text-xs tabular-nums text-primary">{Math.round(elo)} Elo</span>}
          {onRemove && (
            <Button size="icon" variant="ghost" className="size-7 text-muted-foreground hover:text-destructive" onClick={onRemove} aria-label={`Remove ${seat.name}`} title="Remove from lobby">
              <UserMinus className="size-3.5" />
            </Button>
          )}
        </div>
      </div>
      <div className="flex flex-wrap gap-1 text-[11px] text-muted-foreground">
        {seat.discord && <span className="rounded border border-border/60 px-1.5">Discord{seat.discordHandle ? ` @${seat.discordHandle}` : ""}</span>}
        {seat.web && <span className="rounded border border-border/60 px-1.5">Website</span>}
        {seat.guest && <span className="rounded border border-border/60 px-1.5">Guest (not linked)</span>}
        {seat.substitutedFor && <span className="rounded border border-primary/50 px-1.5 text-primary">Played instead of {seat.substitutedFor}</span>}
      </div>
      {isAdmin && (seat.playerKey || seat.name !== UNKNOWN_NAME) && (subOpen ? (
        <div className="space-y-2 rounded border border-border/60 p-2">
          <div className="text-xs text-muted-foreground">Who actually played in this seat?</div>
          {candidates.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {candidates.map((c) => (
                <Button key={c} size="sm" variant={subName === c ? "default" : "outline"} className="h-7 px-2 text-xs" onClick={() => setSubName(c)}>{c}</Button>
              ))}
            </div>
          )}
          <Input value={subName} onChange={(e) => setSubName(e.target.value)} placeholder="In-game name" className="h-8" />
          <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={transferSp} onChange={(e) => setTransferSp(e.target.checked)} />Move this lobby's start SP to them</label>
          <div className="flex gap-2">
            <Button size="sm" onClick={() => void doSub()} disabled={busy || !subName.trim()}>{busy ? <Loader2 className="size-3.5 animate-spin" /> : "Substitute"}</Button>
            <Button size="sm" variant="ghost" onClick={() => setSubOpen(false)}>Cancel</Button>
          </div>
        </div>
      ) : (
        <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => { setSubName(candidates[0] ?? ""); setSubOpen(true); }}>Substitute player</Button>
      ))}
      {isAdmin && seat.discordId && (
        open ? (
          <div className="flex gap-2">
            <Input value={ign} onChange={(e) => setIgn(e.target.value)} placeholder="Correct in-game name" className="h-8" />
            <Input value={handle} onChange={(e) => setHandle(e.target.value)} placeholder="Discord name (optional)" className="h-8" />
            <Button size="sm" onClick={save} disabled={busy || !ign.trim()}>{busy ? <Loader2 className="size-3.5 animate-spin" /> : "Save"}</Button>
          </div>
        ) : (
          <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => { setIgn(seat.playerKey ?? ""); setHandle(seat.discordHandle ?? ""); setOpen(true); }}>
            Fix in-game name link
          </Button>
        )
      )}
    </div>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-1 container mx-auto max-w-5xl px-4 py-8 space-y-5">
        <Link to="/lfg" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" /> Back to LFG
        </Link>
        {children}
      </main>
    </div>
  );
}
