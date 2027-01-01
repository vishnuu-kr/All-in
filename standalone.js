// Bundle the same production site as a single file for a browser with no server.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs'
const read = (name) => readFileSync('dist/' + name, 'utf8')
const types = {
  woff2: 'font/woff2',
  webp: 'image/webp',
  svg: 'image/svg+xml',
  png: 'image/png',
  wav: 'audio/wav',
}
const assets = {}
for (const file of readdirSync('dist')) {
  const mime = types[file.split('.').pop()]
  if (mime) assets['/' + file] = 'data:' + mime + ';base64,' + readFileSync('dist/' + file).toString('base64')
}
const html = read('index.html')
  .replace(/<link[^>]*rel="(?:manifest|apple-touch-startup-image)"[^>]*>/g, '')
  .replace(
    /<link[^>]*href="\.\/(assets\/[^"]+\.css)"[^>]*>/g,
    (_, name) => '<style>' + read(name) + '</style>',
  )
  .replace(/(src="|href="|url\(["']?)(?:\.\.?)(\/[^"'\)]+)/g, (match, prefix, path) =>
    assets[path] ? prefix + assets[path] : match,
  )
  .replace(/<script[^>]*src="\.\/(assets\/[^"]+\.js)"[^>]*><\/script>/g, (_, name) => {
    const data = Object.fromEntries(
      Object.entries(assets).filter(([k]) => /^\/(face|pot|rack|mark|hero|launch)/.test(k) || k.endsWith('.wav')),
    )
    return (
      '<script type="module">window.tableAssets=' +
      JSON.stringify(data) +
      ';\n' +
      read(name).replaceAll('</script', '<\\/script') +
      '</script>'
    )
  })
writeFileSync('All-In.html', html)
