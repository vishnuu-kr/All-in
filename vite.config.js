import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { readdirSync, writeFileSync } from 'node:fs'
import { writeStartupImages } from './design/startup.mjs'
const version = Date.now().toString(36)
export default defineConfig({
  base: './',
  define: { __BUILD__: JSON.stringify(version) },
  plugins: [
    react(),
    {
      name: 'offline-table',
      apply: 'build',
      async closeBundle() {
        const files = readdirSync('dist', { recursive: true, withFileTypes: true })
          .filter((d) => d.isFile() && d.name !== 'sw.js' && !d.name.startsWith('launch-'))
          .map((d) => './' + (d.parentPath.endsWith('assets') ? 'assets/' : '') + d.name)
        // Avoid precaching dozens of other devices' launch images on each phone.
        await writeStartupImages()
        writeFileSync(
          'dist/sw.js',
          `
const prefix='allin-'+self.registration.scope+'-'
const name=prefix+'${version}'
const files=${JSON.stringify(files)}
self.addEventListener('install',event=>event.waitUntil(caches.open(name).then(cache=>cache.addAll(files.map(path=>new Request(path,{cache:"reload"}))))))
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(prefix)&&k!==name).slice(0,-1).map(k=>caches.delete(k)))).then(()=>self.clients.claim())))
self.addEventListener('message',event=>{
 if(event.data==='apply')event.waitUntil(self.skipWaiting())
 if(event.data==='verify')event.waitUntil(caches.open(name).then(async c=>{
   const present=new Set((await c.keys()).map(r=>r.url))
   event.ports[0].postMessage(files.every(path=>present.has(new URL(path,self.registration.scope).href))?'${version}':null)
 }))
})
self.addEventListener('fetch',event=>{
 const url=new URL(event.request.url)
 if(url.origin!==location.origin||event.request.method!=='GET')return
 if(!url.href.startsWith(self.registration.scope))return
 const file=url.pathname.slice(new URL(self.registration.scope).pathname.length)
 const key='./'+(file||'index.html')
 if(files.includes(key))event.respondWith(caches.open(name).then(c=>c.match(key).then(hit=>hit||fetch(event.request).then(async res=>{if(res.ok)await c.put(key,res.clone());return res}))))
})`,
        )
      },
    },
  ],
})
