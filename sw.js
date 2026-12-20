/* Offline cache for F.A.G. Night. build.py fills in VERSION and FILES. */
const VERSION='236b439de5';
const FILES=[
 "./",
 "./arkham-casebook/",
 "./arkham-lcg/",
 "./botse/",
 "./fonts/bangers-latin-400-normal.woff2",
 "./fonts/barlow-condensed-latin-500-normal.woff2",
 "./fonts/barlow-condensed-latin-600-normal.woff2",
 "./fonts/barlow-condensed-latin-700-normal.woff2",
 "./fonts/barlow-latin-400-italic.woff2",
 "./fonts/barlow-latin-400-normal.woff2",
 "./fonts/barlow-latin-500-normal.woff2",
 "./fonts/barlow-latin-600-normal.woff2",
 "./fonts/barlow-latin-700-normal.woff2",
 "./fonts/big-shoulders-display-latin-600-normal.woff2",
 "./fonts/big-shoulders-display-latin-800-normal.woff2",
 "./fonts/titan-one-latin-400-normal.woff2",
 "./fonts/rye-latin-400-normal.woff2",
 "./fonts/black-ops-one-latin-400-normal.woff2",
 "./fonts/chango-latin-400-normal.woff2",
 "./fonts/cinzel-latin-500-normal.woff2",
 "./fonts/cinzel-latin-700-normal.woff2",
 "./fonts/courier-prime-latin-400-italic.woff2",
 "./fonts/courier-prime-latin-400-normal.woff2",
 "./fonts/courier-prime-latin-700-italic.woff2",
 "./fonts/courier-prime-latin-700-normal.woff2",
 "./fonts/eb-garamond-latin-400-italic.woff2",
 "./fonts/eb-garamond-latin-400-normal.woff2",
 "./fonts/eb-garamond-latin-600-italic.woff2",
 "./fonts/eb-garamond-latin-600-normal.woff2",
 "./fonts/eb-garamond-latin-700-italic.woff2",
 "./fonts/eb-garamond-latin-700-normal.woff2",
 "./fonts/fonts.css",
 "./fonts/grenze-gotisch-latin-600-normal.woff2",
 "./fonts/grenze-gotisch-latin-700-normal.woff2",
 "./fonts/ibm-plex-mono-latin-400-normal.woff2",
 "./fonts/ibm-plex-mono-latin-500-normal.woff2",
 "./fonts/ibm-plex-mono-latin-600-normal.woff2",
 "./fonts/ibm-plex-sans-latin-400-normal.woff2",
 "./fonts/ibm-plex-sans-latin-500-normal.woff2",
 "./fonts/ibm-plex-sans-latin-600-normal.woff2",
 "./fonts/im-fell-english-latin-400-italic.woff2",
 "./fonts/im-fell-english-latin-400-normal.woff2",
 "./fonts/im-fell-english-sc-latin-400-normal.woff2",
 "./fonts/league-gothic-latin-400-normal.woff2",
 "./fonts/libre-caslon-text-latin-400-italic.woff2",
 "./fonts/libre-caslon-text-latin-400-normal.woff2",
 "./fonts/libre-caslon-text-latin-700-normal.woff2",
 "./fonts/poppins-latin-700-normal.woff2",
 "./fonts/source-sans-3-latin-400-italic.woff2",
 "./fonts/source-sans-3-latin-400-normal.woff2",
 "./fonts/source-sans-3-latin-600-italic.woff2",
 "./fonts/source-sans-3-latin-600-normal.woff2",
 "./fonts/source-sans-3-latin-700-italic.woff2",
 "./fonts/source-sans-3-latin-700-normal.woff2",
 "./fonts/special-elite-latin-400-normal.woff2",
 "./icons/apple-touch-icon.png",
 "./icons/fag-night-icon-rounded.svg",
 "./icons/fag-night-icon.svg",
 "./icons/favicon-32.png",
 "./icons/favicon.png",
 "./icons/icon-1024.png",
 "./icons/icon-192.png",
 "./icons/icon-512.png",
 "./icons/icon-maskable-512.png",
 "./lib/mermaid.min.js",
 "./manifest.webmanifest",
 "./marvel-champions/",
 "./menu/",
 "./nemesis/"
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
