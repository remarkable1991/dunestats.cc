export const RECAP_START = "2026-01-01T00:00:00.000Z";
export const RECAP_END = "2027-01-01T00:00:00.000Z";
export const recapKey = (s: string) => s.trim().toLowerCase();
export type RecapSeat = { player_name: string; leader_name: string | null; points: number; placement: number; elo_delta_overall: number | null };
export type RecapGame = { id: string; public_match_id: string | null; source: string; created_at: string; is_league: boolean | null; tournament_num: number | null; board_version?: string | null; has_rise_of_ix?: boolean | null; has_immortality?: boolean | null; has_epic_mode?: boolean | null; game_results: RecapSeat[] };
export type RecapDelta = { game_id: string; season: number; elo_delta: number; created_at: string; rank_after: number | null };
export type RecapTournament = { tournament_num: number; name: string; start_date: string | null; end_date: string | null };
export type RecapFinish = { tournament_num: number; round_type: string; table_identifier: string; placement: number | null; player_name: string };
export function isRecapGame(g: Pick<RecapGame, "created_at" | "source">) {
  const t = Date.parse(g.created_at);
  return g.source !== "csv_seed" && t >= Date.parse(RECAP_START) && t < Date.parse(RECAP_END);
}
export function recapStreak(days: string[]) {
  let longest = 0, run = 0, last = -Infinity;
  for (const day of [...new Set(days)].sort()) {
    const now = Date.parse(`${day}T00:00:00Z`);
    run = now - last === 86400000 ? run + 1 : 1;
    longest = Math.max(longest, run); last = now;
  }
  return longest;
}
export type RecapRatingRow = { game_id: string; player_name: string; elo_delta_overall: number | null; games: { created_at: string } };
export function historicalRatings(rows: RecapRatingRow[]) {
  const totals = new Map<string, number>(), before = new Map<string, number>();
  for (const row of [...rows].sort((a,b) => a.games.created_at.localeCompare(b.games.created_at) || a.game_id.localeCompare(b.game_id))) {
    const key = recapKey(row.player_name), rating = totals.get(key) ?? 1000;
    before.set(`${row.game_id}:${key}`,rating);
    if (row.elo_delta_overall != null) totals.set(key,rating + Number(row.elo_delta_overall));
  }
  return before;
}
export function recapMode(g: RecapGame) {
  const board = g.board_version === "uprising" ? "Uprising" : g.board_version ? "Base Game" : "Unspecified mode";
  return [board, g.has_rise_of_ix && "Rise of Ix", g.has_immortality && "Immortality", g.has_epic_mode && "Epic"].filter(Boolean).join(" · ");
}
export function buildPersonalRecap(playerKey: string, history: RecapGame[], deltas: RecapDelta[], tournaments: RecapTournament[], finishes: RecapFinish[], ratingRows: RecapRatingRow[] = []) {
  const key = recapKey(playerKey);
  const ordered = [...history].filter(g => g.game_results.some(s => recapKey(s.player_name) === key))
    .sort((a,b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id));
  const games = ordered.filter(isRecapGame);
  const mine = (g: RecapGame) => g.game_results.find(s => recapKey(s.player_name) === key)!;
  const wins = games.filter(g => mine(g).placement === 1);
  const beforeRatings = historicalRatings(ratingRows);
  const modes = new Map<string, { name: string; games: number; wins: number; placementTotal: number }>();
  const rivals = new Map<string, { key: string; name: string; games: number; ahead: number; behind: number; tied: number; expected: number; compared: number; actual: number }>();
  const leaders = new Map<string, { name: string; games: number; wins: number; placementTotal: number }>();
  const months = new Map<string, number>();
  for (const g of games) {
    const me = mine(g);
    const modeName = recapMode(g), mode = modes.get(modeName) ?? {name: modeName,games:0,wins:0,placementTotal:0};
    mode.games++; mode.wins += me.placement === 1 ? 1 : 0; mode.placementTotal += me.placement; modes.set(modeName,mode);
    const month = g.created_at.slice(0,7); months.set(month, (months.get(month) ?? 0) + 1);
    if (me.leader_name) {
      const l = leaders.get(me.leader_name) ?? { name: me.leader_name, games: 0, wins: 0, placementTotal: 0 };
      l.games++; l.placementTotal += me.placement; if (me.placement === 1) l.wins++; leaders.set(l.name, l);
    }
    for (const other of g.game_results) {
      const k = recapKey(other.player_name); if (k === key) continue;
      const r = rivals.get(k) ?? { key: k, name: other.player_name, games: 0, ahead: 0, behind: 0, tied: 0, expected: 0, compared: 0, actual: 0 };
      r.games++; if (me.placement < other.placement) r.ahead++; else if (me.placement > other.placement) r.behind++; else r.tied++;
      const myRating = beforeRatings.get(`${g.id}:${key}`), theirRating = beforeRatings.get(`${g.id}:${k}`);
      if (myRating != null && theirRating != null) {
        r.expected += 1 / (1 + 10 ** ((theirRating-myRating)/400)); r.compared++;
        r.actual += me.placement < other.placement ? 1 : me.placement === other.placement ? 0.5 : 0;
      }
      rivals.set(k,r);
    }
  }
  let overall = 1000, overallPeak: number | null = null, overallGains = 0, overallLosses = 0;
  const overallSteps: { game: RecapGame; delta: number }[] = [];
  for (const g of ordered) {
    if (Date.parse(g.created_at) >= Date.parse(RECAP_END)) continue;
    const delta = mine(g).elo_delta_overall;
    if (delta == null) continue;
    if (isRecapGame(g)) overallPeak = Math.max(overallPeak ?? overall, overall);
    overall += Number(delta);
    if (isRecapGame(g)) {
      overallSteps.push({ game: g, delta: Number(delta) });
      overallPeak = Math.max(overallPeak ?? overall, overall);
      if (delta > 0) overallGains += Number(delta); else overallLosses += Number(delta);
    }
  }
  const gameMap = new Map(games.filter(g => g.is_league).map(g => [g.id,g]));
  const ratings = new Map<number, number>();
  let leaguePeak: number | null = null, leagueGains = 0, leagueLosses = 0, bestRank: number | null = null;
  const leagueSteps: { game: RecapGame; delta: number }[] = [];
  for (const d of [...deltas].sort((a,b) => a.created_at.localeCompare(b.created_at) || a.game_id.localeCompare(b.game_id))) {
    const g = gameMap.get(d.game_id); if (!g) continue;
    const before = ratings.get(d.season) ?? 1000, after = before + Number(d.elo_delta);
    ratings.set(d.season, after); leaguePeak = Math.max(leaguePeak ?? before, before, after);
    if (d.rank_after != null) bestRank = Math.min(bestRank ?? d.rank_after, d.rank_after);
    const delta = Number(d.elo_delta); leagueSteps.push({ game: g, delta });
    if (delta > 0) leagueGains += delta; else leagueLosses += delta;
  }
  const dates = games.map(g => new Date(g.created_at).toISOString().slice(0,10));
  const leagueDates = games.filter(g => g.is_league).map(g => new Date(g.created_at).toISOString().slice(0,10));
  const yearTournaments = tournaments.filter(t => t.start_date && t.start_date >= "2026-01-01" && t.start_date < "2027-01-01");
  const allowed = new Set(yearTournaments.map(t => t.tournament_num));
  const participated = new Set(games.flatMap(g => g.tournament_num != null && allowed.has(g.tournament_num) ? [g.tournament_num] : []));
  for (const f of finishes) if (allowed.has(f.tournament_num) && f.placement != null && recapKey(f.player_name) === key) participated.add(f.tournament_num);
  const grandFinals = finishes.filter(f => allowed.has(f.tournament_num) && f.placement != null && /grand/i.test(f.table_identifier) && recapKey(f.player_name) === key)
    .sort((a,b) => (a.placement ?? 99)-(b.placement ?? 99) || a.tournament_num-b.tournament_num);
  const highlights = (steps: typeof overallSteps) => ({
    gain: [...steps].filter(s => s.delta > 0).sort((a,b) => b.delta-a.delta)[0] ?? null,
    loss: [...steps].filter(s => s.delta < 0).sort((a,b) => a.delta-b.delta)[0] ?? null,
  });
  const vp = (g: RecapGame) => mine(g).points;
  const margin = (g: RecapGame) => vp(g) - Math.max(...g.game_results.filter(s => recapKey(s.player_name) !== key).map(s => s.points));
  const biggestWin = [...wins].filter(g => g.game_results.length > 1).sort((a,b) => margin(b)-margin(a) || vp(b)-vp(a))[0] ?? null;
  const biggestLoss = [...games].filter(g => mine(g).placement > 1 && g.game_results.length > 1).sort((a,b) => margin(a)-margin(b))[0] ?? null;
  const performance = (items: {name:string;games:number;wins:number;placementTotal:number}[]) => items.map(l => ({...l,winRate:l.wins/l.games,averagePlacement:l.placementTotal/l.games}));
  const allLeaders = performance([...leaders.values()]), allModes = performance([...modes.values()]);
  const best = (items: typeof allLeaders) => [...items].filter(l=>l.games>=5).sort((a,b)=>b.winRate-a.winRate || a.averagePlacement-b.averagePlacement || b.games-a.games || a.name.localeCompare(b.name))[0] ?? null;
  return { playerKey: key, name: games[0] ? mine(games[0]).player_name : playerKey, games: games.length, leagueGames: games.filter(g => g.is_league).length,
    nonLeagueGames: games.filter(g => !g.is_league).length, wins: wins.length, activeDays: new Set(dates).size, longestStreak: recapStreak(dates),
    leagueActiveDays: new Set(leagueDates).size, leagueStreak: recapStreak(leagueDates),
    busiestMonth: [...months].sort((a,b) => b[1]-a[1] || a[0].localeCompare(b[0]))[0] ?? null,
    rivals: [...rivals.values()].sort((a,b) => b.games-a.games || a.key.localeCompare(b.key)).slice(0,3), uniqueOpponents: rivals.size,
    bestLeader: best(allLeaders), bestMode: best(allModes), modes: allModes.sort((a,b)=>b.games-a.games || a.name.localeCompare(b.name)),
    leaders: allLeaders.sort((a,b) => b.games-a.games || a.name.localeCompare(b.name)).slice(0,3),
    tournaments: yearTournaments.filter(t => participated.has(t.tournament_num)), bestFinal: grandFinals[0] ?? null,
    overall: { gains: overallGains, losses: overallLosses, net: overallGains+overallLosses, peak: overallPeak, ...highlights(overallSteps) },
    league: { gains: leagueGains, losses: leagueLosses, net: leagueGains+leagueLosses, peak: leaguePeak, bestRank, ratedGames: leagueSteps.length, ...highlights(leagueSteps) },
    biggestWin: biggestWin ? { game: biggestWin, points: vp(biggestWin), opponentPoints: vp(biggestWin)-margin(biggestWin), margin: margin(biggestWin) } : null,
    biggestLoss: biggestLoss ? { game: biggestLoss, points: vp(biggestLoss), opponentPoints: vp(biggestLoss)-margin(biggestLoss), margin: -margin(biggestLoss) } : null,
  };
}
export type PersonalRecap = ReturnType<typeof buildPersonalRecap>;
