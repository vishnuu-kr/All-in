
const prefix='allin-'+self.registration.scope+'-'
const name=prefix+'mycgfwiy'
const files=["./app.webmanifest","./apple-touch-icon.png","./back.svg","./cascade.wav","./click.wav","./display.woff2","./face0.webp","./face1.webp","./face2.webp","./face3.webp","./face4.webp","./face5.webp","./face6.webp","./face7.webp","./face8.webp","./flip.wav","./grain.webp","./hero.webp","./icon-192.png","./icon-512.png","./index.html","./inter-LICENSE.txt","./launch.webp","./manrope-LICENSE.txt","./mark.png","./mark.svg","./maskable-512.png","./pot0.webp","./pot1.webp","./pot2.webp","./pot3.webp","./pot4.webp","./rack-layer0.webp","./rack-layer1.webp","./rack-layer2.webp","./rack-layer3.webp","./rack-layer4.webp","./rack0.webp","./rack1.webp","./rack2.webp","./rack3.webp","./rack4.webp","./text.woff2","./assets/index-7xoJVGcT.js","./assets/index-DrBBzyLF.css"]
self.addEventListener('install',event=>event.waitUntil(caches.open(name).then(cache=>cache.addAll(files.map(path=>new Request(path,{cache:"reload"}))))))
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(prefix)&&k!==name).slice(0,-1).map(k=>caches.delete(k)))).then(()=>self.clients.claim())))
self.addEventListener('message',event=>{
 if(event.data==='apply')event.waitUntil(self.skipWaiting())
 if(event.data==='verify')event.waitUntil(caches.open(name).then(async c=>{
   const present=new Set((await c.keys()).map(r=>r.url))
   event.ports[0].postMessage(files.every(path=>present.has(new URL(path,self.registration.scope).href))?'mycgfwiy':null)
 }))
})
self.addEventListener('fetch',event=>{
 const url=new URL(event.request.url)
 if(url.origin!==location.origin||event.request.method!=='GET')return
 if(!url.href.startsWith(self.registration.scope))return
 const file=url.pathname.slice(new URL(self.registration.scope).pathname.length)
 const key='./'+(file||'index.html')
 if(files.includes(key))event.respondWith(caches.open(name).then(c=>c.match(key).then(hit=>hit||fetch(event.request).then(async res=>{if(res.ok)await c.put(key,res.clone());return res}))))
})