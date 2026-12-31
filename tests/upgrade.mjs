import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { savedGame } from './db.mjs'
const script = readFileSync('dist/sw.js', 'utf8')
const build = script.match(/const name=prefix\+'(\w+)'/)[1]
let version = build,
  interrupt = false
const files = JSON.parse(script.match(/const files=(\[.*\])/)[1])
const types = {
  js: 'application/javascript',
  css: 'text/css',
  html: 'text/html',
  webmanifest: 'application/manifest+json',
  webp: 'image/webp',
  svg: 'image/svg+xml',
  png: 'image/png',
  wav: 'audio/wav',
  woff2: 'font/woff2',
}
const server = createServer((req, res) => {
  const path = req.url.split('?')[0].replace('/All-in/', '') || 'index.html'
  if ((path !== 'sw.js' && !files.includes('./' + path)) || (interrupt && path === 'click.wav')) {
    res.writeHead(404)
    res.end()
    return
  }
  const type = path.split('.').pop()
  res.writeHead(200, { 'Content-Type': types[type] || 'text/plain', 'Cache-Control': 'no-store' })
  const data = readFileSync('dist/' + path)
  res.end(type === 'js' ? data.toString().replaceAll(build, version) : data)
})
server.listen(0, '127.0.0.1')
await once(server, 'listening')
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage({ viewport: { width: 375, height: 667 }, reducedMotion: 'reduce' })
  page.setDefaultTimeout(9000)
  const btn = (name) => page.getByRole('button', { name, exact: true })
  const tap = (name) => btn(name).click()
  await page.goto('http://127.0.0.1:' + server.address().port + '/All-in/')
  await page.getByText('Ready offline', { exact: true }).waitFor()
  await page.getByRole('button', { name: /Quick play/ }).click()
  await btn('Call 100').click({ delay: 550 })
  await page.getByText('Mia’s turn').waitFor()
  const before = await savedGame(page)
  const update = () =>
    page.evaluate(async () => {
      const reg = await navigator.serviceWorker.ready
      await reg.update()
      const w = reg.installing
      if (!w) return reg.waiting ? 'installed' : 'redundant'
      return new Promise((resolve) => {
        const check = () => {
          if (['installed', 'redundant'].includes(w.state)) resolve(w.state)
        }
        w.addEventListener('statechange', check)
        check()
      })
    })
  interrupt = true
  version = build + 'fail'
  assert.equal(await update(), 'redundant')
  interrupt = false
  version = build + 'next'
  assert.equal(await update(), 'installed')
  await tap('Table menu')
  await tap('Settings')
  await page.getByText('Update ready after this hand.').waitFor()
  assert.equal(await btn('Apply update').count(), 0)
  await tap('Table')
  await tap('Correct a hand')
  await tap('Void misdeal')
  await tap('Void hand')
  await tap('Table menu')
  await tap('Settings')
  await tap('Apply update')
  await page.getByText(new RegExp('Build ' + version)).waitFor()
  await page.getByText('Ready offline', { exact: true }).waitFor()
  const after = await savedGame(page)
  assert.equal(after.voided, true)
  assert.equal(before.hand, after.hand)
  await page.context().setOffline(true)
  await page.reload()
  await tap('Table')
  await tap('Undo')
  await page.getByText('Mia’s turn').waitFor()
  assert.deepEqual(await savedGame(page), before)
  console.log('Interrupted installation, staged app update, subpath offline reload and undo passed')
} finally {
  await browser.close()
  server.close()
}
