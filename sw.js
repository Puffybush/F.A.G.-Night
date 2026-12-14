/* Offline cache for F.A.G. Night. build.py fills in VERSION and FILES. */
const VERSION='6ae4474c19';
const FILES=[
 "./",
 "./botse/",
 "./fonts/cinzel-latin-500-normal.woff2",
 "./fonts/cinzel-latin-700-normal.woff2",
 "./fonts/eb-garamond-latin-400-italic.woff2",
 "./fonts/eb-garamond-latin-400-normal.woff2",
 "./fonts/eb-garamond-latin-600-italic.woff2",
 "./fonts/eb-garamond-latin-600-normal.woff2",
 "./fonts/eb-garamond-latin-700-italic.woff2",
 "./fonts/eb-garamond-latin-700-normal.woff2",
 "./fonts/fonts.css",
 "./fonts/source-sans-3-latin-400-italic.woff2",
 "./fonts/source-sans-3-latin-400-normal.woff2",
 "./fonts/source-sans-3-latin-600-italic.woff2",
 "./fonts/source-sans-3-latin-600-normal.woff2",
 "./fonts/source-sans-3-latin-700-italic.woff2",
 "./fonts/source-sans-3-latin-700-normal.woff2",
 "./icons/apple-touch-icon.png",
 "./icons/favicon.png",
 "./icons/icon-192.png",
 "./icons/icon-512.png",
 "./icons/icon-maskable-512.png",
 "./manifest.webmanifest"
];
const CACHE='fag-night-'+VERSION;

self.addEventListener('install',e=>{
  e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})))));
});
self.addEventListener('activate',e=>{
  e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('fag-night-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});
self.addEventListener('message',e=>{if(e.data==='skip')self.skipWaiting()});
self.addEventListener('fetch',e=>{
  const r=e.request;
  if(r.method!=='GET'||new URL(r.url).origin!==location.origin)return;
  e.respondWith(caches.match(r,{ignoreSearch:true}).then(hit=>{
    if(hit)return hit;
    return fetch(r).catch(()=>r.mode==='navigate'?caches.match('./'):Response.error());
  }));
});
