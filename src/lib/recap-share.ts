import type { PersonalRecap } from './personal-recap';
export const recapReferral = (key: string) => `https://dunestats.cc/r/${encodeURIComponent(key)}`;
export function recapSpotlight(r: PersonalRecap) {
  if (r.bestFinal && (r.bestFinal.placement ?? 99) <= 3) return {title:'A tournament year to remember',detail:`Grand final #${r.bestFinal.placement} · Tournament #${r.bestFinal.tournament_num}`};
  if (r.longestStreak >= 14) return {title:'The spice never stopped flowing',detail:`${r.longestStreak} consecutive days of games`};
  if (r.bestLeader && r.bestLeader.winRate >= 0.5) return {title:'A leader made for you',detail:`${r.bestLeader.name} · ${Math.round(r.bestLeader.winRate*100)}% wins in ${r.bestLeader.games} games`};
  const rival = [...r.rivals].filter(o=>o.compared>=5).sort((a,b)=>(b.actual-b.expected)-(a.actual-a.expected))[0];
  if (rival && rival.actual-rival.expected>=2) return {title:'You defied the odds',detail:`${(rival.actual-rival.expected).toFixed(1)} more head-to-head points than expected vs ${rival.name}`};
  if (r.league.net>=100) return {title:'Your climb through the League',detail:`+${Math.round(r.league.net)} net Elo · ${Math.round(r.league.peak ?? 1000)} peak`};
  return {title:r.wins ? 'Your mark on Arrakis' : 'Your Arrakis adventure',detail:`${r.games} games · ${r.wins} wins · ${r.uniqueOpponents} opponents`};
}
