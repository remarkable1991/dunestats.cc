import { apBreakdown, spBreakdown, type SpSources } from '../src/lib/reward-sources';
const key=process.env['SUPABASE_PUBLISHABLE_KEY']!;
const headers=new Headers({apikey:key,'Content-Type':'application/json'});
if(!key.startsWith('sb_')) headers.set('Authorization',`Bearer ${key}`);
async function rpc(name:string,body:object) {
 const r=await fetch(`${process.env['SUPABASE_URL']}/rest/v1/rpc/${name}`,{method:'POST',headers,body:JSON.stringify(body)});
 if(!r.ok) throw new Error(`${name} failed ${r.status}`);
 return r.json();
}
for(const season of [null,0,1]) {
 const ranking=new Map((await rpc('get_achievement_points_summary',{p_season_id:season})).map((r:any)=>[r.player_key,Number(r.ap)]));
 for(const player of ['spellcastermax','equality','shipitholla','muaddib','muaddib (lkchehade)','alutacontinua','riven','mercury']) {
  const [sp,ap]=await Promise.all([rpc('get_player_sp_sources',{p_player_key:player,p_season_id:season}),rpc('get_player_achievements_season',{p_player_key:player,p_season_id:season})]);
  const s=spBreakdown(sp as SpSources);
  if(s.sources.reduce((a,b)=>a+b.amount,0)!==s.total) throw new Error(`SP sources do not sum for ${player}`);
  const a=apBreakdown(ap.achievements,season!==null);
  if(a.total!==(ranking.get(player)??0)) throw new Error(`AP mismatch for ${player}, ${season}: ${a.total} vs ${ranking.get(player)??0}`);
 }
 console.log(`Season ${season??'lifetime'}: 8 SP source sums and 8 AP ranking comparisons passed.`);
}
