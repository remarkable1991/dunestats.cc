/** Pure helpers for loading a lobby page; safe to import anywhere. */

export const LOBBY_TIMEOUT_MS = 12_000;

const UUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

/** Rejects when a request stalls, so the page can offer a retry instead of spinning forever. */
export function withTimeout<T>(work: PromiseLike<T>, ms = LOBBY_TIMEOUT_MS): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("The request took too long")), ms);
    Promise.resolve(work).then(
      (value) => { clearTimeout(timer); resolve(value); },
      (error: unknown) => { clearTimeout(timer); reject(error instanceof Error ? error : new Error(String(error))); },
    );
  });
}

/** Awaits a database read with a timeout and turns its returned error into a thrown one. */
export async function settle<T>(query: PromiseLike<{ data: T; error: unknown }>, ms = LOBBY_TIMEOUT_MS): Promise<T> {
  const { data, error } = await withTimeout(query, ms);
  if (error) throw error instanceof Error ? error : new Error((error as { message?: string }).message ?? "Request failed");
  return data;
}

/** Names of seated website players, keyed by lowercase account id. */
export function seatedUuidNames(row: { web_player_ids?: (string | null)[] | null; web_player_names?: (string | null)[] | null } | null) {
  const names: Record<string, string> = {};
  (row?.web_player_ids ?? []).forEach((uid, i) => {
    const name = row?.web_player_names?.[i]?.trim();
    if (uid && name) names[uid.toLowerCase()] = name;
  });
  return names;
}

/** Account ids mentioned in activity text that the seated players do not explain; lowercase, unique, sorted. */
export function unresolvedEventUuids(events: { actor_name: string | null; detail: string | null }[], known: Record<string, string>) {
  const found = new Set<string>();
  for (const e of events) {
    for (const id of `${e.actor_name ?? ""} ${e.detail ?? ""}`.match(UUID_RE) ?? []) {
      const key = id.toLowerCase();
      if (!known[key]) found.add(key);
    }
  }
  return [...found].sort();
}

/** Replace raw account ids in activity text with the player's name when it is known. */
export function resolveEventText(text: string, names: Record<string, string>) {
  return text.replace(UUID_RE, (id) => names[id.toLowerCase()] ?? id);
}

/** Lowercase, unique, sorted player keys, so equal sets share one cached lookup. */
export function titleKeys(keys: (string | null | undefined)[]) {
  return [...new Set(keys.flatMap((k) => { const v = k?.toLowerCase().trim(); return v ? [v] : []; }))].sort();
}
