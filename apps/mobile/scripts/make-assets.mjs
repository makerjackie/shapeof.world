/**
 * Icons, opening screen and fonts, from the website's own logo and the fonts it uses: assets/brand/, assets/fonts/.
 * The logo is never redrawn here, only placed.
 */
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import subsetFont from 'subset-font'
import { app, readJson, site } from './lib/pack.mjs'

const kit = path.join(site, 'public/assets/brand/kit'), modules = path.join(app, 'node_modules')
const brand = path.join(app, 'assets/brand'), fonts = path.join(app, 'assets/fonts')

/** The logo's picture is light on black. This keeps the light and lets the black go, so it can stand on any dark ground. */
async function light(file, size, { white = false } = {}) {
  const { data, info } = await sharp(path.join(kit, file)).flatten({ background: '#000' }).resize(size, size).raw().toBuffer({ resolveWithObject: true })
  const out = Buffer.alloc(info.width * info.height * 4)
  for (let from = 0, to = 0; to < out.length; from += info.channels, to += 4) {
    const [r, g, b] = [data[from], data[from + 1], data[from + 2]], alpha = Math.max(r, g, b)
    if (!alpha) continue
    out.set(white ? [255, 255, 255, Math.min(255, alpha * 1.4)] : [r * 255 / alpha, g * 255 / alpha, b * 255 / alpha, alpha], to)
  }
  return sharp(out, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer()
}
const centred = (input, size) => sharp({ create: { width: size, height: size, channels: 4, background: '#00000000' } }).composite([{ input }]).png({ compressionLevel: 9 })

async function icons() {
  await rm(brand, { recursive: true, force: true })
  await mkdir(brand, { recursive: true })
  const to = (name) => path.join(brand, name)
  // The App Store refuses an icon with transparency.
  await sharp(path.join(kit, 'mark-1024.png')).flatten({ background: '#000' }).png({ compressionLevel: 9 }).toFile(to('icon.png'))
  // Android cuts its own shape out of the middle two thirds.
  await centred(await light('mark-1024.png', 690), 1024).toFile(to('icon-front.png'))
  await centred(await light('mark-1024.png', 690, { white: true }), 1024).toFile(to('icon-one-colour.png'))
  await centred(await light('mark-1024.png', 512), 768).toFile(to('opening.png'))
  await sharp(path.join(kit, 'mark-disc.png')).resize(276, 276).png({ compressionLevel: 9 }).toFile(to('mark.png'))
}

/** The 3755 everyday characters (GB 2312 level 1), so names of worlds added later can be written too. */
function everyday() {
  const decoder = new TextDecoder('gb18030'), bytes = []
  for (let row = 0xb0; row <= 0xd7; row++) for (let cell = 0xa1; cell <= (row === 0xd7 ? 0xf9 : 0xfe); cell++) bytes.push(row, cell)
  return decoder.decode(Uint8Array.from(bytes))
}
const latin = String.fromCharCode(...Array.from({ length: 95 }, (_, i) => 32 + i)) + '·—–…’‘“”×÷°éèüöäñ'
const punctuation = '，。、；：？！（）《》〈〉「」『』【】“”‘’…—～·　'

const names = { heart: 'heart', gear: 'gear-six', back: 'arrow-left', close: 'x', next: 'caret-right', out: 'arrow-up-right', search: 'magnifying-glass', share: 'share-network', shareApple: 'export' }

/** The PostScript name (record 6) in a font's name table. */
function insideName(font) {
  const tables = font.readUInt16BE(4)
  for (let i = 0; i < tables; i++) {
    const at = 12 + i * 16
    if (font.toString('latin1', at, at + 4) !== 'name') continue
    const table = font.readUInt32BE(at + 8), count = font.readUInt16BE(table + 2), text = table + font.readUInt16BE(table + 4)
    for (let n = 0; n < count; n++) {
      const record = table + 6 + n * 12
      if (font.readUInt16BE(record + 6) !== 6) continue
      const start = text + font.readUInt16BE(record + 10), bytes = font.subarray(start, start + font.readUInt16BE(record + 8))
      return bytes[0] === 0 ? Buffer.from(bytes).swap16().toString('utf16le') : bytes.toString('latin1')
    }
  }
  throw new Error('A font without a name')
}

async function typefaces() {
  await rm(fonts, { recursive: true, force: true })
  await mkdir(fonts, { recursive: true })
  const cut = async (source, name, text) => {
    const data = await subsetFont(await readFile(path.join(modules, source)), text, { targetFormat: 'truetype' })
    await writeFile(path.join(fonts, name), data)
    console.log(`${name} ${(data.length / 1024).toFixed(0)} KB`)
    // Android calls a font by its file, iOS by the name written inside it.
    return { android: path.basename(name, '.ttf'), ios: insideName(data) }
  }
  const words = readFileSync(path.join(app, 'src/generated/worlds.ts'), 'utf8') + readFileSync(path.join(app, 'src/words.ts'), 'utf8')
  const extra = [...new Set(words)].filter((letter) => letter >= '\u3000').join('')
  const serifZh = await cut('@fontsource/noto-serif-sc/files/noto-serif-sc-chinese-simplified-600-normal.woff2', 'SowSerifSC.ttf', everyday() + extra + punctuation + latin)
  const serifEn = await cut('@fontsource/cormorant-garamond/files/cormorant-garamond-latin-600-normal.woff2', 'SowSerif.ttf', latin)

  const code = {}, drawn = readFileSync(path.join(modules, '@phosphor-icons/web/src/bold/style.css'), 'utf8')
  for (const [key, name] of Object.entries(names)) {
    const [, digits] = drawn.split(`.ph-bold.ph-${name}:before {`)[1]?.match(/^\s*content: "\\([0-9a-f]+)"/u) ?? []
    if (!digits) throw new Error(`Phosphor has no icon called ${name}`)
    code[key] = String.fromCodePoint(Number.parseInt(digits, 16))
  }
  const line = await cut('@phosphor-icons/web/src/bold/Phosphor-Bold.ttf', 'SowIcons.ttf', Object.values(code).join(''))
  const solid = await cut('@phosphor-icons/web/src/fill/Phosphor-Fill.ttf', 'SowIconsFill.ttf', code.heart)
  await writeFile(path.join(app, 'src/generated/type.ts'), `// Written by scripts/make-assets.mjs. Do not edit.
import { Platform } from 'react-native'

const name = (names: { android: string; ios: string }) => Platform.select(names)!
export const fonts = ${JSON.stringify({ serifZh, serifEn, line, solid }, null, 2).replace(/: (\{[^}]+\})/gu, ': name($1)')}
export const icons = ${JSON.stringify(code)} as const
`)
}

await icons()
await typefaces()
