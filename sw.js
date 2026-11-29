const CACHE = "mis-metas-shell-v2-4-2";
const ROOT = self.registration.scope;
const ASSETS = [
  "./","./index.html","./style.css?r=24b","./app.js?r=24b","./model.js?r=24b","./visuals.js?r=24b","./vault.js?r=24b","./process-map.js?r=24b","./finances22.js?r=24b","./merge22.js?r=24b","./circuit-map.js?r=24b","./orbit-map.js?r=24b","./manifest.webmanifest",
  "./assets/favicon-metas-v3-48.png","./assets/logo-metas-v3-96.png","./assets/logo-metas-v3-192.png","./assets/apple-touch-metas-v4-192.png",
  "./assets/logo-metas-v3-512.png","./assets/logo-metas-maskable-v4-512.png","./assets/logo-metas-any-v4-192.png","./assets/logo-metas-any-v4-512.png","./assets/splash-metas-v3.webp","./assets/avatar-yo-aurora.webp"
];
const URLS = new Set(ASSETS.map(path=>new URL(path,ROOT).href));
self.addEventListener("install",event=>{
  event.waitUntil(caches.open(CACHE)
    .then(cache=>cache.addAll([...URLS].map(url=>new Request(url,{cache:"reload"}))))
    .then(()=>self.skipWaiting()));
});
self.addEventListener("activate",event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys
    .filter(key=>key!==CACHE && (/^mis-metas-shell-v/.test(key) || key==="metas-v7"))
    .map(key=>caches.delete(key)))).then(()=>self.clients.claim()));
});
self.addEventListener("fetch",event=>{
  const {request}=event;
  if (request.method!=="GET") return;
  const url=new URL(request.url);
  const entry=url.origin+url.pathname;
  const launchesApp=request.mode==="navigate" && (entry===ROOT || entry===new URL("index.html",ROOT).href);
  if (!launchesApp && !URLS.has(request.url)) return;
  const lookup=launchesApp?ROOT:request;
  event.respondWith(caches.open(CACHE).then(async cache=>(await cache.match(lookup)) || fetch(request)));
});
