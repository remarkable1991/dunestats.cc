import { describe, expect, it } from "vitest";
import { isSharedName, resolveSharedNames, type SharedName, type SharedSeat } from "@/lib/shared-names";

const list: SharedName[] = [
  { nameKey: "muaddib", playerKey: "muaddib", displayName: "MuadDib" },
  { nameKey: "muaddib", playerKey: "muaddib (lkchehade)", displayName: "MuadDib (lkchehade)" },
  { nameKey: "muaddib", playerKey: "alutacontinua", displayName: "aLutaContinua" },
];
const seat = (name: string, playerKey: string | null, discordHandle: string | null = null): SharedSeat => ({ name, playerKey, discordHandle });
const rows = (...names: string[]) => names.map((player_name) => ({ player_name }));
const names = (r: { rows: { player_name: string }[] }) => r.rows.map((x) => x.player_name);

describe("shared in-game names", () => {
  it("ignores capitals and punctuation when spotting a shared name", () => {
    expect(isSharedName("MUAD'DIB", list)).toBe(true);
    expect(isSharedName("Muaddib", list)).toBe(true);
    expect(isSharedName("HKMuadDib", list)).toBe(false);
    expect(isSharedName("MuadDib (lkchehade)", list)).toBe(false);
  });

  it("gives the game to the owner seated in the lobby, not to the claimed profile", () => {
    const r = resolveSharedNames(rows("TusharV", "ZATHAZ", "Equality", "MuadDib"),
      [seat("TusharV", "tusharv"), seat("ZATHAZ", "zathaz"), seat("Equality", "equality"), seat("MuadDib (lkchehade)", "muaddib (lkchehade)", "lkchehade1002")], list);
    expect(names(r)).toEqual(["TusharV", "ZATHAZ", "Equality", "MuadDib (lkchehade)"]);
    expect(r.notes).toEqual([{ rowIndex: 3, scanned: "MuadDib", kind: "seat", name: "MuadDib (lkchehade)" }]);
  });

  it("keeps the original profile when its owner is the one seated", () => {
    const r = resolveSharedNames(rows("Alaida", "MuadDib"), [seat("Alaida", "alaida"), seat("MuadDib", "muaddib", "bee1994")], list);
    expect(names(r)).toEqual(["Alaida", "MuadDib"]);
    expect(r.notes[0]?.kind).toBe("seat");
  });

  it("uses the only seat left when no known owner is seated, and flags it", () => {
    const r = resolveSharedNames(rows("Sethiak98", "MuadDib"), [seat("Sethiak98", "sethiak98"), seat("Riven", "riven", "riven_")], list);
    expect(names(r)).toEqual(["Sethiak98", "Riven"]);
    expect(r.notes[0]?.kind).toBe("only-seat");
  });

  it("creates a separate profile name for a seat without a profile", () => {
    const r = resolveSharedNames(rows("Sethiak98", "MuadDib"), [seat("Sethiak98", "sethiak98"), seat("Unknown player", null, "newguy42")], list);
    expect(names(r)).toEqual(["Sethiak98", "MuadDib (newguy42)"]);
    expect(r.notes[0]?.kind).toBe("new-profile");
  });

  it("does not guess when two owners sit in the same lobby", () => {
    const r = resolveSharedNames(rows("MuadDib", "Muaddib"), [seat("MuadDib", "muaddib"), seat("aLutaContinua", "alutacontinua")], list);
    expect(names(r)).toEqual(["MuadDib", "Muaddib"]);
    expect(r.notes.map((n) => n.kind)).toEqual(["unclear", "unclear"]);
  });

  it("does not assign two shared screenshot names to the same seat", () => {
    const r = resolveSharedNames(rows("MuadDib", "Muaddib"), [seat("MuadDib", "muaddib"), seat("Riven", "riven")], list);
    expect(names(r)).toEqual(["MuadDib", "Muaddib"]);
    expect(r.notes.map((n) => n.kind)).toEqual(["unclear", "unclear"]);
  });

  it("does not guess when several seats are open", () => {
    const r = resolveSharedNames(rows("MuadDib", "Xx"), [seat("A", "a"), seat("B", "b")], list);
    expect(names(r)).toEqual(["MuadDib", "Xx"]);
    expect(r.notes[0]?.kind).toBe("unclear");
  });

  it("leaves games without a shared name untouched", () => {
    const input = rows("A", "B");
    expect(resolveSharedNames(input, [seat("A", "a")], list).rows).toBe(input);
  });
});
