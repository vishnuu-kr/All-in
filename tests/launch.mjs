import { webkit } from 'playwright'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import { mkdirSync, readFileSync } from 'node:fs'

const url = process.env.APP_URL || 'http://localhost:4173/'
const read = (path) => readFileSync('dist/' + path, 'utf8')
const html = read('index.html')
const sw = read('sw.js')
for (const { src, sizes } of [
  ...JSON.parse(read('app.webmanifest')).icons,
  { src: './apple-touch-icon.png', sizes: '180x180' },
]) {
  const image = await sharp('dist/' + src.split('?')[0]).metadata()
  assert.equal(image.width + 'x' + image.height, sizes)
  assert.equal(image.hasAlpha, false)
}
const images = [...html.matchAll(/href="\.\/(assets\/launch-(\d+)x(\d+)\.jpg)"/g)]
assert.equal(new Set(images.map((m) => m[1])).size, 44)
assert.ok(sw.includes('./launch.webp') && !sw.includes('assets/launch-'))
for (const [, file, w, h] of images) {
  const m = await sharp('dist/' + file).metadata()
  assert.equal(m.width, +w)
  assert.equal(m.height, +h)
}
mkdirSync('.qa', { recursive: true })
const browser = await webkit.launch()
try {
  const page = await browser.newPage({
    isMobile: true,
    hasTouch: true,
    viewport: { width: 393, height: 852 },
    reducedMotion: 'reduce',
    serviceWorkers: 'block',
  })
  page.setDefaultTimeout(6500)
  await page.route('**/*.js', (r) => r.abort())
  await page.goto(url)
  const splash = page.locator('.splash img')
  await splash.evaluate((i) => i.decode())
  const box = await splash.boundingBox()
  assert.equal(box.width, 360)
  assert.equal(box.y + box.height / 2, 426)
  await page.screenshot({ path: '.qa/launch.png' })
  await page.unroute('**/*.js')
  await page.reload()
  await page.getByRole('button', { name: 'New game', exact: true }).waitFor()
  await page.evaluate(async () => {
    await document.fonts.ready
    await Promise.all([...document.images].map((i) => i.decode()))
  })
  for (const [width, height, top, bottom, side] of [
    [320, 568, 20, 0, 0],
    [375, 667, 20, 0, 0],
    [390, 664, 0, 0, 0],
    [393, 852, 59, 34, 0],
    [430, 932, 59, 34, 0],
    [568, 320, 0, 0, 0],
    [844, 390, 0, 21, 47],
    [852, 393, 0, 21, 59],
    [820, 1180, 24, 20, 0],
  ]) {
    await page.setViewportSize({ width, height })
    const style = await page.addStyleTag({
      content: '.lobby.landing{padding:' + top + 'px ' + side + 'px ' + bottom + 'px!important}',
    })
    const overflow = await page.locator('.landing button').evaluateAll(
      (buttons, [t, b, s]) =>
        buttons.flatMap((button) => {
          const { left, right, top, bottom, height, width } = button.getBoundingClientRect()
          return left < s - 1 ||
            right > innerWidth - s + 1 ||
            top < t - 1 ||
            bottom > innerHeight - b + 1 ||
            height < 44 ||
            width < 44
            ? [[button.textContent, { left, right, top, bottom, height, width }]]
            : []
        }),
      [top, bottom, side],
    )
    await page.screenshot({ path: '.qa/safe-' + width + '.png' })
    assert.deepEqual(overflow, [], width + 'px ' + JSON.stringify(overflow))
    await style.evaluate((s) => s.remove())
  }
  console.log('Launcher icons, startup images, boot frame and WebKit safe areas passed')
} finally {
  await browser.close()
}
