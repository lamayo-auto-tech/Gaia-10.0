// Versioned same-origin cache: only public static assets and the app shell.
const CACHE="gaia-mobile-v1-20261119-edit-search";
const ASSETS=["./","./index.html","./styles.css","./app.js","./store.mjs","./icon.svg","./manifest.webmanifest"];
self.addEventListener("install",event=>{
  event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(ASSETS)).then(()=>self.skipWaiting()));
});
self.addEventListener("activate",event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(
    keys.filter(k=>k.startsWith("gaia-mobile-")&&k!==CACHE).map(k=>caches.delete(k))
  )).then(()=>self.clients.claim()));
});
self.addEventListener("fetch",event=>{
  const req=event.request;
  if(req.method!=="GET"||new URL(req.url).origin!==self.location.origin)return;
  const path=new URL(req.url).pathname;
  if(path.startsWith("/api/")||path.startsWith("/.netlify/")||
     req.headers.has("Authorization")||req.headers.has("Cookie"))return;
  if(req.mode==="navigate"){
    event.respondWith(fetch(req).catch(()=>caches.match("./index.html")));
    return;
  }
  const allowed=new Set(ASSETS.map(p=>new URL(p,self.registration.scope).pathname));
  if(!allowed.has(path))return;
  event.respondWith(caches.match(req).then(cached=>cached??fetch(req)));
});
