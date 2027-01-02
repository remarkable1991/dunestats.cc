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

describe('Recap insights',()=>{
  it('qualifies best leaders/modes at five games and keeps favorites separate',()=>{
    const games=Array.from({length:6},(_,i)=>game(`${i}`,`2026-12-0${i+1}T00:00:00Z`,10,false,i===5?2:1));
    games.forEach(g=>{g.board_version='uprising';g.has_rise_of_ix=true;});
    const r=buildPersonalRecap('alice',games,[],[],[]);
    expect(r.bestLeader).toMatchObject({name:'Paul',games:6,wins:5,winRate:5/6,averagePlacement:7/6});
    expect(r.bestMode?.name).toBe('Uprising · Rise of Ix');
    expect(buildPersonalRecap('alice',games.slice(0,4),[],[],[]).bestLeader).toBeNull();
  });
  it('uses pre-game Elo including imports, ties as half points, and no current-rating lookup',()=>{
    const a=game('a','2026-12-01T00:00:00Z');
    const b=game('b','2026-12-02T00:00:00Z');b.game_results[1].placement=1;
    const rows=[{game_id:'seed',player_name:'Alice',elo_delta_overall:400,games:{created_at:'2026-06-25T00:00:00Z'}},...[a,b].flatMap(g=>g.game_results.map(s=>({game_id:g.id,player_name:s.player_name,elo_delta_overall:s.elo_delta_overall,games:{created_at:g.created_at}})))];
    const r=buildPersonalRecap('alice',[a,b],[],[],[],rows);
    expect(r.rivals[0].compared).toBe(2);expect(r.rivals[0].actual).toBe(1.5);
    expect(r.rivals[0].expected).toBeCloseTo(1/(1+10**(-400/400))+1/(1+10**(-420/400)),8);
    expect(r.biggestWin).toMatchObject({points:12,opponentPoints:9,margin:3});
    expect(buildPersonalRecap('alice',[a],[],[],[]).rivals[0].compared).toBe(0);
  });
});
