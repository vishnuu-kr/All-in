import sharp from 'sharp'
import { readdirSync } from 'node:fs'
for (const name of readdirSync('.qa/renders').filter((n) => n.endsWith('.png'))) {
  const img = sharp('.qa/renders/' + name)
  if (name.startsWith('rack')) img.trim({ threshold: 4 })
  console.log(
    name,
    await img.webp({ quality: 94, alphaQuality: 96 }).toFile('public/' + name.replace('.png', '.webp')),
  )
}
