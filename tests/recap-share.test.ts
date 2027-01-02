import {it,expect} from 'vitest';
import {buildPersonalRecap} from '../src/lib/personal-recap';
import {recapReferral,recapSpotlight} from '../src/lib/recap-share';
it('encodes the real player key in the .cc referral URL',()=>{expect(recapReferral('muaddib (lkchehade)')).toBe('https://dunestats.cc/r/muaddib%20(lkchehade)');});
it('features tournament success when it stands out and provides a safe empty-year fallback',()=>{
 const r=buildPersonalRecap('alice',[],[],[{tournament_num:1,name:'Cup',start_date:'2026-11-01',end_date:null}],[{tournament_num:1,round_type:'Final',table_identifier:'Grand Final',placement:1,player_name:'Alice'}]);
 expect(recapSpotlight(r).detail).toBe('Grand final #1 · Tournament #1');
 expect(recapSpotlight(buildPersonalRecap('alice',[],[],[],[])).detail).toBe('0 games · 0 wins · 0 opponents');
});
