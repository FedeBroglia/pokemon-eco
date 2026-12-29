// Keep offline hiking independent of map libraries, tiles and media.
const CACHE_NAME='pokemon-eco-pwa-v65';
const shell=['./trail.html','./js/engine/trail.js'];
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const store=await caches.open(CACHE_NAME);
  await store.addAll(shell.map(url=>new Request(new URL(url,self.registration.scope),{cache:'reload'})));
  await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  for(const name of await caches.keys())if(name.startsWith('pokemon-eco-pwa-v')&&name!==CACHE_NAME)await caches.delete(name);
  await self.clients.claim();
})()));
self.addEventListener('message',event=>{
  if(event.data==='check-trail')event.waitUntil((async()=>{
    const store=await caches.open(CACHE_NAME);
    const ready=(await Promise.all(shell.map(path=>store.match(path)))).every(r=>r?.ok);
    event.ports[0]?.postMessage(ready);
  })());
});
self.addEventListener('fetch',event=>{
  const req=event.request;
  if(req.method!=='GET'||!req.url.startsWith(self.registration.scope))return;
  const file=req.url.slice(self.registration.scope.length).split('?')[0];
  if(file==='js/engine/trail.js'||file==='trail.html'){
    event.respondWith(caches.open(CACHE_NAME).then(async store=>(await store.match('./'+file))||fetch(req)));
  }else if(req.mode==='navigate'&&(!file||file==='index.html')){
    event.respondWith((async()=>{
      const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),8500);
      try{
        const response=await fetch(req,{cache:'no-cache',signal:controller.signal});
        if(response.ok)return response;
      }catch{}finally{clearTimeout(timer)}
      return (await caches.open(CACHE_NAME)).match('./trail.html');
    })());
  }else if(/\.(html|css|js|webmanifest)$/i.test(file))event.respondWith(fetch(req,{cache:'no-cache'}));
});
