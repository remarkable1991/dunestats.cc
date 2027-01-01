import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { Suspense, useEffect, useState } from "react";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { Navbar } from "@/components/Navbar";
import { Button } from "@/components/ui/button";
import { PersonalRecap } from "@/components/PersonalRecap";
import { personalRecapOptions } from "@/lib/personal-recap-query";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/recap/2026")({
  validateSearch: (s: Record<string, unknown>): { player?: string } => typeof s["player"] === "string" && s["player"].trim() ? { player: s["player"].trim().slice(0,120) } : {},
  loaderDeps: ({ search }) => ({ player: search.player }),
  loader: async ({ context, deps }) => { if (deps.player) await context.queryClient.ensureQueryData(personalRecapOptions(deps.player)); },
  head: () => ({ meta: [
    { title: "Your 2026 recap · Dune Stats" }, { name: "description", content: "Your personal Dune: Imperium year in review: games, Elo highlights, tournaments, rivals and daily streaks." },
    { property: "og:title", content: "Your 2026 recap · Dune Stats" }, { property: "og:description", content: "Revisit your 2026 Dune: Imperium games, rivals and milestones." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" },
  ] }),
  pendingComponent: () => <div className="p-10 text-center" role="status">Preparing your 2026 recap…</div>,
  errorComponent: ({ reset }) => { const router = useRouter(); return <div className="p-10 text-center space-y-4"><p>Your recap could not be loaded.</p><Button onClick={() => { void router.invalidate(); reset(); }}>Try again</Button></div>; },
  notFoundComponent: () => <p className="p-10 text-center">No recap found for this player.</p>,
  component: RecapPage,
});
function RecapResult({ player }: { player: string }) {
  const { data } = useSuspenseQuery(personalRecapOptions(player));
  return data ? <PersonalRecap recap={data} /> : <p className="text-muted-foreground">No recorded games or tournament results found for this player.</p>;
}
function RecapPage() {
  const { player } = Route.useSearch();
  const [session, setSession] = useState<{ id: string } | null | undefined>(undefined);
  useEffect(() => { let live = true; void supabase.auth.getSession().then(({ data })=>{ if(live) setSession(data.session?.user ?? null); }); return ()=>{live=false;}; },[]);
  const claims = useQuery({ queryKey: ["recap-claims",session?.id], enabled: !!session?.id,
    queryFn: async () => { const {data,error} = await supabase.from("player_ratings").select("player_key,display_name").eq("claimed_by",session!.id).order("games_played",{ascending:false}); if(error) throw error; return [...new Map((data ?? []).map(r=>[r.player_key,r])).values()]; }, staleTime: 60000 });
  const selected = player ?? claims.data?.[0]?.player_key;
  return <div className="min-h-screen"><Navbar /><main className="max-w-3xl mx-auto px-4 py-8">
    <div className="flex items-center justify-between gap-3 mb-6"><h1 className="font-display text-2xl sm:text-3xl text-sand">2026 Recap</h1><Button asChild variant="ghost" size="sm"><Link to="/profile">My profile</Link></Button></div>
    {(claims.data?.length ?? 0) > 1 && <div className="flex flex-wrap gap-2 mb-6">{claims.data?.map(c=><Button asChild variant={selected===c.player_key?"default":"outline"} size="sm" key={c.player_key}><Link to="/recap/2026" search={{player:c.player_key}}>{c.display_name}</Link></Button>)}</div>}
    {selected ? <Suspense fallback={<p role="status">Preparing your 2026 recap…</p>}><RecapResult player={selected} /></Suspense> : session === undefined || claims.isLoading ? <p role="status">Finding your player profile…</p> : session === null ? <div className="space-y-4"><p className="text-muted-foreground">Sign in to open your personal 2026 recap.</p><Button asChild><Link to="/auth" search={{next:"/recap/2026"}}>Sign in</Link></Button></div> : claims.isError ? <div className="space-y-3"><p>Your player names could not be loaded.</p><Button onClick={()=>void claims.refetch()}>Try again</Button></div> : <div className="space-y-4"><p className="text-muted-foreground">Claim your in-game name to see your personal recap.</p><Button asChild><Link to="/claim">Claim your name</Link></Button></div>}
  </main></div>;
}
