// node scripts/night-sky/star-info.mjs out/raw
// The physical record index is identical to hip.bin. Only free view needs
// these quantities. Never bake sentences, descriptions or name histories.
import { gunzipSync } from 'node:zlib'
import { readFileSync, writeFileSync } from 'node:fs'
import { RECORD, starRows } from '../../src/components/experiences/worlds/night-sky/starRows.ts'

const root = process.argv[2]
const output = path => new URL('../../src/components/experiences/worlds/night-sky/art/' + path, import.meta.url)
function rows(file, fields) {
  const text = gunzipSync(readFileSync(root + '/heasarc_' + file + '.tdat.gz')).toString('latin1')
  const names = text.match(/line\[1\] = (.+)/)[1].split(' ')
  const ids = fields.map(key => names.indexOf(key))
  if (ids.includes(-1)) throw Error('Check TDAT schema')
  return text
    .split('<DATA>\n')[1]
    .split('\n')
    .map(line => {
      const v = line.split('|')
      return ids.map(i => v[i])
    })
    .filter(row => row[0])
}
const hip = new Map(
  rows('hipparcos', ['hip_number', 'hd_id', 'parallax', 'parallax_error']).map(([id, ...values]) => [+id, values]),
)
const newer = new Map(
  rows('hipnewcat', ['hip_number', 'parallax', 'parallax_error']).map(([id, ...values]) => [+id, values]),
)
const yale = new Map(rows('bsc5p', ['hd', 'alt_name']).filter(v => v[1]))
const iau = new Map()
for (const line of readFileSync(root + '/iau.html', 'utf8')
  .split('data-row-index=')
  .slice(1)) {
  const cols = [...line.matchAll(/<td [^>]*>(.*?)<\/td>/g)].map(m => m[1])
  if (+cols[3] && !iau.has(+cols[3])) iau.set(+cols[3], cols[0].replace(/&apos;|&#039;/g, "'"))
}
if (iau.get(32349) !== 'Sirius' || iau.get(27989) !== 'Betelgeuse') throw Error('Check WGSN name table')
const greek = 'Alp Bet Gam Del Eps Zet Eta The Iot Kap Lam Mu Nu Xi Omi Pi Rho Sig Tau Ups Phi Chi Psi Ome'.split(' ')
const bayer = raw => {
  const constellation = raw.slice(-3)
  const label = raw
    .slice(0, -3)
    .trim()
    .replace(/^\d+(?=[A-Za-z])/, '')
    .replace(/ /g, '')
  const glyph = greek.find(s => label.startsWith(s))
  return (glyph ? label.replace(glyph, 'αβγδεζηθικλμνξοπρστυφχψω'[greek.indexOf(glyph)]) : label) + ' ' + constellation
}
const raw = Buffer.from(await starRows(readFileSync(output('hip.bin'))))
const count = raw.length / RECORD,
  data = Buffer.alloc(count * 8),
  names = {}
let precise = 0,
  weak = 0,
  unknown = 0,
  proper = 0,
  fallback = 0
for (let i = 0; i < count; i++) {
  const id = raw.readUIntLE(i * RECORD, 3),
    [hd, a, b] = hip.get(id)
  const [p, e] = newer.get(id) ?? [a, b]
  if (!newer.has(id)) fallback++
  data.writeUIntLE(Math.max(0, Math.round(p * 100)), 8 * i, 3)
  data.writeUInt16LE(Math.round(e * 100), 8 * i + 3)
  data.writeUIntLE(+hd, 8 * i + 5, 3)
  if (iau.has(id)) {
    names[id] = iau.get(id)
    proper++
  } else if (yale.has(hd)) names[id] = bayer(yale.get(hd))
  if (+p <= 0 || +e <= 0 || e / p >= 0.5) unknown++
  else if (e / p > 0.2) weak++
  else precise++
}
console.log({ count, proper, named: Object.keys(names).length, fallback, precise, weak, unknown })
writeFileSync(output('distances.bin'), data)
writeFileSync(output('star-names.json'), JSON.stringify(names) + '\n')
