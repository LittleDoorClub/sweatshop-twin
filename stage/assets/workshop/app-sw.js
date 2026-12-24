// Names come from content hashes in pack.mjs. No HTML, Access redirects,
// API calls, camera data, job files or edition-specific code enter this cache.
const prefix='sweatshop-shared-',version=prefix+'BUILD_VERSION';
const allow=new Set(/*PUBLIC_FILES*/[]);
const base=new URL('static/',self.registration.scope).href;
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  await self.clients.claim();
  for(const name of await caches.keys())if(name.startsWith(prefix)&&name!==version)await caches.delete(name);
})()));
self.addEventListener('fetch',event=>{
  const req=event.request;
  if(req.method!=='GET'||req.mode==='navigate'||req.headers.has('Range')||!req.url.startsWith(base)||!allow.has(req.url.slice(base.length)))return;
  event.respondWith((async()=>{
    const store=await caches.open(version).catch(()=>null);
    const found=await store?.match(req).catch(()=>null);
    if(found)return found;
    const response=await fetch(req);
    if(store&&response.status===200&&!response.redirected&&response.type==='basic'&&
       !/html/i.test(response.headers.get('content-type')||'')&&!/no-store/i.test(response.headers.get('cache-control')||'')){
      event.waitUntil(store.put(req,response.clone()).catch(()=>{}));
    }
    return response;
  })());
});
// First navigation starts before the worker controls the page. Seed the two shared entry files.
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  const store=await caches.open(version);
  await Promise.all([...allow].filter(name=>/^shop-[a-f0-9]+\.(mjs|css)$/.test(name)).map(async name=>{
    const url=base+name;
    if(await store.match(url))return;
    const r=await fetch(url,{cache:'force-cache',credentials:'same-origin',redirect:'error'});
    if(r.status===200&&r.type==='basic'&&!/html/i.test(r.headers.get('content-type')||'')&&!/no-store/i.test(r.headers.get('cache-control')||''))await store.put(url,r);
  }));
})().catch(()=>{})));
