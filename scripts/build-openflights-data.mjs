/** Regenerate the ODbL database. See public/assets/flow/NOTICE.md.
 *  Optionally pass a local folder with both pinned files for an offline rebuild. */
import { createHash } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const revision = '2e38b7b630b1ad1341e36357ede6eb8b8247d544'
const assets = {
  'airports.dat': '9387cdb38df5bd664da823f8ccb69fdd9b33a1888f5b7cca09c34a3cd9ff59f9',
  'routes.dat': 'bd373706238134f619c624c606dccc74c05c2582a977c489c81de501735f2390',
}
const output = new URL('../public/assets/flow/nonstop-2014.bin', import.meta.url)

async function source(file) {
  const url = 'https://raw.githubusercontent.com/jpatokal/openflights/' + revision + '/data/' + file
  const data = process.argv[2]
    ? await readFile(join(process.argv[2], file))
    : Buffer.from(await (await fetch(url, { signal: AbortSignal.timeout(90000) })).arrayBuffer())
  if (createHash('sha256').update(data).digest('hex') !== assets[file]) {
    throw new Error('Unexpected source or failed download of ' + file)
  }
  return data.toString('utf8').trim().split(/\r?\n/)
}

function parseCsvLine(line) {
  const values = []
  let value = ''
  let quoted = false

  for (let index = 0; index < line.length; index += 1) {
    const character = line[index]
    if (character === '"') {
      if (quoted && line[index + 1] === '"') {
        value += '"'
        index += 1
      } else {
        quoted = !quoted
      }
    } else if (character === ',' && !quoted) {
      values.push(value)
      value = ''
    } else {
      value += character
    }
  }

  values.push(value)
  return values
}

const [airports, routes] = await Promise.all(Object.keys(assets).map(source))
const directory = new Map()
for (const line of airports) {
  const [id, name, city, region, , , lat, lon] = parseCsvLine(line)
  directory.set(id, { name, city, region, lat: Number(lat), lon: Number(lon) })
}

// Airport IDs are the join key. Use the *route* code: some codes were retired
// or reassigned by the date of the airport directory (e.g. Atatürk, IST).
const points = new Map()
const ids = new Map()
function connect(id, code) {
  if (points.get(code)?.id !== undefined && points.get(code).id !== id) throw Error('Ambiguous code ' + code)
  if (ids.has(id) && ids.get(id) !== code) throw Error('Ambiguous ID ' + id)
  if (!/^[A-Z]{3}$/.test(code)) throw Error('Unexpected code ' + code)
  ids.set(id, code)
  if (!points.has(code)) points.set(code, { ...directory.get(id), id, code, to: new Map() })
  return points.get(code)
}

const stats = { input: routes.length, unmatched: 0, stop: 0, loop: 0, used: 0, directed: 0, sharedOnly: 0 }
for (const line of routes) {
  const [, , a, from, b, to, shared, stops] = parseCsvLine(line)
  if (!directory.has(from) || !directory.has(to)) { stats.unmatched++; continue }
  if (stops !== '0') { stats.stop++; continue }
  if (from === to) { stats.loop++; continue }
  const origin = connect(from, a)
  connect(to, b)
  // One directed edge regardless of how many carriers market it. The flag
  // records whether ALL contributing rows were marked as codeshares.
  origin.to.set(b, (origin.to.get(b) ?? true) && shared === 'Y')
  stats.used++
}

const codes = [...points.keys()].sort()
const index = new Map(codes.map((code, i) => [code, i]))
const regions = [...new Set([...points.values()].map(a => a.region))].sort()
if (codes.length > 32768 || regions.length > 255) throw Error('Out of range')

// OFL1. All integers little-endian, strings prefixed by a single byte length.
const bytes = Buffer.alloc(300000)
let cursor = 0
function write(text) { cursor += bytes.write(text, cursor, 'utf8') }
function string(text) {
  cursor = bytes.writeUInt8(Buffer.byteLength(text), cursor)
  write(text)
}
function short(number) { cursor = bytes.writeUInt16LE(number, cursor) }
function coord(value, span) {
  if (!Number.isFinite(value) || Math.abs(value) > span) throw Error('Invalid coordinate')
  cursor = bytes.writeInt32LE(Math.round(value * 10000), cursor)
}

write('OFL1')
short(codes.length)
cursor = bytes.writeUInt8(regions.length, cursor)
regions.forEach(string)
for (const code of codes) {
  const point = points.get(code)
  write(code)
  coord(point.lat, 90)
  coord(point.lon, 180)
  cursor = bytes.writeUInt8(regions.indexOf(point.region), cursor)
  string(point.city)
  string(point.name)
  short(point.to.size)
  for (const dest of [...point.to.keys()].sort()) {
    const shared = point.to.get(dest)
    short(index.get(dest) | (shared ? 0x8000 : 0))
    stats.directed++
    if (shared) stats.sharedOnly++
  }
}
if (codes.length !== 3214 || stats.directed !== 36906 || stats.sharedOnly !== 3052) {
  throw Error('Review source and filtering before replacing the published snapshot.')
}
const file = bytes.subarray(0, cursor)
await writeFile(output, file)
console.log({ ...stats, airports: codes.length, bytes: cursor, sha256: createHash('sha256').update(file).digest('hex') })
