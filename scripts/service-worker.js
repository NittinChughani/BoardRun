// Built with an exact, versioned static-asset allowlist.
// No caching of HDL input, API responses, user data or release checks.
const CONFIG=__BOARDRUN_CONFIG__;
const scope=new URL(self.registration.scope);
const prefix="boardrun-static:"+scope.pathname+":";
const cacheName=prefix+CONFIG.version;
const assets=new Set(CONFIG.assets.map(path=>new URL(path,scope).href));
const home=new URL("./index.html",scope).href;
self.addEventListener("install",event=>{
 event.waitUntil((async()=>{
  const cache=await caches.open(cacheName);
  await cache.addAll([...assets].map(url=>new Request(url,{cache:"reload",credentials:"same-origin"})));
  await self.skipWaiting();
 })());
});
self.addEventListener("activate",event=>{
 event.waitUntil((async()=>{
  for(const name of await caches.keys())if(name.startsWith(prefix)&&name!==cacheName)await caches.delete(name);
  await self.clients.claim();
 })());
});
self.addEventListener("fetch",event=>{
 const request=event.request,url=new URL(request.url);
 if(request.method!=="GET"||url.origin!==scope.origin)return;
 if(request.mode==="navigate"&&url.pathname.startsWith(scope.pathname)){
  event.respondWith(fetch(request).catch(async()=>{const cache=await caches.open(cacheName);const path=url.pathname;const fallback=path===scope.pathname||path===new URL(home).pathname?home:new URL("./offline.html",scope).href;return await cache.match(fallback)||Response.error();}));
  return;
 }
 if(!assets.has(url.href))return;
 event.respondWith((async()=>await (await caches.open(cacheName)).match(url.href)||fetch(request))());
});
