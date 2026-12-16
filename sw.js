/* Versioned, complete static release cache. No game records are cached here. */
importScripts('sw-assets.js');
const PREFIX='rpg-systema-shell-',CACHE=PREFIX+self.RPG_ASSETS.version,scope=new URL(self.registration.scope),urls=self.RPG_ASSETS.paths.map(p=>new URL(p,scope).href),allowed=new Set(urls);
self.addEventListener('install',event=>event.waitUntil((async()=>{const c=await caches.open(CACHE);try{await c.addAll(urls.map(u=>new Request(u,{cache:'reload'})));}catch(e){await caches.delete(CACHE);throw e;}})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{for(const k of await caches.keys())if(k.startsWith(PREFIX)&&k!==CACHE)await caches.delete(k);await self.clients.claim();})()));
self.addEventListener('fetch',event=>{const r=event.request;if(r.method!=='GET')return;const u=new URL(r.url);if(u.origin!==scope.origin||!u.pathname.startsWith(scope.pathname))return;u.search='';u.hash='';if(u.pathname===scope.pathname)u.pathname+='index.html';if(!allowed.has(u.href))return;event.respondWith((async()=>{const c=await caches.open(CACHE),hit=await c.match(u.href);return hit||fetch(r);})());});
