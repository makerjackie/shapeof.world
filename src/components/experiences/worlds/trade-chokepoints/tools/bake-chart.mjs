/**
 * Paints the sea chart and measures the sea lanes.
 *
 *   node src/components/experiences/worlds/trade-chokepoints/tools/bake-chart.mjs <folder with the source files> [preview folder]
 *
 * Source files (see SOURCE.md): Natural Earth 1:10m land, minor islands and lakes as GeoJSON, and
 * NOAA ETOPO 2022 surface heights as OPeNDAP .dods answers. Writes three grey pictures for the world and
 * for each strait (distance to the shore, height, light on the relief) and network.json.
 */
import { readFile, readdir, writeFile, mkdir } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import { legs, places } from './legs.mjs'

const [source, preview] = process.argv.slice(2)
// sharp comes with Astro, so pnpm keeps it one level down.
const sharp = createRequire(join(process.cwd(), 'node_modules/.pnpm/node_modules/sharp/package.json'))('sharp')
const out = resolve(import.meta.dirname, '..')
const rad = Math.PI / 180
const my = lat => Math.log(Math.tan(Math.PI / 4 + lat * rad / 2)) / rad
const latOf = y => (2 * Math.atan(Math.exp(y * rad)) - Math.PI / 2) / rad
const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v))

export const BOTTOM = my(-60), TOP = my(76.5)
const sheets = {
  world: { w: -180, e: 180, s: BOTTOM, n: TOP, px: 4096, reach: 32 },
  suez: { w: 29, e: 37, s: my(26.4), n: my(32.9), px: 1024, reach: 64 },
  bab: { w: 39, e: 49.4, s: my(9.1), n: my(16.9), px: 896, reach: 64 },
  hormuz: { w: 49.2, e: 60.8, s: my(22.2), n: my(30.3), px: 960, reach: 64 },
  malacca: { w: 95.2, e: 106.8, s: my(-1.8), n: my(7.8), px: 960, reach: 64 },
  bosporus: { w: 24.6, e: 32.3, s: my(38.3), n: my(43.5), px: 896, reach: 64 },
  danish: { w: 6.2, e: 17.3, s: my(53.1), n: my(59.5), px: 896, reach: 64 },
  panama: { w: -83.8, e: -75.7, s: my(5.7), n: my(11.9), px: 896, reach: 64 },
}
/** Channels too narrow to see at this size, drawn wider than they are: [width in degrees, line]. */
const cuts = {
  suez: [.15, [[32.56, 29.7], [32.57, 30.1], [32.4, 30.35], [32.31, 30.6], [32.33, 30.95], [32.36, 31.4]]],
  panama: [.1, [[-79.93, 9.5], [-79.88, 9.2], [-79.68, 9.08], [-79.52, 8.8]]],
  bosporus: [.055, [[29.0, 40.95], [29.0, 41.04], [29.08, 41.13], [29.15, 41.3]]],
  dardanelles: [.06, [[25.95, 39.98], [26.18, 40.03], [26.38, 40.13], [26.4, 40.22], [26.7, 40.4], [27.0, 40.5]]],
}

/* ------------------------------------------------------------ source data -- */
const json = async name => JSON.parse(await readFile(join(source, `${name}.geojson`), 'utf8')).features
const [land, islands, lakes] = await Promise.all(['ne_10m_land', 'ne_10m_minor_islands', 'ne_10m_lakes'].map(json))
const polygons = features => features.flatMap(({ geometry: g }) => !g ? [] : g.type === 'Polygon' ? [g.coordinates] : g.coordinates)

/** An OPeNDAP answer: a text header, then the first array as big-endian floats behind two length words. */
async function dods(name) {
  const file = await readFile(join(source, name))
  const mark = file.indexOf('\nData:\n') + 7
  if (file.length < mark + 8) { console.log(`  ${name} is cut short, left out`); return null }
  const count = file.readUInt32BE(mark)
  if (file.length < mark + 8 + count * 4) { console.log(`  ${name} is cut short, left out`); return null }
  const z = new Float32Array(count)
  for (let i = 0; i < count; i++) z[i] = file.readFloatBE(mark + 8 + i * 4)
  return z
}
const globe = await dods('global3.dods')
const smoothGlobe = blur(globe, 7200, 3600, 1, true)
const heightAt = (lon, lat) => bilinear(smoothGlobe, 7200, 3600, (lon + 180) * 20 - .5 / 3, (lat + 90) * 20 - .5 / 3, true)
/** The finer tiles of one strait, stitched into a single grid at 240 points a degree. */
async function closeHeights(id, sheet) {
  const names = (await readdir(source)).filter(name => name.startsWith(`${id}__`))
  const west = Math.floor(sheet.w * 240) - 240, south = Math.floor(latOf(sheet.s) * 240) - 240
  const width = Math.ceil((sheet.e - sheet.w) * 240) + 480, height = Math.ceil((latOf(sheet.n) - latOf(sheet.s)) * 240) + 480
  const grid = new Float32Array(width * height).fill(NaN)
  for (const name of names) {
    const [, tile, r0, r1, c0, c1] = name.replace('.dods', '').split('__').flatMap((part, i) => i === 2 ? part.split('_').map(Number) : [part])
    const top = (tile[0] === 'N' ? 1 : -1) * +tile.slice(1, 3), left = (tile[3] === 'E' ? 1 : -1) * +tile.slice(4)
    const z = await dods(name), columns = c1 - c0 + 1
    if (!z) continue
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
      const x = left * 240 + c - west, y = (top - 15) * 240 + r - south
      if (x >= 0 && y >= 0 && x < width && y < height) grid[y * width + x] = z[(r - r0) * columns + c - c0]
    }
  }
  const missing = grid.reduce((sum, v) => sum + (v !== v), 0)
  if (missing) console.log(`  ${id}: ${(missing / grid.length * 100).toFixed(1)}% outside the fine tiles, filled from the world grid`)
  for (let i = 0; i < grid.length; i++) if (grid[i] !== grid[i]) grid[i] = heightAt((i % width + west) / 240, (Math.floor(i / width) + south) / 240)
  const soft = blur(grid, width, height, 1)
  return (lon, lat) => bilinear(soft, width, height, lon * 240 - west - .5, lat * 240 - south - .5)
}

/* ---------------------------------------------------------------- pictures -- */
function bilinear(grid, width, height, x, y, wrap = false) {
  const x0 = Math.floor(x), y0 = clamp(Math.floor(y), 0, height - 2), fx = x - x0, fy = clamp(y - y0)
  const at = (cx, cy) => grid[cy * width + (wrap ? (cx % width + width) % width : clamp(cx, 0, width - 1))]
  return (at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx) * (1 - fy) + (at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx) * fy
}
function blur(grid, width, height, times, wrap = false) {
  let from = grid
  for (let n = 0; n < times; n++) {
    const to = new Float32Array(from.length)
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const l = wrap ? (x + width - 1) % width : Math.max(0, x - 1), r = wrap ? (x + 1) % width : Math.min(width - 1, x + 1)
      const u = Math.max(0, y - 1) * width, d = Math.min(height - 1, y + 1) * width, m = y * width
      to[m + x] = (from[u + l] + 2 * from[u + x] + from[u + r] + 2 * from[m + l] + 4 * from[m + x] + 2 * from[m + r] + from[d + l] + 2 * from[d + x] + from[d + r]) / 16
    }
    from = to
  }
  return from
}
async function shore(id, sheet, width, height) {
  const scale = width / (sheet.e - sheet.w), pad = id === 'world' ? 160 : 0
  const ring = points => {
    let line = '', px = NaN, py = NaN
    for (const [lon, lat] of points) {
      const x = Math.round((lon - sheet.w) * scale * 4) / 4 + pad, y = Math.round((sheet.n - my(clamp(lat, -84, 84))) * scale * 4) / 4
      if (x === px && y === py) continue
      line += `${line ? 'L' : 'M'}${x} ${y}`; px = x; py = y
    }
    return line + 'Z'
  }
  const inside = rings => rings[0].some(([lon, lat]) => lon > sheet.w - 1 && lon < sheet.e + 1 && my(clamp(lat, -84, 84)) > sheet.s - 1 && my(clamp(lat, -84, 84)) < sheet.n + 1) || id === 'world' || rings[0].length > 2000
  const path = features => polygons(features).filter(inside).map(rings => rings.map(ring).join('')).join('')
  const water = lakes.filter(({ properties: p }) => id === 'world' ? p.scalerank <= 1 : p.scalerank <= 8)
  const line = ([wide, points]) => `<path d="${points.map(([lon, lat], i) => `${i ? 'L' : 'M'}${((lon - sheet.w) * scale + pad).toFixed(1)} ${((sheet.n - my(lat)) * scale).toFixed(1)}`).join('')}" fill="none" stroke="#000" stroke-width="${Math.max(wide * scale, id === 'world' ? 2.6 : 0)}" stroke-linecap="round" stroke-linejoin="round"/>`
  const copies = pad ? [-360, 0, 360] : [0]
  const body = copies.map(turn => `<g transform="translate(${turn * scale} 0)"><path d="${path([...land, ...islands])}" fill="#fff" fill-rule="evenodd"/><path d="${path(water)}" fill="#000"/>${Object.values(cuts).map(line).join('')}</g>`).join('')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width + 2 * pad}" height="${height}"><rect width="100%" height="100%" fill="#000"/>${body}</svg>`
  const { data, info } = await sharp(Buffer.from(svg), { unlimited: true, limitInputPixels: false }).extractChannel(0).raw().toBuffer({ resolveWithObject: true })
  const wide = info.width, inLand = distance(data, wide, height, v => v < 128), inSea = distance(data, wide, height, v => v >= 128)
  const field = new Float32Array(width * height)
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) { const i = y * wide + x + pad; field[y * width + x] = inLand[i] - inSea[i] + (inLand[i] > 0 ? -.5 : .5) }
  return field
}
/** Exact distance to the nearest pixel that passes the test (Felzenszwalb and Huttenlocher). */
function distance(data, width, height, test) {
  const far = 1e12, f = new Float32Array(width * height)
  for (let i = 0; i < f.length; i++) f[i] = test(data[i]) ? 0 : far
  const n = Math.max(width, height), line = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1), got = new Float64Array(n)
  const pass = count => {
    let k = 0; v[0] = 0; z[0] = -Infinity; z[1] = Infinity
    for (let q = 1; q < count; q++) {
      let s
      while (true) { s = (line[q] + q * q - line[v[k]] - v[k] * v[k]) / (2 * q - 2 * v[k]); if (s > z[k] || k === 0) break; k-- }
      if (s <= z[k]) { v[k] = q; z[k + 1] = Infinity } else { k++; v[k] = q; z[k] = s; z[k + 1] = Infinity }
    }
    k = 0
    for (let q = 0; q < count; q++) { while (z[k + 1] < q) k++; got[q] = (q - v[k]) ** 2 + line[v[k]] }
  }
  for (let x = 0; x < width; x++) { for (let y = 0; y < height; y++) line[y] = f[y * width + x]; pass(height); for (let y = 0; y < height; y++) f[y * width + x] = got[y] }
  for (let y = 0; y < height; y++) { for (let x = 0; x < width; x++) line[x] = f[y * width + x]; pass(width); for (let x = 0; x < width; x++) f[y * width + x] = Math.sqrt(got[x]) }
  return f
}
const fields = {}
await mkdir(join(out, 'art'), { recursive: true })
for (const [id, sheet] of Object.entries(sheets)) {
  const world = id === 'world', width = sheet.px, scale = width / (sheet.e - sheet.w), height = Math.round((sheet.n - sheet.s) * scale)
  const twice = await shore(id, sheet, width * 2, height * 2), field = new Float32Array(width * height)
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) { const i = y * 2 * width * 2 + x * 2; field[y * width + x] = (twice[i] + twice[i + 1] + twice[i + width * 2] + twice[i + width * 2 + 1]) / 8 }
  const at = world ? heightAt : await closeHeights(id, sheet), z = new Float32Array(width * height)
  for (let y = 0; y < height; y++) { const lat = latOf(sheet.n - (y + .5) / scale); for (let x = 0; x < width; x++) z[y * width + x] = at(sheet.w + (x + .5) / scale, lat) }
  const sea = z.slice(), up = z.slice()
  for (let i = 0; i < z.length; i++) { sea[i] = field[i] < 0 ? Math.min(z[i], -4) : 0; up[i] = field[i] > 0 ? Math.max(z[i], 0) : 0 }
  const soft = blur(sea, width, height, world ? 2 : 3, world), rough = up, broad = blur(up, width, height, world ? 6 : 10, world)
  const tone = Buffer.alloc(width * height), light = Buffer.alloc(width * height), edge = Buffer.alloc(width * height)
  const [lx, ly, lz] = [-.5, .5, .707]
  for (let y = 0; y < height; y++) {
    const metres = 111200 * Math.cos(latOf(sheet.n - (y + .5) / scale) * rad) / scale
    for (let x = 0; x < width; x++) {
      const i = y * width + x, l = world ? y * width + (x + width - 1) % width : y * width + Math.max(0, x - 1), r = world ? y * width + (x + 1) % width : y * width + Math.min(width - 1, x + 1)
      const u = Math.max(0, y - 1) * width + x, d = Math.min(height - 1, y + 1) * width + x
      const lit = (grid, steep) => { const gx = (grid[r] - grid[l]) / 2 / metres * steep, gy = (grid[u] - grid[d]) / 2 / metres * steep; return (-gx * lx - gy * ly + lz) / Math.hypot(gx, gy, 1) / lz - 1 }
      const ground = field[i] > 0
      const s = ground ? lit(rough, world ? 26 : 5) * .55 + lit(broad, world ? 40 : 8) * .6 : lit(soft, world ? 14 : 5) * .8
      light[i] = Math.round(128 + 127 * clamp(Math.tanh(s * 1.15), -1, 1))
      tone[i] = Math.round(255 * Math.sqrt(clamp(ground ? up[i] / 6000 : -soft[i] / 7000)))
      edge[i] = Math.round(clamp(127.5 + field[i] / sheet.reach * 127.5, 0, 255))
    }
  }
  fields[id] = { ...sheet, width, height, scale, field }
  const save = (name, data, quality) => sharp(data, { raw: { width, height, channels: 1 } }).webp({ quality, effort: 6, smartSubsample: false }).toFile(join(out, 'art', `${id}-${name}.webp`))
  const sizes = await Promise.all([save('shore', edge, world ? 88 : 95), save('tone', tone, world ? 66 : 62), save('light', light, world ? 60 : 62)])
  console.log(id, `${width}x${height}`, sizes.map(({ size }) => `${Math.round(size / 1024)}k`).join(' '))
  if (preview) { await mkdir(preview, { recursive: true }); for (const [name, data] of [['shore', edge], ['tone', tone], ['light', light]]) await sharp(data, { raw: { width, height, channels: 1 } }).resize({ width: 1400, withoutEnlargement: true }).jpeg().toFile(join(preview, `${id}-${name}.jpg`)) }
}

/* -------------------------------------------------------------- sea lanes -- */
const km = ([a, b], [c, d]) => { const h = Math.sin((d - b) * rad / 2) ** 2 + Math.cos(b * rad) * Math.cos(d * rad) * Math.sin((c - a) * rad / 2) ** 2; return 12742.0176 * Math.asin(Math.sqrt(h)) }
/** Degrees of open water around a point, from the finest sheet that covers it. Negative on land. */
function room(lon, lat) {
  const x = ((lon + 180) % 360 + 360) % 360 - 180, y = my(lat)
  const id = Object.keys(sheets).find(name => name !== 'world' && x > sheets[name].w + .1 && x < sheets[name].e - .1 && y > sheets[name].s + .1 && y < sheets[name].n - .1) ?? 'world'
  const f = fields[id], px = clamp(Math.floor((x - f.w) * f.scale), 0, f.width - 1), py = clamp(Math.floor((f.n - y) * f.scale), 0, f.height - 1)
  return -f.field[py * f.width + px] / f.scale
}
function smooth(points) {
  const p = points.map(([lon, lat]) => [lon, my(lat)]), line = []
  for (let i = 0; i < p.length - 1; i++) {
    const [a, b, c, d] = [p[i - 1] ?? p[i], p[i], p[i + 1], p[i + 2] ?? p[i + 1]]
    // Centripetal Catmull-Rom: no loops where waypoints crowd in a strait.
    const t0 = 0, t1 = t0 + Math.sqrt(Math.hypot(b[0] - a[0], b[1] - a[1])) || 1e-3, t2 = t1 + Math.sqrt(Math.hypot(c[0] - b[0], c[1] - b[1])), t3 = t2 + (Math.sqrt(Math.hypot(d[0] - c[0], d[1] - c[1])) || 1e-3)
    for (let k = 0; k < 24; k++) {
      const t = t1 + (t2 - t1) * k / 24, mix = (u, v, s, e) => [0, 1].map(n => (u[n] * (e - t) + v[n] * (t - s)) / (e - s))
      const A1 = mix(a, b, t0, t1), A2 = mix(b, c, t1, t2), A3 = mix(c, d, t2, t3)
      line.push(mix(mix(A1, A2, t0, t2), mix(A2, A3, t1, t3), t1, t2))
    }
  }
  line.push(p.at(-1))
  return line.map(([x, y]) => [x, latOf(y)])
}
/** Nudges a line off the land, towards the middle of the channel where it is narrow. */
function afloat(line) {
  const p = line.map(q => [...q]), want = .3
  for (let n = 0; n < 60; n++) {
    let moved = 0
    for (let i = 1; i < p.length - 1; i++) {
      const [x, y] = p[i], free = room(x, y)
      if (free >= want) continue
      const e = .03, gx = room(x + e, y) - room(x - e, y), gy = room(x, y + e) - room(x, y - e), l = Math.hypot(gx, gy), step = Math.min(.03, (want - free) * .2)
      if (l > 1e-4 && room(x + gx / l * step, y + gy / l * step) > free) { p[i] = [x + gx / l * step, y + gy / l * step]; moved++ }
      p[i] = [0, 1].map(k => p[i][k] * .7 + (p[i - 1][k] + p[i + 1][k]) * .15)
    }
    if (!moved) break
  }
  return p
}
const edges = legs.map(({ a, b, via, gate, at }) => {
  const end = [...places[b]], first = [...places[a]], near = lon => { while (end[0] - lon > 180) end[0] -= 360; while (end[0] - lon < -180) end[0] += 360 }
  near(via.at(-1)[0]); while (first[0] - via[0][0] > 180) first[0] -= 360; while (first[0] - via[0][0] < -180) first[0] += 360
  const line = afloat(smooth([first, ...via, end])), run = [0]
  for (let i = 1; i < line.length; i++) run.push(run[i - 1] + km(line[i - 1], line[i]))
  const total = run.at(-1), wanted = d => { let i = 1; while (i < run.length - 1 && run[i] < d) i++; const t = (d - run[i - 1]) / (run[i] - run[i - 1] || 1); return [0, 1].map(n => line[i - 1][n] + (line[i][n] - line[i - 1][n]) * t) }
  // Closely spaced points near land, wide ones at sea.
  const points = []; let d = 0
  while (d < total) { const p = wanted(d), free = room(...p); points.push([...p, free, d]); d += clamp(free * 60, gate ? 9 : 25, 260) }
  points.push([...wanted(total), room(...wanted(total)), total])
  const dry = points.filter(p => p[2] < 0)
  if (dry.length) console.log(`  dry: ${a}-${b}`, dry.map(p => `${p[0].toFixed(2)},${p[1].toFixed(2)}`).slice(0, 14).join('  '))
  let gateAt
  if (gate) { let best = Infinity; for (let s = 0; s < total; s += 2) { const p = wanted(s), away = Math.hypot((p[0] - at[0]) * Math.cos(at[1] * rad), p[1] - at[1]); if (away < best) { best = away; gateAt = Math.round(s) } } }
  return { a, b, km: Math.round(total), ...(gate ? { gate, gateAt } : {}), line: points.flatMap(([lon, lat, free]) => [Math.round(lon * 100) / 100, Math.round(lat * 100) / 100, Math.round(clamp(free, 0, 9) * 100) / 100]) }
})
const network = { places, sheets: Object.fromEntries(Object.entries(sheets).map(([id, s]) => [id, { w: s.w, e: s.e, s: +s.s.toFixed(4), n: +s.n.toFixed(4), reach: +(s.reach / (s.px / (s.e - s.w))).toFixed(4) }])), edges }
await writeFile(join(out, 'network.json'), JSON.stringify(network))
console.log('network.json', JSON.stringify(network).length, 'bytes,', edges.length, 'legs,', edges.reduce((n, e) => n + e.line.length / 3, 0), 'points')
