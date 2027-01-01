import sharp from 'sharp'
import { readdirSync } from 'node:fs'
// Generate the five runtime atlases after "python design/chips.py layers".
if (process.argv.includes('layers')) {
  for (let i = 0; i < 5; i++) {
    await sharp({ create: { width: 1024, height: 192, channels: 4, background: '#0000' } })
      .composite(
        Array.from({ length: 4 }, (_, j) => ({
          input: '.qa/renders/layers/' + i + '-' + j + '.png',
          left: 256 * j,
          top: 0,
        })),
      )
      .webp({ quality: 93, alphaQuality: 96 })
      .toFile('public/rack-layer' + i + '.webp')
  }
  process.exit(0)
}
for (const name of readdirSync('.qa/renders').filter(
  (n) => n.endsWith('.png') && !['opening.png', 'hero.png', 'seal.png'].includes(n),
)) {
  const img = sharp('.qa/renders/' + name)
  if (name.startsWith('rack')) img.trim({ threshold: 4 })
  console.log(
    name,
    await img.webp({ quality: 94, alphaQuality: 96 }).toFile('public/' + name.replace('.png', '.webp')),
  )
}
