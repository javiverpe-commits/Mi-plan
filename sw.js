/* Mi plan: guarda la app para usarla sin conexión. No guarda ni envía datos personales. */
const V='mi-plan-1.16-93d5824a15';
const F=['./','manifest.webmanifest','icon-192.png','icon-512.png','apple-touch-icon.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(V).then(c=>c.addAll(F.map(u=>new Request(u,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('mi-plan-')&&x!==V).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return;
  if(e.request.mode==='navigate'){e.respondWith(caches.open(V).then(c=>c.match('./')).then(r=>r||fetch(e.request)));return}
  e.respondWith(caches.open(V).then(c=>c.match(e.request)).then(r=>r||fetch(e.request)));
});
