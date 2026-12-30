import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { readdirSync, writeFileSync } from 'node:fs'
export default defineConfig({
  base: './',
  plugins: [
    react(),
    {
      name: 'offline-table',
      apply: 'build',
      closeBundle() {
        const files = readdirSync('dist', { recursive: true, withFileTypes: true })
          .filter((d) => d.isFile() && d.name !== 'sw.js')
          .map((d) => './' + (d.parentPath.endsWith('assets') ? 'assets/' : '') + d.name)
        writeFileSync(
          'dist/sw.js',
          `
const prefix='allin-'+self.registration.scope+'-'
const name=prefix+'${Date.now()}'
const files=${JSON.stringify(files)}
self.addEventListener('install',event=>event.waitUntil(caches.open(name).then(cache=>cache.addAll(files)).then(()=>self.skipWaiting())))
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(prefix)&&k!==name).map(k=>caches.delete(k)))).then(()=>self.clients.claim())))
self.addEventListener('fetch',event=>{
 const url=new URL(event.request.url)
 if(url.origin!==location.origin||event.request.method!=='GET')return
 if(!url.href.startsWith(self.registration.scope))return
 const file=url.pathname.slice(new URL(self.registration.scope).pathname.length)
 const key='./'+(file||'index.html')
 if(files.includes(key))event.respondWith(caches.open(name).then(c=>c.match(key)).then(hit=>hit||fetch(event.request)))
})`,
        )
      },
    },
  ],
})
