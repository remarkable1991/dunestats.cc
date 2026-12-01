import { describe, expect, it } from "vitest";
import { isRemoval } from "../src/lib/lfg-quick-chats";

describe("isRemoval", () => {
  it("flags losing a seat in an open lobby", () => expect(isRemoval(true, false, "open", false)).toBe(true));
  it("ignores leaving voluntarily", () => expect(isRemoval(true, false, "open", true)).toBe(false));
  it("ignores cancelled lobbies", () => expect(isRemoval(true, false, "cancelled", false)).toBe(false));
  it("ignores first load", () => expect(isRemoval(null, false, "open", false)).toBe(false));
});
