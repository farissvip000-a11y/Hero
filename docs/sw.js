// Heroes SW build 1.3.0.20261231.4 — network-first shell (updates arrive), never cache non-200, audio cache preserved.
const BUILD='1.3.0.20261231.4';
const SHELL_CACHE='heroes-shell-'+BUILD;
const AUDIO_CACHE='heroes-audio-v1';
const SHELL=['./','index.html','style.css','app.js','data.js','manifest.webmanifest','book-pages.js','math-lab.js','letters.js','reading.js'];
self.addEventListener('install',e=>{e.waitUntil((async()=>{
  const c=await caches.open(SHELL_CACHE);
  await Promise.allSettled(SHELL.map(async u=>{try{const r=await fetch(u,{cache:'no-store'});if(r.ok)await c.put(u,r)}catch(_){}}));
  await self.skipWaiting();
})())});
self.addEventListener('activate',e=>{e.waitUntil((async()=>{
  const ks=await caches.keys();
  await Promise.all(ks.filter(k=>k.startsWith('heroes-')&&k!==SHELL_CACHE&&k!==AUDIO_CACHE).map(k=>caches.delete(k)));
  await self.clients.claim();
})())});
self.addEventListener('fetch',e=>{
  const url=new URL(e.request.url);
  if(e.request.method!=='GET'||url.origin!==location.origin)return;
  const isAudio=url.pathname.includes('/audio/')||url.pathname.includes('/pages/')||url.pathname.includes('/pages-text/');
  e.respondWith((async()=>{
    if(isAudio){
      const c=await caches.open(AUDIO_CACHE);const hit=await c.match(e.request);if(hit)return hit;
      const r=await fetch(e.request);if(r.ok)c.put(e.request,r.clone());return r;
    }
    try{
      const r=await fetch(e.request);
      if(r.ok){const c=await caches.open(SHELL_CACHE);c.put(e.request,r.clone())}
      return r;
    }catch(_){
      const hit=await caches.match(e.request);if(hit)return hit;
      if(e.request.mode==='navigate'){const idx=await caches.match('index.html');if(idx)return idx}
      return new Response('غير متصل',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}});
    }
  })());
});
