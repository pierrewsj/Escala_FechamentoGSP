const CACHE = 'shift9132-shell-v6';
const SHELL = ['./','./index.html','./style.css','./app.js','./icon.svg','./icon-192.png','./icon-512.png','./manifest.webmanifest'];
self.addEventListener('install',ev=>{ev.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL)));self.skipWaiting();});
self.addEventListener('activate',ev=>{ev.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE).map(k=>caches.delete(k)))));self.clients.claim();});
self.addEventListener('fetch',ev=>{
  const url=new URL(ev.request.url);
  if(url.origin!==self.location.origin || url.pathname.endsWith('/config.js')) return;
  if(ev.request.mode==='navigate') {ev.respondWith(fetch(ev.request).catch(()=>caches.match('./index.html')));return;}
  if(/\.(?:js|css)$/.test(url.pathname)){ev.respondWith(fetch(ev.request).catch(()=>caches.match(ev.request)));return;}
  ev.respondWith(caches.match(ev.request).then(x=>x||fetch(ev.request)));

});
