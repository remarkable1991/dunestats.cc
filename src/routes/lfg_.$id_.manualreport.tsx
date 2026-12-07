import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeft, Loader2 } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { loadLobbyIdentities } from "@/lib/lfg-identity-loader";
import { type LfgRow, SELECT_COLS, UNKNOWN_NAME, isMember, seatsOf } from "@/lib/lfg-seats";
import { isOverdueLeague } from "@/lib/lfg-overdue";
import { OverdueReportForm, OverdueReportsList } from "@/components/OverdueLeague";

export const Route = createFileRoute("/lfg_/$id_/manualreport")({
  head: ({ params }) => ({
    meta: [
      { title: `Report lobby #${params.id} manually · Strategy Arena LFG` },
      { name: "description", content: "Upload your Game History screenshot for a League game without a result, or report that it wasn't played." },
      { property: "og:title", content: `Report lobby #${params.id} manually · Strategy Arena LFG` },
      { property: "og:description", content: "Upload your Game History screenshot for this League game, or report that it wasn't played." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ManualReportPage,
});

type Identities = Awaited<ReturnType<typeof loadLobbyIdentities>>;

function ManualReportPage() {
  const { id } = Route.useParams();
  const lobbyId = Number(id);
  const [row, setRow] = useState<LfgRow | null>(null);
  const [identities, setIdentities] = useState<Identities | null>(null);
  const [loading, setLoading] = useState(true);
  const [me, setMe] = useState<{ userId: string | null; discordId: string | null; ign: string | null; admin: boolean; ready: boolean }>({ userId: null, discordId: null, ign: null, admin: false, ready: false });

  const load = useCallback(async () => {
    const { data } = Number.isInteger(lobbyId) && lobbyId > 0
      ? await supabase.from("active_async_matches").select(SELECT_COLS).eq("id", lobbyId).maybeSingle()
      : { data: null };
    const r = (data as unknown as LfgRow) ?? null;
    // Names are resolved before anything renders, so the player list never shows unresolved seats.
    const ids = r ? [...new Set([...(r.player_ids ?? []), r.host_id].filter((x): x is string => !!x))] : [];
    const resolved = ids.length ? await loadLobbyIdentities(ids).catch(() => null) : null;
    setRow(r);
    setIdentities(resolved);
    setLoading(false);
  }, [lobbyId]);
  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    let active = true;
    const resolve = async (uid: string | null) => {
      if (!uid) { if (active) setMe({ userId: null, discordId: null, ign: null, admin: false, ready: true }); return; }
      const [{ data: ign }, { data: link }, { data: roles }] = await Promise.all([
        supabase.rpc("lfg_my_ign"),
        supabase.from("player_discord_map").select("discord_user_id").eq("claimed_by", uid).not("discord_user_id", "is", null).limit(1).maybeSingle(),
        supabase.from("user_roles").select("role").eq("user_id", uid),
      ]);
      if (!active) return;
      setMe({
        userId: uid, discordId: link?.discord_user_id ?? null, ign: (ign as string | null) ?? null, ready: true,
        admin: (roles ?? []).some((r) => r.role === "admin" || (r.role as string) === "lfg_admin"),
      });
    };
    void supabase.auth.getSession().then(({ data }) => resolve(data.session?.user.id ?? null));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => void resolve(s?.user.id ?? null));
    return () => { active = false; sub.subscription.unsubscribe(); };
  }, []);

  const seats = useMemo(() => (row ? seatsOf(row, identities?.names ?? {}, identities?.keys, identities?.handles, identities?.verified) : []), [row, identities]);
  const seatNames = useMemo(() => seats.map((s) => s.name).filter((n) => n !== UNKNOWN_NAME), [seats]);
  const member = row ? isMember(row, seats, me) : false;
  const label = row?.match_id ?? `#${id}`;

  let body: React.ReactNode;
  if (loading || !me.ready) {
    body = <p className="flex items-center gap-2 text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Loading…</p>;
  } else if (!row) {
    body = <p>This lobby could not be found.</p>;
  } else if (!row.is_league) {
    body = <p>Manual reports are only for League games. This is a casual lobby.</p>;
  } else if (row.linked_game_id || row.status !== "started") {
    body = <p>This game no longer needs a report{row.linked_game_id ? " — its result is already uploaded" : ""}.</p>;
  } else if (!me.userId) {
    body = (
      <div className="space-y-3">
        <p>Sign in to report this game.</p>
        <Button asChild><Link to="/auth">Sign in</Link></Button>
      </div>
    );
  } else if (me.admin) {
    body = seatNames.length
      ? <OverdueReportForm lobbyId={row.id} format={row} seatNames={seatNames} />
      : <p>The players in this lobby could not be identified, so a report can't be recorded for them.</p>;
  } else if (!member) {
    body = <p>Only players seated in this lobby can report it.</p>;
  } else if (!isOverdueLeague(row)) {
    body = <p>You can report this game here once it is 3 hours old. Until then, upload the end-of-game screenshot on the lobby.</p>;
  } else {
    body = <OverdueReportForm lobbyId={row.id} format={row} />;
  }

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-1 container mx-auto max-w-2xl px-4 py-8 space-y-5">
        <Link to="/lfg/$id" params={{ id }} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" /> Back to the lobby
        </Link>
        <header>
          <h1 className="font-display text-3xl break-words">Report League lobby {label}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            No result was uploaded for this game. Add a screenshot of your Game History so the admins can confirm what happened.
          </p>
          {seatNames.length > 0 && <p className="mt-1 text-sm text-muted-foreground">Players: {seatNames.join(", ")}</p>}
        </header>
        {body}
        {row?.is_league && <OverdueReportsList lobbyId={row.id} seatCount={seats.length} />}
      </main>
    </div>
  );
}
