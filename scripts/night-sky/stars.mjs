// node scripts/night-sky/stars.mjs out/data/hipparcos.tdat.gz out/data/bsc5.tdat.gz
// NASA HEASARC, ESA SP-1200 (1997) + BSC5P, see night-sky/SOURCES.md.
import { readFileSync, writeFileSync } from 'node:fs'
import { gunzipSync, gzipSync } from 'node:zlib'
import { RECORD, starRows } from '../../src/components/experiences/worlds/night-sky/starRows.ts'

function rows(path, fields, limit) {
  const text = gunzipSync(readFileSync(path)).toString('latin1')
  const names = text.match(/line\[1\] = (.+)/)[1].split(' ')
  const ids = fields.map(key => names.indexOf(key))
  if (ids.includes(-1)) throw Error('Unexpected TDAT schema')
  const output = []
  for (const row of text.split('<DATA>\n')[1].split('\n')) {
    const cols = row.split('|'), v = cols[names.indexOf('vmag')]
    if (v && Number(v) <= limit) output.push(Object.fromEntries(fields.map((k, i) => [k, cols[ids[i]]])))
  }
  return output
}

const stars = rows(process.argv[2], ['hip_number', 'ra', 'dec', 'pm_ra', 'pm_dec', 'vmag', 'bv_color', 'hd_id'], 7.2)
const yale = rows(process.argv[3], ['hd', 'pmra', 'pmdec', 'bv_color'], 7)
const hd = new Map(yale.map(s => [s.hd, s]))
stars.sort((a, b) => a.vmag - b.vmag || a.hip_number - b.hip_number)
if (stars.length !== 19054 || stars.filter(s => +s.vmag <= 6.5).length !== 8874) throw Error('Check Hipparcos release')

// HIP + ICRS at J1991.25 + two tangent-plane speeds + Johnson V and B−V.
// Keep position precise near the pole. Both coordinates fit in 24 bits.
const data = Buffer.alloc(stars.length * RECORD), max = 0xffffff
let neutral = 0, fixed = 0
stars.forEach((s, index) => {
  const i = index * RECORD, bsc = s.hd_id && hd.get(s.hd_id)
  if (!s.ra || !s.dec) throw Error(s.hip_number)
  if (!s.pm_ra && bsc?.pmra && bsc.pmdec) {
    s.pm_ra = 1000 * bsc.pmra
    s.pm_dec = 1000 * bsc.pmdec
  }
  if (!s.bv_color && bsc?.bv_color) s.bv_color = bsc.bv_color
  if (!s.bv_color) neutral++
  if (s.pm_ra === '') fixed++
  const v = Math.round(100 * s.vmag) + 150
  const colour = Math.max(0, Math.min(63, Math.round((s.bv_color || .5) * 20) + 8))
  data.writeUIntLE(+s.hip_number, i, 3)
  data.writeUIntLE(Math.round(s.ra * max / 360), i + 3, 3)
  data.writeUIntLE(Math.round((+s.dec + 90) * max / 180), i + 6, 3)
  data.writeInt16LE(Math.round(s.pm_ra * 4), i + 9)
  data.writeInt16LE(Math.round(s.pm_dec * 4), i + 11)
  data.writeUInt16LE(v | (colour << 10), i + 13)
})
// Group like bytes together. Within each hundredth of a magnitude, HIP
// and right ascension generally increase together, so store differences
// in these six columns. No additional quantization.
const columns = Buffer.alloc(data.length)
let at = 0
for (let i = 0; i < RECORD; ++i) {
  let previous = 0
  for (let j = i; j < data.length; j += RECORD) {
    columns[at++] = data[j] - previous
    if (i < 6) previous = data[j]
  }
}
const packed = gzipSync(columns, { level: 9 })
if (!Buffer.from(await starRows(packed)).equals(data)) throw Error('Star catalogue did not round trip')
console.log({ stars: stars.length, fixed, neutral, bytes: packed.length })
writeFileSync(new URL('../../src/components/experiences/worlds/night-sky/art/hip.bin', import.meta.url), packed)
