import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { Download, Share2 } from 'lucide-react';
import { makeRecapImage } from '@/lib/recap-share-image';
import { recapReferral } from '@/lib/recap-share';
import type { PersonalRecap } from '@/lib/personal-recap';
export function RecapShare({recap:r}:{recap:PersonalRecap}) {
  const [blob,setBlob]=useState<Blob|null>(null),[url,setUrl]=useState(''),[busy,setBusy]=useState(false);
  useEffect(()=>{setBlob(null);setUrl('');},[r]);
  useEffect(()=>{if(!blob)return;const u=URL.createObjectURL(blob);setUrl(u);return()=>URL.revokeObjectURL(u);},[blob]);
  const filename=`dune-stats-2026-${r.playerKey.replace(/[^a-z0-9-]/g,'-')}.png`;
  const download=()=>{if(!blob)return;const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=filename;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),30000);};
  const share=async()=>{if(!blob)return;const file=new File([blob],filename,{type:'image/png'});if(!navigator.canShare?.({files:[file]})){download();toast.info('Image downloaded. Attach it to your social post.');return;}try{await navigator.share({files:[file],title:`${r.name} · 2026 Recap`,text:`My year on Arrakis. Play with me: ${recapReferral(r.playerKey)}`});}catch(e){if((e as DOMException).name!=='AbortError')toast.error('Sharing unavailable. Use Download image instead.');}};
  return <section aria-label="Share your recap" className="rounded-xl border border-sand/40 bg-card p-4 space-y-3"><h2 className="font-display text-lg text-sand">Your year, ready to share</h2><p className="text-sm text-muted-foreground">A personal 1080 × 1350 portrait with your highlights, leader portraits and referral link. Download it for Discord or social media; mobile sharing offers supported apps and Save to Files.</p>
    {!blob&&<Button disabled={busy} onClick={async()=>{setBusy(true);try{setBlob(await makeRecapImage(r));}catch{toast.error('The share image could not be prepared. Please try again.');}finally{setBusy(false);}}}><Share2 className="size-4"/>{busy?'Preparing image…':'Prepare share image'}</Button>}
    {url&&<><img src={url} alt={`${r.name}'s shareable 2026 recap`} width={1080} height={1350} className="w-full max-w-sm mx-auto rounded-lg"/><div className="flex flex-wrap gap-2"><Button onClick={download}><Download className="size-4"/>Download image</Button><Button variant="outline" onClick={()=>void share()}><Share2 className="size-4"/>Share image</Button></div></>}
    <p className="text-xs text-muted-foreground break-all">Your referral: {recapReferral(r.playerKey)}</p><p className="text-xs text-muted-foreground">Suggested caption: “My 2026 on Arrakis: {r.games} games, {r.wins} wins. Who’s joining me for the next chapter?”</p>
  </section>;
}
