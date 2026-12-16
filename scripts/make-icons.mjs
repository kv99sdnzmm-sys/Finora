import sharp from 'sharp'
const src = '/tmp/logo-src.png'
const out = 'public/icons'
for (const s of [192, 512]) await sharp(src).resize(s, s).png().toFile(`${out}/icon-${s}.png`)
// maskable: logo reduced on night-blue background (safe zone)
for (const s of [192, 512]) {
  const inner = Math.round(s * 0.78)
  const buf = await sharp(src).resize(inner, inner).png().toBuffer()
  await sharp({ create: { width: s, height: s, channels: 4, background: '#071329' } })
    .composite([{ input: buf, gravity: 'center' }]).png().toFile(`${out}/maskable-${s}.png`)
}
await sharp(src).resize(180, 180).png().toFile(`${out}/apple-touch-icon.png`)
await sharp(src).resize(64, 64).png().toFile(`public/favicon.png`)
await sharp(src).resize(256, 256).png().toFile(`public/logo.png`)
// simplified small-screen mark: crop central F + leaf
await sharp(src).resize(128, 128).png().toFile('public/logo-mark.png')
console.log('ok')
