/**
 * Shared in-game names: one name (e.g. "MuadDib") used by several different players.
 * Each player keeps a separate profile; the name alone never decides whose game it was.
 * Pure helpers, safe in the browser and in tests.
 */
export type SharedName = { id?: string; nameKey: string; playerKey: string; displayName: string; note?: string | null };
export type SharedSeat = { name: string; playerKey: string | null; discordHandle: string | null };
/** seat: a known owner sits in the lobby. only-seat / new-profile / unclear always go to admin review. */
export type SharedNoteKind = "seat" | "only-seat" | "new-profile" | "unclear";
export type SharedNote = { rowIndex: number; scanned: string; kind: SharedNoteKind; name: string };

const UNKNOWN = /^unknown player( name)?$/i;
const lower = (s: string | null | undefined) => (s ?? "").trim().toLowerCase();

/** Capitals, accents, spaces and punctuation never distinguish a shared name. */
export const sharedKey = (s: string | null | undefined) =>
  (s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");

export function sharedOwners(name: string | null | undefined, list: SharedName[]): SharedName[] {
  const k = sharedKey(name);
  return k ? list.filter((s) => s.nameKey === k) : [];
}
export const isSharedName = (name: string | null | undefined, list: SharedName[]) => sharedOwners(name, list).length > 0;

/** Profile name for a new player with a shared in-game name. */
export const sharedProfileName = (scanned: string, handle: string) => `${scanned.trim()} (${handle.trim()})`.slice(0, 64);

/**
 * Decide who a shared name belongs to from the lobby seats, never from the spelling:
 * a seated known owner wins; otherwise the only seat left; a seat without a profile gets its own one.
 */
export function resolveSharedNames<T extends { player_name: string }>(rows: T[], seats: SharedSeat[], list: SharedName[]): { rows: T[]; notes: SharedNote[] } {
  const shared = rows.map((r) => isSharedName(r.player_name, list));
  if (!shared.some(Boolean)) return { rows, notes: [] };
  const taken = new Set<number>();
  rows.forEach((r, i) => {
    if (shared[i] || !lower(r.player_name)) return;
    const s = seats.findIndex((seat, idx) => !taken.has(idx) && (lower(seat.playerKey) === lower(r.player_name) || lower(seat.name) === lower(r.player_name)));
    if (s >= 0) taken.add(s);
  });
  const notes: SharedNote[] = [];
  const plans = rows.map((r, i) => {
    if (!shared[i]) return null;
    const owners = sharedOwners(r.player_name, list);
    const ownerSeats = seats.flatMap((seat, idx) => {
      const owner = owners.find((o) => o.playerKey === lower(seat.playerKey));
      return owner && !taken.has(idx) ? [{ idx, owner }] : [];
    });
    return { ownerSeats };
  });
  // Two screenshot rows competing for the same owner are ambiguous, not two confirmed matches.
  const ownerRows = new Map<number, number>();
  plans.forEach((p) => { if (p?.ownerSeats.length === 1) { const idx = p.ownerSeats[0]!.idx; ownerRows.set(idx, (ownerRows.get(idx) ?? 0) + 1); } });
  const duplicateOwnerRows = new Set(plans.flatMap((p, i) => p?.ownerSeats.length === 1 && (ownerRows.get(p.ownerSeats[0]!.idx) ?? 0) > 1 ? [i] : []));
  // Seated owners first, so the "only seat left" rule sees what remains.
  plans.forEach((p) => { if (p?.ownerSeats.length === 1) taken.add(p.ownerSeats[0]!.idx); });
  const next = rows.map((r, i) => {
    const p = plans[i];
    if (!p) return r;
    const scanned = r.player_name.trim();
    const done = (kind: SharedNoteKind, name: string) => { notes.push({ rowIndex: i, scanned, kind, name }); return name === r.player_name ? r : { ...r, player_name: name }; };
    if (duplicateOwnerRows.has(i)) return done("unclear", scanned);
    if (p.ownerSeats.length === 1) return done("seat", p.ownerSeats[0]!.owner.displayName);
    if (p.ownerSeats.length > 1) return done("unclear", scanned);
    const open = seats.map((seat, idx) => ({ seat, idx })).filter(({ idx }) => !taken.has(idx));
    const only = open.length === 1 ? open[0]! : null;
    if (!only) return done("unclear", scanned);
    taken.add(only.idx);
    if (only.seat.playerKey && only.seat.name && !UNKNOWN.test(only.seat.name)) return done("only-seat", only.seat.name);
    if (only.seat.discordHandle) return done("new-profile", sharedProfileName(scanned, only.seat.discordHandle));
    return done("unclear", scanned);
  });
  return { rows: next, notes };
}

export function sharedNoteText(n: SharedNote): string {
  if (n.kind === "seat") return `“${n.scanned}” is used by several players. Matched to ${n.name} by lobby seat.`;
  if (n.kind === "only-seat") return `“${n.scanned}” is used by several players. Assigned to ${n.name}, the only seat left. An admin will double-check.`;
  if (n.kind === "new-profile") return `“${n.scanned}” is used by several players. Saved as ${n.name} so it gets its own profile. An admin will double-check.`;
  return `“${n.scanned}” is used by several players and the lobby seats don't show which one. An admin will double-check.`;
}
