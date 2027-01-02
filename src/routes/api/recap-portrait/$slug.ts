import { createFileRoute } from '@tanstack/react-router';
import { ALL_LEADERS } from '@/lib/leader-slug';
export const Route = createFileRoute('/api/recap-portrait/$slug')({
  server:{handlers:{GET:async({params})=>{
    // Fixed public artwork only: no caller-supplied upstream host or path.
    if(!ALL_LEADERS.some(l=>l.slug===params.slug))return new Response('Not found',{status:404});
    try {
      const upstream=await fetch(`https://pub-5ba61a8dddbc4336a6bacebf469db456.r2.dev/${params.slug}.jpg`,{signal:AbortSignal.timeout(12000),redirect:'error'});
      if(!upstream.ok)return new Response('Portrait unavailable',{status:404});
      return new Response(upstream.body,{headers:{'Content-Type':'image/jpeg','Cache-Control':'public, max-age=86400','X-Content-Type-Options':'nosniff'}});
    }catch{return new Response('Portrait unavailable',{status:502});}
  }}}
});
