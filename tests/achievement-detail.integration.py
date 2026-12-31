import os,json,urllib.request,concurrent.futures
URL=os.environ['SUPABASE_URL']+'/rest/v1/rpc/'
KEY=os.environ['SUPABASE_SERVICE_ROLE_KEY']
def rpc(name,data):
 req=urllib.request.Request(URL+name,data=json.dumps(data).encode(),headers={'apikey':KEY,'Authorization':'Bearer '+KEY,'Content-Type':'application/json'})
 try: return json.load(urllib.request.urlopen(req))
 except Exception as e: raise Exception(name+': '+str(e)+(e.read().decode() if hasattr(e,'read') else ''))
players=['shipitholla','spellcastermax','georgious','muaddib','muaddib (lkchehade)','alutacontinua','mercury','riven','24601']
profiles={p:rpc('get_player_achievements_season',{'p_player_key':p,'p_season_id':1})['achievements'] for p in players}
a=rpc('get_player_achievements_season',{'p_player_key':None,'p_season_id':1})['achievements']
def run(x):
 id=x['id'];d=rpc('get_achievement_detail',{'p_id':id,'p_season_id':1}); errors=[]
 for p,ach in profiles.items():
  y=next(z for z in ach if z['id']==id)
  h=next((z for z in d['holders']+d['closest'] if z['key']==p),None)
  for i,t in enumerate(y['tiers']):
   ht=next((z for z in h['tiers'] if z['t']==i+1),None) if h else None
   unlocked=bool(ht and ht['at'])
   if unlocked!=t['is_unlocked']: errors.append([id,p,t['tier'],t['is_unlocked'],unlocked,t['current'],ht])
 return errors
with concurrent.futures.ThreadPoolExecutor(max_workers=4) as e:
 out=[x for arr in e.map(run,a) for x in arr]
print('Compared',len(a),'achievements across',len(players),'profiles. Mismatches:',len(out))
for x in out: print(x)
assert not out, "Reconstructed tiers differ from profile achievements"

# Independently reconstruct the seasonal game-volume unlock date from the raw scorecards.
from datetime import datetime
from urllib.parse import urlencode

def read(path):
 request=urllib.request.Request(os.environ['SUPABASE_URL']+'/rest/v1/'+path,headers={'apikey':KEY,'Authorization':'Bearer '+KEY})
 return json.load(urllib.request.urlopen(request))
season=read('sp_seasons?id=eq.1&select=starts_at,ends_at')[0]
start=datetime.fromisoformat(season['starts_at']); end=datetime.fromisoformat(season['ends_at'])
detail=rpc('get_achievement_detail',{'p_id':'vol_games_season','p_season_id':1})
for player in ['shipitholla','spellcastermax','muaddib (lkchehade)']:
 rows=[];offset=0
 while True:
  batch=read('game_results?'+urlencode({'select':'id,game_id,games(created_at,source)','player_name':'ilike.'+player,'order':'id.asc','offset':offset,'limit':500}))
  rows+=batch
  if len(batch)<500:break
  offset+=500
 eligible=sorted((r for r in rows if start<=datetime.fromisoformat(r['games']['created_at'])<end),key=lambda r:(r['games']['created_at'],r['game_id'],r['id']))
 holder=next(h for h in detail['holders'] if h['key']==player)
 for i,t in enumerate(detail['achievement']['tiers']):
  recorded=next(h for h in holder['tiers'] if h['t']==i+1)
  if len(eligible)<t['target']:
   assert recorded['at'] is None
  else:
   source=eligible[t['target']-1]
   assert datetime.fromisoformat(recorded['at'])==datetime.fromisoformat(source['games']['created_at']), (player,t['tier'],'unlock date differs')
   assert recorded['legacy']==(source['games']['source']=='csv_seed')
print('Seasonal volume unlock dates match the exact threshold scorecards for three players.')
