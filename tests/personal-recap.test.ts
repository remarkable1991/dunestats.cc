import { describe, expect, it } from "vitest";
import { buildPersonalRecap, isRecapGame, recapStreak, type RecapGame } from "../src/lib/personal-recap";
const game = (id: string, date: string, delta=10, league=false, placement=1, source="screenshot"): RecapGame => ({
  id, created_at: date, source, is_league: league, tournament_num: null, public_match_id: id,
  game_results: [{ player_name: "Alice", leader_name: "Paul", points: 12, placement, elo_delta_overall: delta },
    { player_name: "Bob", leader_name: "Baron", points: placement === 1 ? 9 : 16, placement: placement === 1 ? 2 : 1, elo_delta_overall: -delta }],
});
describe("Personal 2026 recap", () => {
  it("excludes historic mass imports and games outside the UTC year", () => {
    expect(isRecapGame(game("seed","2026-06-25T00:00:00Z",10,false,1,"csv_seed"))).toBe(false);
    expect(isRecapGame(game("start","2026-01-01T00:00:00Z"))).toBe(true);
    expect(isRecapGame(game("end","2027-01-01T00:00:00Z"))).toBe(false);
    expect(isRecapGame(game("old","2025-12-31T23:59:59Z"))).toBe(false);
  });
  it("splits League/non-League and preserves imported Elo baseline without counting imported activity", () => {
    const r = buildPersonalRecap("alice",[game("seed","2026-06-25T00:00:00Z",200,false,1,"csv_seed"),game("a","2026-11-01T00:00:00Z",20,true),game("b","2026-11-02T00:00:00Z",-30,false,4)],
      [{game_id:"a",season:1,elo_delta:15,created_at:"2026-11-01T00:00:00Z",rank_after:7}],[],[]);
    expect([r.games,r.leagueGames,r.nonLeagueGames,r.wins]).toEqual([2,1,1,1]);
    expect(r.overall).toMatchObject({gains:20,losses:-30,net:-10,peak:1220});
    expect(r.league).toMatchObject({net:15,peak:1015,bestRank:7});
    expect(r.biggestWin?.margin).toBe(3); expect(r.biggestLoss?.margin).toBe(4);
    expect(r.rivals[0]).toMatchObject({name:"Bob",games:2,ahead:1,behind:1});
  });
  it("deduplicates UTC active days and finds the longest consecutive streak", () => {
    expect(recapStreak(["2026-12-01","2026-12-01","2026-12-02","2026-12-04"])).toBe(2);
    const r = buildPersonalRecap("alice",[game("a","2026-12-01T00:00:00Z"),game("b","2026-12-01T23:59:00Z"),game("c","2026-12-02T00:00:00Z")],[],[],[]);
    expect(r.activeDays).toBe(2); expect(r.longestStreak).toBe(2);
  });
  it("counts tournaments by actual edition dates, not bulk-import timestamps, and only calls a grand final a finish", () => {
    const ts = [{tournament_num:9,name:"Old",start_date:"2025-01-01",end_date:"2025-02-01"},{tournament_num:16,name:"Live",start_date:"2026-08-15",end_date:"2026-09-12"}];
    const base = {player_name:"Alice",round_type:"Finals",placement:2};
    const r = buildPersonalRecap("alice",[],[],ts,[{...base,tournament_num:9,table_identifier:"Grand Final"},{...base,tournament_num:16,table_identifier:"Semi Final"}]);
    expect(r.tournaments.map(t=>t.tournament_num)).toEqual([16]); expect(r.bestFinal).toBeNull();
    expect(buildPersonalRecap("alice",[],[],ts,[{...base,tournament_num:16,table_identifier:"Grand Final!"}]).bestFinal?.placement).toBe(2);
  });
  it("does not mix shared profiles or count missing League deltas as zero", () => {
    const r = buildPersonalRecap("alice (other)",[game("a","2026-11-01T00:00:00Z")],[],[],[]);
    expect(r.games).toBe(0);
    const missing = buildPersonalRecap("alice",[game("a","2026-11-01T00:00:00Z",10,true)],[],[],[]);
    expect(missing.league.peak).toBeNull(); expect(missing.league.ratedGames).toBe(0);
  });
});
