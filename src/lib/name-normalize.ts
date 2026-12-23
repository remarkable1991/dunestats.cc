import { supabase } from "@/integrations/supabase/client";
import { loadSharedNames } from "@/lib/shared-names-data";
import { isSharedName } from "@/lib/shared-names";

/**
 * Build a normalized "shape" key for fuzzy matching: lowercased, with
 * commonly confused glyphs collapsed (l/I/1, O/0, rn/m, vv/w, etc.) and
 * non-alphanumerics stripped. OCR artifacts like "lfcazn" vs "Ifcazn"
 * produce the same shape and resolve to the master spelling.
 */
function shapeKey(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/rn/g, "m")
    .replace(/vv/g, "w")
    .replace(/[li1|!\]\[]/g, "i")
    .replace(/[o0]/g, "o")
    .replace(/[^a-z0-9]/g, "");
}

let cache: { at: number; names: string[]; aliases: Map<string, string> } | null = null;

const PAGE_SIZE = 1000;

/** PostgREST caps each response at 1,000 rows regardless of a larger limit. */
async function fetchAllPages<T>(fetchPage: (from: number, to: number) => PromiseLike<{ data: T[] | null }>): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data } = await fetchPage(from, from + PAGE_SIZE - 1);
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE_SIZE) return rows;
  }
}

async function loadMasterData(): Promise<{ names: string[]; aliases: Map<string, string> }> {
  if (cache && Date.now() - cache.at < 60_000) return { names: cache.names, aliases: cache.aliases };
  const seen = new Map<string, string>(); // lowercased -> canonical (most frequent spelling wins)
  const counts = new Map<string, number>();
  const add = (raw?: string | null) => {
    const n = (raw ?? "").trim();
    if (!n) return;
    const k = n.toLowerCase();
    counts.set(k, (counts.get(k) ?? 0) + 1);
    if (!seen.has(k) || (counts.get(k)! > 1 && n !== seen.get(k))) seen.set(k, n);
  };
  const [{ data: tm }, pr, { data: gr }, aliasRows] = await Promise.all([
    supabase.from("tournament_matches").select("player_name").limit(2000),
    fetchAllPages<{ display_name: string | null }>((from, to) =>
      supabase.from("player_ratings").select("display_name").order("display_name", { ascending: true }).range(from, to),
    ),
    supabase.from("game_results").select("player_name").limit(5000),
    fetchAllPages<{ old_name: string; canonical_name: string }>((from, to) =>
      supabase.from("player_name_aliases").select("old_name,canonical_name").order("created_at", { ascending: false }).range(from, to),
    ),
  ]);
  tm?.forEach((r) => add(r.player_name));
  pr.forEach((r) => add(r.display_name));
  gr?.forEach((r) => add(r.player_name));
  const names = Array.from(seen.values());
  const aliases = new Map<string, string>();
  for (const alias of aliasRows) {
    const oldKey = alias.old_name.trim().toLowerCase();
    const canonical = alias.canonical_name.trim();
    if (oldKey && canonical && !aliases.has(oldKey)) aliases.set(oldKey, canonical);
  }
  cache = { at: Date.now(), names, aliases };
  return { names, aliases };
}

async function loadMasterNames(): Promise<string[]> {
  return (await loadMasterData()).names;
}

export function invalidateNameNormalizationCache(): void {
  cache = null;
}

/** Characters OCR commonly confuses with each other. */
const CONFUSABLE_GROUPS = ["li1|!ij", "o0", "s5", "b8", "g69q", "z2", "cke", "uv", "mn"];
function confusable(a: string, b: string): boolean {
  if (a === b) return true;
  return CONFUSABLE_GROUPS.some((g) => g.includes(a) && g.includes(b));
}

/**
 * Decide whether `raw` differs from `master` by a single *safe* edit:
 * a look-alike character substitution, or a duplicated/dropped repeat of an
 * adjacent character. Any other single-letter swap (e.g. Raven -> Riven) is
 * rejected so genuinely different players never get merged.
 */
function safeSingleEdit(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  if (a.length === b.length) {
    let diff = -1;
    for (let i = 0; i < a.length; i++) {
      if (a[i] === b[i]) continue;
      if (diff >= 0) return false;
      diff = i;
    }
    return diff >= 0 && confusable(a[diff], b[diff]);
  }
  // One insertion/deletion: only allowed when it repeats a neighbouring char.
  const long = a.length > b.length ? a : b;
  const short = a.length > b.length ? b : a;
  let i = 0;
  while (i < short.length && long[i] === short[i]) i++;
  // remaining tails must line up
  for (let j = i; j < short.length; j++) if (long[j + 1] !== short[j]) return false;
  const c = long[i];
  return c === long[i - 1] || c === long[i + 1];
}

/**
 * Normalize detected player names against master records. Priority:
 *   1. Exact case-insensitive match → use master spelling.
 *   2. Same "shape" (confusable-glyph) match → master spelling.
 *   3. A single look-alike / repeated-character edit away (names ≥ 5 chars,
 *      unambiguous match only) → master spelling.
 * Anything else is kept exactly as read from the screenshot.
 */
export async function normalizeNames<T extends { player_name: string }>(rows: T[], preferredNames: string[] = []): Promise<T[]> {
  if (!rows.length) return rows;
  const [{ names, aliases }, shared] = await Promise.all([loadMasterData(), loadSharedNames()]);
  const preferred = preferredNames.map((name) => name.trim()).filter((name) => name && !/^unknown player( name)?$/i.test(name));
  const master = Array.from(new Map([...preferred, ...names].map((name) => [name.toLowerCase(), name])).values());
  if (!master.length && !aliases.size) return rows;
  const byLower = new Map(master.map((m) => [m.toLowerCase(), m]));
  const byShape = new Map<string, string>();
  for (const m of master) {
    const k = shapeKey(m);
    if (k && !byShape.has(k)) byShape.set(k, m);
  }
  return rows.map((row) => {
    const raw = row.player_name?.trim();
    if (!raw) return row;
    if (isSharedName(raw, shared)) return row; // Preserve OCR capitals for closer review, never infer an owner.
    // A name several players share is never redirected by a remembered correction.
    const alias = isSharedName(raw, shared) ? undefined : aliases.get(raw.toLowerCase());
    if (alias && alias.toLowerCase() !== raw.toLowerCase()) return { ...row, player_name: alias };
    const exact = byLower.get(raw.toLowerCase());
    if (exact) return exact === raw ? row : { ...row, player_name: exact };
    const shaped = byShape.get(shapeKey(raw));
    if (shaped) return { ...row, player_name: shaped };
    if (raw.length < 5) return row;
    const rk = shapeKey(raw);
    const hits: string[] = [];
    for (const m of master) {
      if (Math.abs(m.length - raw.length) > 1) continue;
      if (safeSingleEdit(rk, shapeKey(m))) hits.push(m);
    }
    const unique = Array.from(new Set(hits.map((h) => h.toLowerCase())));
    return hits.length && unique.length === 1 ? { ...row, player_name: hits[0] } : row;
  });
}

export type NameSuggestion = { kind: "alias" | "fuzzy"; name: string };

/**
 * Suggest the canonical spelling for a typed IGN: first known admin corrections
 * (e.g. theo-viennot → Arkachacal), then a single safe typo edit away from a
 * known player (e.g. Duncraacer → duncracer).
 */
export async function suggestCanonicalName(raw: string): Promise<NameSuggestion | null> {
  const name = raw.trim();
  if (name.length < 3) return null;
  if (isSharedName(name, await loadSharedNames())) return null;
  const { data: aliases } = await supabase
    .from("player_name_aliases" as never)
    .select("old_name, canonical_name")
    .ilike("old_name", name)
    .order("created_at", { ascending: false })
    .limit(1);
  const alias = (aliases as { canonical_name: string }[] | null)?.[0];
  if (alias && alias.canonical_name.toLowerCase() !== name.toLowerCase()) return { kind: "alias", name: alias.canonical_name };
  const master = await loadMasterNames();
  if (master.some((m) => m.toLowerCase() === name.toLowerCase())) return null;
  const [fixed] = await normalizeNames([{ player_name: name }]);
  if (fixed && fixed.player_name.toLowerCase() !== name.toLowerCase()) return { kind: "fuzzy", name: fixed.player_name };
  return null;
}

/** Final safety net before saving: a name that differs from a known player only by spacing/case/accents uses that player's spelling. */
export async function snapToKnownSpelling<T extends { player_name: string }>(rows: T[]): Promise<T[]> {
  if (!rows.length) return rows;
  const [{ names }, shared] = await Promise.all([loadMasterData(), loadSharedNames()]);
  const key = (n: string) => n.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, "");
  const known = new Map<string, string>();
  for (const n of names) if (!known.has(key(n))) known.set(key(n), n);
  const exact = new Set(names.map((n) => n.toLowerCase()));
  return rows.map((r) => {
    const raw = r.player_name.trim();
    if (isSharedName(raw, shared)) return r;
    if (exact.has(raw.toLowerCase())) return r;
    const hit = known.get(key(raw));
    return hit ? { ...r, player_name: hit } : r;
  });
}
