import { describe, it, expect, beforeAll } from "vitest";
import { signAvailabilityToken, verifyAvailabilityToken } from "@/lib/availability-link.server";
beforeAll(() => { process.env["SUPABASE_SERVICE_ROLE_KEY"] = "test-secret"; });
describe("availability link tokens", () => {
  it("round-trips the locked player", async () => {
    const t = await signAvailabilityToken({ n: 20, p: "Raul16" });
    expect(await verifyAvailabilityToken(t)).toEqual({ n: 20, p: "Raul16" });
  });
  it("rejects a token edited to another player", async () => {
    const t = await signAvailabilityToken({ n: 20, p: "Raul16" });
    const forged = Buffer.from(JSON.stringify({ n: 20, p: "cheese7se" })).toString("base64url") + "." + t.split(".")[1];
    expect(await verifyAvailabilityToken(forged)).toBeNull();
  });
});
