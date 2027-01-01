import { readFileSync, writeFileSync } from 'node:fs'
import sharp from 'sharp'

// Apple startup images use the physical screen dimensions. Keep the mark
// aligned with the responsive HTML boot screen, in either orientation.
const screens = [
  [320, 568, 2],
  [375, 667, 2],
  [414, 736, 3],
  [375, 812, 3],
  [414, 896, 2],
  [414, 896, 3],
  [390, 844, 3],
  [393, 852, 3],
  [402, 874, 3],
  [420, 912, 3],
  [428, 926, 3],
  [430, 932, 3],
  [440, 956, 3],
  [744, 1133, 2],
  [768, 1024, 2],
  [810, 1080, 2],
  [820, 1180, 2],
  [834, 1112, 2],
  [834, 1194, 2],
  [834, 1210, 2],
  [1024, 1366, 2],
  [1032, 1376, 2],
]

export async function writeStartupImages() {
  const links = []
  const icons = new Map()
  for (const [w, h, scale] of screens) {
    const size = Math.round(Math.min(360, w * 0.96) * scale)
    if (!icons.has(size)) {
      icons.set(size, await sharp('dist/launch.webp').resize(size).png().toBuffer())
    }
    for (const orientation of ['portrait', 'landscape']) {
      const [width, height] = orientation === 'portrait' ? [w * scale, h * scale] : [h * scale, w * scale]
      const name = 'assets/launch-' + width + 'x' + height + '.jpg'
      const media = `(device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${scale}) and (orientation: ${orientation})`
      links.push(`<link rel="apple-touch-startup-image" media="${media}" href="./${name}" />`)
      await sharp({ create: { width, height, channels: 3, background: '#000' } })
        .composite([{ input: icons.get(size), gravity: 'centre' }])
        .jpeg({ quality: 94, chromaSubsampling: '4:4:4' })
        .toFile('dist/' + name)
    }
  }
  const html = readFileSync('dist/index.html', 'utf8')
  writeFileSync('dist/index.html', html.replace('</head>', links.join('\n') + '\n</head>'))
}
