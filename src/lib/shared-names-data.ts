import { supabase } from "@/integrations/supabase/client";
import type { SharedName } from "@/lib/shared-names";

let cache: { at: number; list: SharedName[] } | null = null;

/** Public watch list of shared in-game names; cached briefly. A failed read returns the last known list. */
export async function loadSharedNames(): Promise<SharedName[]> {
  if (cache && Date.now() - cache.at < 60_000) return cache.list;
  const { data, error } = await supabase.from("shared_player_names").select("id,name_key,player_key,display_name,note").order("name_key").order("created_at");
  if (error) {
    if (cache) return cache.list;
    throw new Error("Could not check shared player names. Please try again before submitting.");
  }
  const list = (data ?? []).map((r) => ({ id: r.id, nameKey: r.name_key, playerKey: r.player_key, displayName: r.display_name, note: r.note }));
  cache = { at: Date.now(), list };
  return list;
}
export function invalidateSharedNames(): void { cache = null; }
