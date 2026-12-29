import { keepPreviousData, queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { loadLobbyIdentities } from "@/lib/lfg-identity-loader";
import { type LfgRow, SELECT_COLS, leagueKey } from "@/lib/lfg-seats";
import { settle, withTimeout } from "@/lib/lfg-lobby-load";

export type LobbyChat = { id: string; sender_name: string; message_code: string; created_at: string | null };
export type LobbyEvent = { id: string; actor_name: string | null; kind: string; detail: string; created_at: string };
export type LobbyResultRow = { placement: number; player_name: string; leader_name: string | null; points: number; elo_delta: number | null; elo_delta_overall: number | null };

/** Every lobby query shares this prefix, so one invalidation refreshes the whole page. */
export const lobbyKey = (id: string) => ["lfg-lobby", id] as const;

export const lobbyRowOptions = (id: string) => queryOptions({
  queryKey: [...lobbyKey(id), "row"],
  retry: false, // the database client already retries dropped connections
  queryFn: async () => {
    const lobbyId = Number(id);
    if (!Number.isInteger(lobbyId)) return null;
    const data = await settle(supabase.from("active_async_matches").select(SELECT_COLS).eq("id", lobbyId).maybeSingle());
    return (data as unknown as LfgRow | null) ?? null;
  },
});

export const lobbyChatsOptions = (id: string) => queryOptions({
  queryKey: [...lobbyKey(id), "chats"],
  retry: false, // the database client already retries dropped connections
  queryFn: async () => {
    const data = await settle(supabase.from("lobby_quick_chats").select("id,sender_name,message_code,created_at").eq("lobby_id", Number(id)).order("created_at", { ascending: true }));
    return (data as LobbyChat[] | null) ?? [];
  },
});

export const lobbyEventsOptions = (id: string) => queryOptions({
  queryKey: [...lobbyKey(id), "events"],
  retry: false, // the database client already retries dropped connections
  queryFn: async () => {
    const data = await settle(supabase.from("lfg_lobby_events" as never).select("id,actor_name,kind,detail,created_at").eq("lobby_id", Number(id)).order("created_at", { ascending: true }));
    return (data as unknown as LobbyEvent[] | null) ?? [];
  },
});

/** Names for account ids in the activity text: claimed players first, usernames as fallback. */
export const lobbyUuidNamesOptions = (id: string, uuids: string[]) => queryOptions({
  queryKey: [...lobbyKey(id), "uuid-names", uuids],
  enabled: uuids.length > 0,
  staleTime: 5 * 60_000,
  placeholderData: keepPreviousData,
  queryFn: async () => {
    const [claims, profs] = await Promise.all([
      settle(supabase.from("player_discord_map").select("claimed_by,display_name,player_key").in("claimed_by", uuids)),
      settle(supabase.from("profiles").select("id,username").in("id", uuids)),
    ]);
    const names: Record<string, string> = {};
    for (const p of profs ?? []) if (p.username) names[p.id.toLowerCase()] = p.username;
    for (const c of claims ?? []) {
      const label = c.display_name?.trim() || c.player_key?.trim();
      if (c.claimed_by && label) names[c.claimed_by.toLowerCase()] = label;
    }
    return names;
  },
});

export const lobbyIdentitiesOptions = (id: string, discordIds: string[]) => queryOptions({
  queryKey: [...lobbyKey(id), "identities", discordIds],
  enabled: discordIds.length > 0,
  staleTime: 60_000,
  placeholderData: keepPreviousData,
  retry: false, // the database client already retries dropped connections
  queryFn: () => withTimeout(loadLobbyIdentities(discordIds)),
});

export const lobbyMatchCodeOptions = (id: string, gameId: string | null) => queryOptions({
  queryKey: [...lobbyKey(id), "match-code", gameId],
  enabled: !!gameId,
  staleTime: 5 * 60_000,
  queryFn: async () => {
    const data = await settle(supabase.from("games").select("public_match_id").eq("id", gameId ?? "").maybeSingle());
    return data?.public_match_id ?? null;
  },
});

/** Standings of a linked match; the roster card and the result card read the same cached rows. */
export const lobbyResultOptions = (gameId: string | null) => queryOptions({
  queryKey: ["lfg-lobby-result", gameId],
  enabled: !!gameId,
  staleTime: 60_000,
  queryFn: async () => {
    const data = await settle(supabase.from("game_results").select("placement,player_name,leader_name,points,elo_delta,elo_delta_overall").eq("game_id", gameId ?? "").order("placement"));
    return (data as LobbyResultRow[] | null) ?? [];
  },
});

export const lobbyLeagueDeltasOptions = (gameId: string | null, isLeague: boolean) => queryOptions({
  queryKey: ["lfg-lobby-result", gameId, "league"],
  enabled: !!gameId && isLeague,
  staleTime: 60_000,
  queryFn: async () => {
    const data = await settle(supabase.from("league_match_rating_deltas" as never).select("player_key,elo_delta,rank_before,rank_after").eq("game_id", gameId ?? ""));
    return (data as unknown as { player_key: string; elo_delta: number; rank_before: number | null; rank_after: number | null }[] | null) ?? [];
  },
});

export const lobbyRatingsOptions = (id: string, season: number | null, keys: string[]) => queryOptions({
  queryKey: [...lobbyKey(id), "ratings", season, keys],
  enabled: !!season && keys.length > 0,
  staleTime: 30_000,
  placeholderData: keepPreviousData,
  queryFn: async () => {
    const data = await settle(supabase.from("player_league_ratings").select("player_key,elo").eq("season", season ?? 0).in("player_key", keys));
    const next: Record<string, number> = {};
    for (const r of data ?? []) next[leagueKey(r.player_key)] = Number(r.elo);
    return next;
  },
});
