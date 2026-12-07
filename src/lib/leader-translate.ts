import { classifyLeader } from "@/lib/leaders";
// Canonical leader dictionary + multi-language / OCR translation map.
// `translateLeader` returns the canonical English database string, or null
// when the input cannot be confidently mapped to a known leader. The
// canonical list is the strict allow-list used at submission time.

export const CANONICAL_LEADERS = [
  // Base
  "Baron Vladimir Harkonnen",
  "Count Ilban Richese",
  "Countess Ariana Thorvald",
  "Duke Leto Atreides",
  "Earl Memnon Thorvald",
  'Glossu "Beast" Rabban',
  "Helena Richese",
  "Paul Atreides",
  // Rise of Ix
  "Archduke Armand Ecaz",
  "Ilesa Ecaz",
  "Prince Rhombur Vernius",
  '"Princess" Yuna Moritani',
  "Tessia Vernius",
  "Viscount Hundro Moritani",
  // Uprising
  "Feyd-Rautha Harkonnen",
  "Gurney Halleck",
  "Lady Amber Metulli",
  "Lady Jessica",
  "Lady Margot Fenring",
  "Muad'Dib",
  "Princess Irulan",
  "Shaddam Corrino IV",
  "Staban Tuek",
] as const;

// Multi-language + OCR alias map. Keys are normalized via `keyOf` so quote
// styles, accents, punctuation, and casing differences all collapse.
const ALIASES: Array<[string, string]> = [
  // Base
  ["Baron Vladimir Harkonnen", "Baron Vladimir Harkonnen"],
  // Polish
  ["Paul Atryda", "Paul Atreides"],
  ["Ksiaze Leto Atryda", "Duke Leto Atreides"],
  ["Książę Leto Atryda", "Duke Leto Atreides"],
  ["Leto Atryda", "Duke Leto Atreides"],
  ["Hrabia Ilban Richese", "Count Ilban Richese"],
  ["Hrabina Ariana Thorvald", "Countess Ariana Thorvald"],
  ["Hrabia Memnon Thorvald", "Earl Memnon Thorvald"],
  ['Glossu "Bestia" Rabban', 'Glossu "Beast" Rabban'],
  ["Wicehrabia Hundro Moritani", "Viscount Hundro Moritani"],
  ["Arcyksiaze Armand Ecaz", "Archduke Armand Ecaz"],
  ["Arcyksiążę Armand Ecaz", "Archduke Armand Ecaz"],
  ["Ksiaze Rhombur Vernius", "Prince Rhombur Vernius"],
  ["Książę Rhombur Vernius", "Prince Rhombur Vernius"],
  ["Lady Jessika", "Lady Jessica"],
  ["Graf Ilban Richese", "Count Ilban Richese"],
  ["Comte Ilban Richese", "Count Ilban Richese"],
  ["Count Ilban Richese", "Count Ilban Richese"],
  ["Gräfin Ariana Thorvald", "Countess Ariana Thorvald"],
  ["Comtesse Ariana Thorvald", "Countess Ariana Thorvald"],
  ["Countess Ariana Thorvald", "Countess Ariana Thorvald"],
  ["Herzog Leto Atreides", "Duke Leto Atreides"],
  ["Duc Leto Atreides", "Duke Leto Atreides"],
  ["Duke Leto Atreides", "Duke Leto Atreides"],
  ["Graf Memnon Thorvald", "Earl Memnon Thorvald"],
  ["Comte Memnon Thorvald", "Earl Memnon Thorvald"],
  ["Earl Memnon Thorvald", "Earl Memnon Thorvald"],
  ['Glossu "Die Bestie" Rabban', 'Glossu "Beast" Rabban'],
  ['Glossu "La Bête" Rabban', 'Glossu "Beast" Rabban'],
  ['Glossu "The Beast" Rabban', 'Glossu "Beast" Rabban'],
  ['Glossu "Beast" Rabban', 'Glossu "Beast" Rabban'],
  ['Glossu "Beast" Rabbah', 'Glossu "Beast" Rabban'],
  ["Helena Richese", "Helena Richese"],
  ["Paul Atreides", "Paul Atreides"],
  // Rise of Ix
  ['"Prinzessin" Yuna Moritani', '"Princess" Yuna Moritani'],
  ['"Princesse" Yuna Moritani', '"Princess" Yuna Moritani'],
  ['Princesse Yuna Moritani', '"Princess" Yuna Moritani'],
  ['"Princesa" Yuna Moritani', '"Princess" Yuna Moritani'],
  ['"Princess" Yuna Moritani', '"Princess" Yuna Moritani'],
  ["Erzherzog Armand Ecaz", "Archduke Armand Ecaz"],
  ["Archiduc Armand Ecaz", "Archduke Armand Ecaz"],
  ["Archduke Armand Ecaz", "Archduke Armand Ecaz"],
  ["Ilesa Ecaz", "Ilesa Ecaz"],
  ["Jlesa Ecaz", "Ilesa Ecaz"],
  ["lfcazn", "Ilesa Ecaz"],
  ["Ifcazn", "Ilesa Ecaz"],
  ["Prinz Rhombur Vernius", "Prince Rhombur Vernius"],
  ["Prince Rhombur Vernius", "Prince Rhombur Vernius"],
  ["Tessia Vernius", "Tessia Vernius"],
  ["Vicomte Hundro Moritani", "Viscount Hundro Moritani"],
  ["Graf Hundro Moritani", "Viscount Hundro Moritani"],
  ["Viscount Hundro Moritani", "Viscount Hundro Moritani"],
  // Uprising
  ["Feyd-Rautha Harkonnen", "Feyd-Rautha Harkonnen"],
  ["Gurney Halleck", "Gurney Halleck"],
  ["Lady Amber Metulli", "Lady Amber Metulli"],
  ["Lady Jessica", "Lady Jessica"],
  ["Reverend Mother Jessica", "Lady Jessica"],
  ["Ehrwürdige Mutter Jessica", "Lady Jessica"],
  ["Révérende Mère Jessica", "Lady Jessica"],
  ["Lady Margot Fenring", "Lady Margot Fenring"],
  ["Dama Margot Fenring", "Lady Margot Fenring"],
  ["Dame Margot Fenring", "Lady Margot Fenring"],
  ["Signora Margot Fenring", "Lady Margot Fenring"],
  ["Senhora Margot Fenring", "Lady Margot Fenring"],
  ["Muad'Dib", "Muad'Dib"],
  ["Prinzessin Irulan", "Princess Irulan"],
  ["Princesse Irulan", "Princess Irulan"],
  ["Princesa Irulan", "Princess Irulan"],
  ["Principessa Irulan", "Princess Irulan"],
  ["Ksiezniczka Irulana", "Princess Irulan"],
  ["Księżniczka Irulana", "Princess Irulan"],
  ["Princess Irulan", "Princess Irulan"],
  ["Shaddam Corrino IV.", "Shaddam Corrino IV"],
  ["Shaddam Corrino IV", "Shaddam Corrino IV"],
  ["Staban Tuek", "Staban Tuek"],
];

// Distinctive, unambiguous tokens → canonical leader. Used as a last resort so
// unseen translations (any language) still resolve instead of creating a new name.
const TOKEN_FALLBACK: Array<[string, string]> = [
  // Ukrainian / Russian (Cyrillic) distinctive tokens, normalized by keyOf.
  ["фейд", "Feyd-Rautha Harkonnen"],
  ["раут", "Feyd-Rautha Harkonnen"],
  ["марго", "Lady Margot Fenring"],
  ["фенрінг", "Lady Margot Fenring"],
  ["фенринг", "Lady Margot Fenring"],
  ["стабан", "Staban Tuek"],
  ["туек", "Staban Tuek"],
  ["туэк", "Staban Tuek"],
  ["гурні", "Gurney Halleck"],
  ["гурни", "Gurney Halleck"],
  ["галлек", "Gurney Halleck"],
  ["халлек", "Gurney Halleck"],
  ["джесік", "Lady Jessica"],
  ["джессік", "Lady Jessica"],
  ["джессик", "Lady Jessica"],
  ["ірулан", "Princess Irulan"],
  ["ирулан", "Princess Irulan"],
  ["шаддам", "Shaddam Corrino IV"],
  ["амбер", "Lady Amber Metulli"],
  ["метуллі", "Lady Amber Metulli"],
  ["метулли", "Lady Amber Metulli"],
  ["муаддіб", "Muad'Dib"],
  ["муаддиб", "Muad'Dib"],
  ["юна", '"Princess" Yuna Moritani'],
  ["хундро", "Viscount Hundro Moritani"],
  ["гундро", "Viscount Hundro Moritani"],
  ["ромбур", "Prince Rhombur Vernius"],
  ["тессія", "Tessia Vernius"],
  ["тессия", "Tessia Vernius"],
  ["арманд", "Archduke Armand Ecaz"],
  ["ілеса", "Ilesa Ecaz"],
  ["илеса", "Ilesa Ecaz"],
  ["гелена", "Helena Richese"],
  ["елена", "Helena Richese"],
  ["ільбан", "Count Ilban Richese"],
  ["ильбан", "Count Ilban Richese"],
  ["аріана", "Countess Ariana Thorvald"],
  ["ариана", "Countess Ariana Thorvald"],
  ["мемнон", "Earl Memnon Thorvald"],
  ["раббан", 'Glossu "Beast" Rabban'],
  ["глоссу", 'Glossu "Beast" Rabban'],
  ["володимир", "Baron Vladimir Harkonnen"],
  ["владимир", "Baron Vladimir Harkonnen"],
  ["барон", "Baron Vladimir Harkonnen"],
  ["лето", "Duke Leto Atreides"],
  ["пол", "Paul Atreides"],
  ["fenring", "Lady Margot Fenring"],
  ["margot", "Lady Margot Fenring"],
  ["irulan", "Princess Irulan"],
  ["metulli", "Lady Amber Metulli"],
  ["halleck", "Gurney Halleck"],
  ["gurney", "Gurney Halleck"],
  ["muaddib", "Muad'Dib"],
  ["corrino", "Shaddam Corrino IV"],
  ["shaddam", "Shaddam Corrino IV"],
  ["tuek", "Staban Tuek"],
  ["staban", "Staban Tuek"],
  ["feyd", "Feyd-Rautha Harkonnen"],
  ["jessica", "Lady Jessica"],
  ["yuna", '"Princess" Yuna Moritani'],
  ["hundro", "Viscount Hundro Moritani"],
  ["rhombur", "Prince Rhombur Vernius"],
  ["tessia", "Tessia Vernius"],
  ["armand", "Archduke Armand Ecaz"],
  ["ilesa", "Ilesa Ecaz"],
  ["helena", "Helena Richese"],
  ["ilban", "Count Ilban Richese"],
  ["ariana", "Countess Ariana Thorvald"],
  ["memnon", "Earl Memnon Thorvald"],
  ["rabban", 'Glossu "Beast" Rabban'],
  ["glossu", 'Glossu "Beast" Rabban'],
  ["vladimir", "Baron Vladimir Harkonnen"],
  ["leto", "Duke Leto Atreides"],
];


function keyOf(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[„“”«»"']/g, "")
    .replace(/[^a-z0-9\u0400-\u04ff]+/g, "");
}

const ALIAS_INDEX = new Map<string, string>();
for (const [from, to] of ALIASES) ALIAS_INDEX.set(keyOf(from), to);
for (const c of CANONICAL_LEADERS) ALIAS_INDEX.set(keyOf(c), c);

const CANONICAL_KEYS = new Set(CANONICAL_LEADERS.map((c) => keyOf(c)));

/**
 * Map a raw leader string (any language, OCR-noisy) to its canonical
 * English database value. Returns null when the value cannot be resolved
 * to a known leader — caller must force manual selection.
 */
export function translateLeader(raw: string | null | undefined): string | null {
  const v = (raw ?? "").trim();
  if (!v) return null;
  const k = keyOf(v);
  // Unsupported scripts normalize to "" — never let that match a leader.
  if (!k) return null;
  const hit = ALIAS_INDEX.get(k);
  if (hit) return hit;
  // Fallback: the raw text contains exactly one full canonical name (e.g. extra prefixes).
  // Never match partial reads (canonical containing raw) — that misattributed English names.
  const contained = new Set<string>();
  for (const c of CANONICAL_LEADERS) { const ck = keyOf(c); if (ck.length >= 6 && k.includes(ck)) contained.add(c); }
  if (contained.size === 1) return Array.from(contained)[0];
  // Last resort: a distinctive name token (works for unseen translations).
  const matches = new Set<string>();
  for (const [token, canonical] of TOKEN_FALLBACK) if (k.includes(keyOf(token))) matches.add(canonical);
  if (matches.size === 1) return Array.from(matches)[0];
  return null;
}

export function isCanonicalLeader(name: string | null | undefined): boolean {
  if (!name) return false;
  return CANONICAL_KEYS.has(keyOf(name));
}
/** Chosen when nobody knows which leader a player used; saved as "no leader" so it counts toward no leader's stats. */
export const UNKNOWN_LEADER = "Unknown leader";
export function isUnknownLeader(name: string | null | undefined): boolean {
  return (name ?? "").trim().toLowerCase() === UNKNOWN_LEADER.toLowerCase();
}
/** The value stored on a result: unknown leaders are saved without a leader. */
export function leaderForSave(name: string | null | undefined): string {
  return isUnknownLeader(name) ? "" : (name ?? "").trim();
}
/** Split canonical leaders into those legal in the lobby's mode (shown first) and the rest. */
export function leadersForMode(f: { board: string; hasIx: boolean; hasBaseLeaders: boolean }): { preferred: string[]; others: string[] } {
  const allowed = new Set<string>(f.board === "uprising" ? ["uprising", ...(f.hasBaseLeaders ? ["base"] : []), ...(f.hasIx ? ["ix"] : [])] : ["base", ...(f.hasIx ? ["ix"] : [])]);
  const preferred: string[] = []; const others: string[] = [];
  for (const l of CANONICAL_LEADERS) (allowed.has(classifyLeader(l) ?? "") ? preferred : others).push(l);
  return { preferred, others };
}
