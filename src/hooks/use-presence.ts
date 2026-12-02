import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

const BEAT_MS = 2 * 60_000;

/** Records that the signed-in user is on the site: on load, every 2 minutes while the tab is visible, and on return to the tab. */
export function usePresenceHeartbeat() {
  useEffect(() => {
    if (typeof window === "undefined") return;
    let last = 0;
    const beat = async () => {
      if (document.visibilityState !== "visible" || Date.now() - last < BEAT_MS - 5_000) return;
      const { data } = await supabase.auth.getSession();
      if (!data.session?.user) return;
      last = Date.now();
      await supabase.rpc("touch_presence" as never);
    };
    void beat();
    const t = window.setInterval(beat, BEAT_MS);
    const onVis = () => void beat();
    document.addEventListener("visibilitychange", onVis);
    const { data: sub } = supabase.auth.onAuthStateChange((e) => { if (e === "SIGNED_IN") { last = 0; void beat(); } });
    return () => { window.clearInterval(t); document.removeEventListener("visibilitychange", onVis); sub.subscription.unsubscribe(); };
  }, []);
}

/** Last-seen timestamps for the given user ids, refreshed every minute. */
export function useLastSeen(userIds: (string | null | undefined)[]) {
  const ids = [...new Set(userIds.filter((x): x is string => !!x))].sort();
  const key = ids.join(",");
  const [map, setMap] = useState<Record<string, string>>({});
  const [, tick] = useState(0);
  useEffect(() => {
    if (!ids.length) { setMap({}); return; }
    let off = false;
    const load = async () => {
      const { data } = await supabase.from("user_presence" as never).select("user_id,last_seen_at").in("user_id", ids);
      if (off) return;
      const m: Record<string, string> = {};
      for (const r of (data as { user_id: string; last_seen_at: string }[] | null) ?? []) m[r.user_id] = r.last_seen_at;
      setMap(m);
      tick((n) => n + 1);
    };
    void load();
    const t = window.setInterval(load, 60_000);
    return () => { off = true; window.clearInterval(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return map;
}
