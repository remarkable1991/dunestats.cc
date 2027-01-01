import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Link, useLocation } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { personalRecapOptions } from "@/lib/personal-recap-query";
import { PersonalRecap } from "@/components/PersonalRecap";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
const REFERENCE = "personal-2026";
export function RecapPopup({ userId, blocked }: { userId: string; blocked: boolean }) {
  const location = useLocation();
  const [dismissed, setDismissed] = useState(false);
  const eligible = useQuery({ queryKey: ["recap-invitation",userId], staleTime: 60000, queryFn: async () => {
    const [seen, claims] = await Promise.all([
      supabase.from("user_dismissed_notifications").select("reference_id").eq("user_id",userId).eq("notification_type","recap").eq("reference_id",REFERENCE),
      supabase.from("player_ratings").select("player_key").eq("claimed_by",userId).order("games_played",{ascending:false}).limit(1),
    ]);
    if(seen.error || claims.error) throw new Error("Could not check recap availability");
    return seen.data.length ? null : claims.data[0]?.player_key ?? null;
  } });
  const mayOpen = !blocked && !dismissed && !location.pathname.startsWith("/recap/");
  const recap = useQuery({ ...personalRecapOptions(eligible.data ?? ""), enabled: !!eligible.data && mayOpen });
  const dismiss = useMutation({ mutationFn: async () => { const {error} = await supabase.rpc("dismiss_user_notification",{p_notification_type:"recap",p_reference_id:REFERENCE}); if(error) throw error; }, onSuccess: ()=>setDismissed(true) });
  return <Dialog open={mayOpen && !!recap.data && recap.data.games > 0} onOpenChange={o=>{if(!o) dismiss.mutate();}}>
    <DialogContent className="max-w-3xl max-h-[90dvh] flex flex-col">
      <DialogHeader className="shrink-0"><DialogTitle className="font-display text-sand">Your 2026 Recap</DialogTitle><DialogDescription>Your personal year in review. Reopen it any time from your profile.</DialogDescription></DialogHeader>
      <div className="min-h-0 overflow-y-auto pr-1">{recap.data && <PersonalRecap recap={recap.data} />}</div>
      <DialogFooter className="shrink-0 gap-2"><Button variant="ghost" disabled={dismiss.isPending} onClick={()=>dismiss.mutate()}>Got it</Button><Button asChild onClick={()=>dismiss.mutate()}><Link to="/recap/2026" search={{player:eligible.data ?? undefined}}>Open recap page</Link></Button></DialogFooter>
      {dismiss.isError && <p className="text-xs text-destructive">Could not save dismissal. Please try again.</p>}
    </DialogContent>
  </Dialog>;
}
