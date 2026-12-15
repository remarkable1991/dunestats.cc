import { describe, expect, it } from "vitest";
import { buildRewardsLedger, type SpRow } from "../src/lib/rewards-data";

const row = (player_key: string, display_name: string, lifetime_sp: number): SpRow => ({
  player_key,
  display_name,
  lifetime_sp,
  seasonal_sp: 0,
  season_id: 1,
  is_claimed: false,
});

describe("rewards ledger", () => {
  it("shows the current rating name and keeps the ledger name when there is none", () => {
    const ledger = buildRewardsLedger(
      [row("sethiak98", "sethiak98", 120), row("guest", "Guest", 5)],
      [{ player_key: "sethiak98", display_name: "Sethiak98" }],
    );
    expect(ledger.rows.map((r) => r.display_name)).toEqual(["Sethiak98", "Guest"]);
    expect(ledger.lifetimeSp).toEqual({ sethiak98: 120, guest: 5 });
  });
});
