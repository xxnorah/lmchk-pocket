const CACHE='lmchk-pocket-v1.1.0';
const ROOT=new URL('./',self.location.href);
const FILES=['./','./index.html','./styles.css','./app.js','./core.js','./cases.js','./answers.js','./manifest.webmanifest','./icon.svg','./icon-192.png','./icon-512.png','./icon-maskable.png'];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(FILES.map(f=>new URL(f,ROOT).href))).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('lmchk-pocket-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('message',event=>{if(event.data==='CACHE_READY')event.ports[0]?.postMessage({ready:true,version:CACHE});});
self.addEventListener('fetch',event=>{
  const req=event.request,url=new URL(req.url);
  if(req.method!=='GET'||url.origin!==ROOT.origin||!url.pathname.startsWith(ROOT.pathname))return;
  event.respondWith(caches.open(CACHE).then(async cache=>{
    if(req.mode==='navigate')return (await cache.match(new URL('./index.html',ROOT).href))||fetch(req);
    return (await cache.match(req))||fetch(req);
  }));
});
