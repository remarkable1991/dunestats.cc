import { supabase } from "@/integrations/supabase/client";
import { resolveLobbyIdentities } from "@/lib/lfg-identities";

export async function loadLobbyIdentities(ids: string[]) {
  // Both lookups run together; directory entries are only used for ids without a verified mapping.
  const [{ data: maps, error }, { data: directory }] = await Promise.all([
    supabase.from("player_discord_map")
      .select("discord_user_id,player_key,display_name,discord_username").in("discord_user_id", ids),
    supabase.from("discord_guild_members")
      .select("discord_user_id,suggested_player_key,display_name,discord_username,global_name").in("discord_user_id", ids),
  ]);
  if (error) throw error;
  const missing = new Set(ids.filter((id) => !maps?.some((map) => map.discord_user_id === id && map.player_key)));
  const members = (directory ?? []).filter((m) => missing.has(m.discord_user_id));
  return resolveLobbyIdentities(ids, maps ?? [], members);
}
