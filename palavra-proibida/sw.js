/* abre sem internet depois da primeira visita; sempre tenta a versão nova primeiro */
const V='proibida-87047894',F=['./','index.html','rede.js','cartas.js','qrcode.js','titulo.woff2','texto-400.woff2','texto-700.woff2','manifest.webmanifest','icon-192.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(V).then(c=>c.addAll(F.map(f=>new Request(f,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('proibida-')&&x!==V).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return;
  e.respondWith(caches.open(V).then(async c=>{const w=new AbortController(),t=setTimeout(()=>w.abort(),4000);
    try{const r=await fetch(e.request,{signal:w.signal,...(e.request.mode==='navigate'?{}:{cache:'no-cache'})});clearTimeout(t);if(r.ok)c.put(e.request,r.clone());return r}
    catch{return await c.match(e.request,{ignoreSearch:true})||(e.request.mode==='navigate'?await c.match('./'):Response.error())}}))});
