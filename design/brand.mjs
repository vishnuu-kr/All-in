// Package the Blender renders for the home screen, launch screens and app launchers.
// Run this once after design/brand.py. Normal builds use the checked-in web assets.
import sharp from 'sharp'

const seal = '.qa/renders/seal.png'
const svg = (size, content) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 512 512">${content}</svg>`,
  )
const chip = (size) => sharp(seal).resize(size).png().toBuffer()

const backdrop = svg(
  1024,
  `
  <defs>
    <linearGradient id="slate" x2=".45" y2="1">
      <stop stop-color="#28272c"/><stop offset=".58" stop-color="#0a0b0e"/><stop offset="1" stop-color="#030305"/>
    </linearGradient>
    <radialGradient id="light" cx=".42" cy=".38" r=".62">
      <stop stop-color="#ffc878"/><stop offset=".62" stop-color="#b76e20" stop-opacity=".52"/>
      <stop offset=".82" stop-color="#5c3b14" stop-opacity=".25"/><stop offset="1" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="512" height="512" fill="url(#slate)"/>
  <rect width="512" height="512" fill="url(#light)"/>`,
)

for (const [name, size, ratio] of [
  ['icon-192', 192, 0.9],
  ['icon-512', 512, 0.9],
  ['apple-touch-icon', 180, 0.9],
  ['maskable-512', 512, 0.8],
]) {
  const image = await sharp(backdrop)
    .composite([{ input: await chip(Math.round(1024 * ratio)), gravity: 'centre' }])
    .png()
    .toBuffer()
  await sharp(image)
    .removeAlpha()
    .resize(size)
    .png()
    .toFile('public/' + name + '.png')
}
await sharp(seal).resize(128).png().toFile('public/mark.png')
await sharp('.qa/renders/opening.png').webp({ quality: 92, smartSubsample: true }).toFile('public/hero.webp')

// A single square plate is shared by the boot HTML and native startup images.
// Vector lettering keeps the first frame independent of font loading.
const plate = svg(
  1024,
  `
  <defs>
    <radialGradient id="aura">
      <stop stop-color="#ffc276" stop-opacity=".8"/>
      <stop offset=".42" stop-color="#c57b34" stop-opacity=".24"/>
      <stop offset=".7" stop-color="#774420" stop-opacity=".13"/>
      <stop offset="1" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="type" x2=".3" y2="1"><stop stop-color="#fff"/><stop offset="1" stop-color="#ffe6b6"/></linearGradient>
    <linearGradient id="line"><stop stop-color="#ffce7d" stop-opacity="0"/><stop offset=".5" stop-color="#ffe2a6"/><stop offset="1" stop-color="#ffce7d" stop-opacity="0"/></linearGradient>
  </defs>
  <rect width="512" height="512" fill="black"/>
  <circle cx="256" cy="208" r="207" fill="url(#aura)"/>
  <ellipse cx="256" cy="293" rx="154" ry="30" fill="url(#aura)" opacity=".45"/>
  <path stroke="url(#line)" d="M76 293H436"/>
  <g transform="translate(161.5 324)" fill="url(#type)" fill-rule="evenodd">
    <path d="M0 56 20 0H39L59 56H44L40 44H19L15 56ZM22 33H37L29.5 10Z"/>
    <path d="M63 0H76V56H63ZM83 0H96V56H83ZM123 0H137V56H123Z"/>
    <path d="M145 56V14H158V20Q162 13 172 13C183 13 189 19 189 31V56H175V33Q175 25 168 25Q159 25 159 35V56Z"/>
  </g>`,
)
const art = await sharp(plate)
  .composite([{ input: await chip(390), left: 317, top: 202 }])
  .png()
  .toBuffer()
await sharp(art).removeAlpha().webp({ quality: 94, smartSubsample: true }).toFile('public/launch.webp')
