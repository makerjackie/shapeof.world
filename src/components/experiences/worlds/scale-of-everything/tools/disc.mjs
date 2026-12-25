// The bright stars of our Galaxy where the catalogue ends: the film's model (galaxy.js), thinned with distance so that only what can be seen is kept.
// node disc.mjs OUT  -> disc.bin, 8 bytes a star: direction (2 x int16), log distance, brightness, colour
import fs from 'node:fs'
const F = process.env.SCALE_FILM + '/', { buildGalaxyMap, BAR_U, BAR_V } = await import(F + 'src/layers/galaxy_map.js'), { mulberry32, gaussian, randDir, smoothstep, clamp } = await import(F + 'src/util.js')
const data = JSON.parse(fs.readFileSync(F + 'assets/data/milkyway.json')), { armAt } = buildGalaxyMap(data), R_SUN = 8.2, rng = mulberry32(8200), rl = mulberry32(977), out = [], G = JSON.parse(process.argv[3])
const lmin = d => 60 * Math.pow(Math.max(d, .62) / .62, 2.0), turn = v => [0, 1, 2].map(k => v[0] * G[0][k] + v[1] * G[1][k] + v[2] * G[2][k])
const star = (x, y, z, c, boost, Lmax = 4e5, pre = false) => {
  const v = [x + R_SUN, y, z], flat = Math.hypot(v[0], v[1]), d = Math.hypot(...v), L0 = lmin(flat); if (!pre && rl() > Math.pow(60 / L0, 1.5)) return
  const L = Math.min(L0 * Math.pow(Math.max(rl(), 1e-6), -1 / 1.5), Lmax) * boost, dc = Math.min(.42, .0435 * Math.sqrt(L)); if (rl() > smoothstep(.55 * dc, dc, d)) return
  out.push([...turn(v), 4.83 - 2.5 * Math.log10(L), c]) }
const BAR = 3000
for (let i = 0; i < 26e6; i++) { const R = -2.6 * Math.log(Math.max(rng() * rng(), 1e-9)) * .9, a = rng() * 6.2832; if (R > 20) continue; const x = R * Math.cos(a), y = R * Math.sin(a); if (rl() > Math.pow(60 / lmin(Math.hypot(x + R_SUN, y)), 1.5)) continue
  const [ao, ay] = armAt(x, y), arm = clamp(.55 * ao + .45 * ay); if (rng() > .744 * (.2 + .7 * arm)) continue; const h = rng() < .12 ? .9 : .28, z = h * Math.atanh(Math.min(.999, rng() * 2 - 1 + 1e-9) * .999) * .5, young = rng() < clamp(ay) * .7; star(x, y, young ? z * .3 : z, young ? 1 : 0, young ? 2 : 1, young || R > 4.5 ? 4e5 : BAR, true) }
for (let i = 0; i < 6e5; i++) { const r = 2 * Math.pow(1 - rng(), -1 / 2.2); if (r > 60) continue; const d = randDir(rng); star(d[0] * r, d[1] * r, d[2] * r * .8, 2, .5, BAR) }
const gc = data.gc.map(([, X, Y, Z, MV]) => [...turn([X, Y, Z]), MV, 3]); console.log('stars', out.length, 'clusters', gc.length, 'by distance', [.5, 1, 2, 4, 8, 16].map(d => out.filter(s => Math.hypot(s[0], s[1], s[2]) < d).length).join(' '))
const all = [...out, ...gc], b = Buffer.alloc(all.length * 8), sg = v => (v >= 0 ? 1 : -1)
all.forEach(([x, y, z, m, c], i) => { const l = Math.abs(x) + Math.abs(y) + Math.abs(z), d = Math.hypot(x, y, z) * 1000; let u = x / l, v = y / l; if (z < 0) [u, v] = [(1 - Math.abs(v)) * sg(u), (1 - Math.abs(u)) * sg(v)]; b.writeInt16LE(Math.round(u * 32767), i * 8); b.writeInt16LE(Math.round(v * 32767), i * 8 + 2); b.writeUInt16LE(Math.round(clamp((Math.log(d) - Math.log(.5)) / Math.log(4e5), 0, 1) * 65535), i * 8 + 4); b[i * 8 + 6] = Math.round(clamp((m + 12) / 27) * 255); b[i * 8 + 7] = [150, 20, 130, 118][c] })
fs.writeFileSync(process.argv[2], b); console.log('KB', b.length / 1024 | 0)
