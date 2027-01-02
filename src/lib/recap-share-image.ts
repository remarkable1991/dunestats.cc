import type { PersonalRecap } from './personal-recap';
import { recapReferral, recapSpotlight } from './recap-share';
import { leaderSlug } from './leader-slug';
import logo from '@/assets/logo.png.asset.json';
import ix from '@/assets/ix.png.asset.json';
import up from '@/assets/uprising.png.asset.json';
import base from '@/assets/base-leaders.png.asset.json';
import immo from '@/assets/immo.png.asset.json';
import epic from '@/assets/epic.png.asset.json';
const signed = (n:number) => `${n>0?'+':''}${Math.round(n)}`;
async function image(src:string) {
  const img = new Image(); img.crossOrigin='anonymous'; img.src=src;
  await img.decode(); return img;
}
/** Browser-only invocation; all imagery is existing public artwork, not generated or uploaded. */
export async function makeRecapImage(r:PersonalRecap):Promise<Blob> {
  await document.fonts.ready;
  const c=document.createElement('canvas'); c.width=1080;c.height=1350;
  const context=c.getContext('2d'); if(!context) throw new Error('Image export unavailable');
  const x: CanvasRenderingContext2D = context;
  const bg=x.createLinearGradient(0,0,1080,1350);bg.addColorStop(0,'#18282e');bg.addColorStop(1,'#080e14');x.fillStyle=bg;x.fillRect(0,0,1080,1350);
  const gold='#dfb77b', light='#f4ece0', muted='#a2b1b4', teal='#63b9ae';
  function text(t:string,px:number,py:number,size=26,color=light,max=940) {x.fillStyle=color;x.font=`${size>=40?'bold ':''}${size}px sans-serif`;x.fillText(t,px,py,max);}
  function box(px:number,py:number,w:number,h:number) {x.fillStyle='#ffffff08';x.strokeStyle='#dfb77b45';x.lineWidth=2;x.beginPath();x.roundRect(px,py,w,h,20);x.fill();x.stroke();}
  const mode=r.modes[0]; const iconSources=[mode?.name.startsWith('Uprising')?up.url:base.url,...(mode?.name.includes('Rise of Ix')?[ix.url]:[]),...(mode?.name.includes('Immortality')?[immo.url]:[]),...(mode?.name.includes('Epic')?[epic.url]:[])];
  const featured=[r.leaders[0],r.bestLeader].filter((v):v is NonNullable<typeof v>=>!!v);
  const [brand,portraits,icons]=await Promise.all([image(logo.url),Promise.all(featured.map(async l=>{try{return await image(`/api/recap-portrait/${leaderSlug(l.name)}`);}catch{return null;}})),Promise.all(iconSources.map(image))]);
  x.drawImage(brand,64,40,90,90);text('DUNE STATS',178,79,32,gold);text('YOUR YEAR ON ARRAKIS',178,112,21,muted);text('2026',798,111,78,gold,220);
  text(r.name,64,202,62,light);const spotlight=recapSpotlight(r);text(spotlight.title,64,253,34,teal);text(spotlight.detail,64,292,25,muted);
  const values=[['GAMES',`${r.games}`],['WINS',`${r.wins} · ${r.games?Math.round(r.wins/r.games*100):0}%`],['LEAGUE / OTHER',`${r.leagueGames} / ${r.nonLeagueGames}`]];
  values.forEach(([label,value],i)=>{box(64+i*322,326,306,126);text(value,84+i*322,385,44,gold,266);text(label,84+i*322,423,20,muted,266);});
  featured.forEach((l,i)=>{const px=64+i*484;box(px,476,468,156);const portrait=portraits[i];if(portrait){x.save();x.beginPath();x.roundRect(px+12,488,108,132,12);x.clip();x.drawImage(portrait,px+12,488,108,132);x.restore();}text(i?'BEST LEADER · 5+ GAMES':'FAVORITE LEADER',px+136,510,18,gold,318);text(l.name,px+136,550,27,light,314);text(`${l.games} games · ${Math.round(l.winRate*100)}% wins`,px+136,591,23,muted,314);});
  box(64,654,952,100);icons.forEach((img,i)=>x.drawImage(img,82+i*58,676,48,48));const offset=82+icons.length*58;text(mode?.name===r.bestMode?.name?'FAVORITE & BEST MODE · 5+ GAMES':'FAVORITE MODE',offset,689,18,gold,880-offset);text(mode?.name??'No recorded mode',offset,727,26,light,880-offset);
  box(64,776,468,166);box(548,776,468,166);
  text('OVERALL ELO',86,813,20,muted);text(`${signed(r.overall.net)} net · ${r.overall.peak==null?'—':Math.round(r.overall.peak)} peak`,86,854,33,gold,420);text(`${signed(r.overall.gains)} gained / ${signed(r.overall.losses)} lost`,86,898,23,muted,420);
  text('LEAGUE ELO',570,813,20,muted);text(`${signed(r.league.net)} net · ${r.league.peak==null?'—':Math.round(r.league.peak)} peak`,570,854,33,teal,420);text(`Best rank ${r.league.bestRank==null?'—':`#${r.league.bestRank}`} · ${r.league.ratedGames} rated games`,570,898,23,muted,420);
  text(`${r.tournaments.length} tournaments`,64,995,30,gold);text(`${r.activeDays} active days · ${r.longestStreak}-day streak`,548,995,28,light,468);
  text(r.biggestWin?`Biggest win: ${r.biggestWin.points} vs ${r.biggestWin.opponentPoints} VP (+${r.biggestWin.margin})`:'No recorded wins',64,1040,25,muted);
  text(r.biggestLoss?`Biggest loss: ${r.biggestLoss.points} vs ${r.biggestLoss.opponentPoints} VP (${r.biggestLoss.margin} behind)`:'No recorded losses',64,1078,25,muted);
  const opponent=r.rivals[0];text(opponent?`Regular rival: ${opponent.name} · ${opponent.games} games`:`${r.uniqueOpponents} unique opponents`,64,1126,27,light);
  if(opponent?.compared)text(`${opponent.actual>=opponent.expected?'Above':'Below'} Elo expectation vs ${opponent.name}: ${Math.abs(opponent.actual-opponent.expected).toFixed(1)} head-to-head points`,64,1164,23,teal);
  text('PLAY YOUR NEXT CHAPTER WITH ME',64,1204,21,teal);text(decodeURI(recapReferral(r.playerKey)).replace('https://',''),64,1246,34,gold);
  text('Recorded 2026 games only · Historic mass imports excluded',64,1307,19,muted);
  return new Promise((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(new Error('Image export failed')),'image/png'));
}
