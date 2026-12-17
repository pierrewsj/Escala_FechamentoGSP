const CACHE = 'shift9132-shell-v1';
const SHELL = ['./','./index.html','./assets/style.css','./assets/app.js','./assets/icon.svg','./assets/icon-192.png','./assets/icon-512.png','./manifest.webmanifest'];
self.addEventListener('install',ev=>{ev.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL)));self.skipWaiting();});
self.addEventListener('activate',ev=>{ev.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE).map(k=>caches.delete(k)))));self.clients.claim();});
self.addEventListener('fetch',ev=>{
  const url=new URL(ev.request.url);
  if(url.origin!==self.location.origin || url.pathname.endsWith('/assets/config.js')) return;
  if(ev.request.mode==='navigate') {ev.respondWith(fetch(ev.request).catch(()=>caches.match('./index.html')));return;}
  ev.respondWith(caches.match(ev.request).then(x=>x||fetch(ev.request)));
});
