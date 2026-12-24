// Makes the land of the volcano: a cone worn by water, old lava lobes, a lake, and the paths fresh lava would take.
// node land.mjs <out folder>    writes land.bin (heights, polar grid, gzip) and raw maps for ImageMagick:
// magick -size 1024x512 -depth 8 rgb:a.rgb -define webp:method=6 -quality 72 a.webp; the same for b with quality 76.
import { writeFileSync, mkdirSync } from 'node:fs'; import { gzipSync } from 'node:zlib'
const out = process.argv[2]; mkdirSync(out, { recursive: true })
const N = 1000, SIZE = 27, dx = SIZE / N, HALF = SIZE / 2
let seed = 20261225; const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
const hash = (x, y, s) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1274126177); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296 }
const noise = (x, y, s) => { const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b); return (hash(i, j, s) * (1 - u) + hash(i + 1, j, s) * u) * (1 - v) + (hash(i, j + 1, s) * (1 - u) + hash(i + 1, j + 1, s) * u) * v }
const fbm = (x, y, s, o = 5) => { let f = 0, a = 0.5, k = 1; for (let q = 0; q < o; q++) { f += (noise(x * k, y * k, s + q) - 0.5) * a; a *= 0.5; k *= 2.03 } return f }
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), ss = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }
const h = new Float32Array(N * N), water = new Uint8Array(N * N), X = i => (i + 0.5) * dx - HALF
const LAKE = { x: 10.1, z: -2.2, r: 3.7 }, CITY = { x: 6.5, z: 1.55, a: 1.75, b: 1.05 }
const lakeEdge = (x, z) => Math.hypot((x - LAKE.x) * 0.92, (z - LAKE.z) * 1.0) - LAKE.r - fbm(x * 0.55, z * 0.55, 91) * 2.4
const cityIn = (x, z) => 1 - ss(0.75, 1.35, Math.hypot((x - CITY.x) / CITY.a, (z - CITY.z) / CITY.b))
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
  const x = X(i), z = X(j), wob = 1 + fbm(x * 0.12 + 9, z * 0.12, 5) * 0.35, r = Math.hypot(x, z) * wob, r2 = Math.hypot(x + 2.7, z + 2.9)
  let y = 2.95 * Math.exp(-r / 3.35) + 0.95 * Math.exp(-r2 * r2 / 5.2) * (1 - Math.exp(-r2 * 2.2) * 0.25)
  y = Math.max(y, 0) + 0.10 + fbm(x * 0.16, z * 0.16, 11, 6) * 0.42 * ss(6, 12, Math.hypot(x, z)) + Math.max(0, fbm(x * 0.21 + 4, z * 0.21, 17, 6)) * 1.5 * ss(8.5, 13, Math.hypot(x, z)) * (1 - ss(-2, 5, z))
  y += fbm(x * 0.8, z * 0.8, 23, 6) * 0.13 * ss(0.4, 2.4, r)
  const l = lakeEdge(x, z), q = j * N + i; y = Math.max(0.012, y); const near = Math.min(l / 5.2, Math.hypot((x - CITY.x) / 5.4, (z - CITY.z) / 4.2) * 1.0 - 0.18); if (near < 1) y = 0.012 + (y - 0.012) * (0.04 + 0.96 * ss(0, 1, near) ** 1.15); h[q] = y; water[q] = l < 0 ? 1 : 0; if (water[q]) h[q] = 0
}
const rec = new Int32Array(N * N), len = new Float32Array(N * N), area = new Float32Array(N * N), stack = new Int32Array(N * N), first = new Int32Array(N * N + 1), kids = new Int32Array(N * N)
const D = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]
/** Lets water out of every hollow. */
function fill() {
  const heap = [], up = (v) => { heap.push(v); let k = heap.length - 1; while (k) { const p = (k - 1) >> 1; if (key[heap[p]] <= key[heap[k]]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p } }
  const pop = () => { const t = heap[0], e = heap.pop(); if (heap.length) { heap[0] = e; let k = 0; for (;;) { let a = 2 * k + 1; if (a >= heap.length) break; if (a + 1 < heap.length && key[heap[a + 1]] < key[heap[a]]) a++; if (key[heap[k]] <= key[heap[a]]) break; [heap[k], heap[a]] = [heap[a], heap[k]]; k = a } } return t }
  const key = h, seen = new Uint8Array(N * N); for (let k = 0; k < N; k++) for (const q of [k, (N - 1) * N + k, k * N, k * N + N - 1]) if (!seen[q]) { seen[q] = 1; up(q) }
  for (let q = 0; q < N * N; q++) if (water[q] && !seen[q]) { seen[q] = 1; up(q) }
  while (heap.length) { const q = pop(), i = q % N, j = (q / N) | 0; for (const [a, b] of D) { const x = i + a, y = j + b; if (x < 0 || y < 0 || x >= N || y >= N) continue; const p = y * N + x; if (seen[p]) continue; seen[p] = 1; if (h[p] < h[q] + 1e-5) h[p] = h[q] + 1e-5; up(p) } }
}
const hard = new Float32Array(N * N); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = X(i), z = X(j), r = Math.hypot(x, z), a = Math.atan2(x, z); hard[j * N + i] = clamp(0.75 + fbm(Math.cos(a) * 1.7 + 3, Math.sin(a) * 1.7, 41, 3) * 1.9, 0.2, 1.5) * (0.45 + 0.55 * ss(0.25, 1.6, r)) }
function wear(K, steps, spread) {
  for (let t = 0; t < steps; t++) {
    if (t % 6 === 0) fill()
    first.fill(0); area.fill(dx * dx)
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const q = j * N + i; let best = 0, to = q, L = dx; if (i && j && i < N - 1 && j < N - 1 && !water[q]) for (let k = 0; k < 8; k++) { const p = q + D[k][1] * N + D[k][0], l = k < 4 ? dx : dx * Math.SQRT2, s = ((h[q] - h[p]) / l) * (0.72 + 0.56 * rnd()); if (s > best) { best = s; to = p; L = l } } rec[q] = to; len[q] = L; if (to !== q) first[to + 1]++ }
    for (let q = 0; q < N * N; q++) first[q + 1] += first[q]
    const at = first.slice(); for (let q = 0; q < N * N; q++) if (rec[q] !== q) kids[at[rec[q]]++] = q
    let n = 0; const todo = []; for (let q = 0; q < N * N; q++) if (rec[q] === q) { todo.push(q); while (todo.length) { const p = todo.pop(); stack[n++] = p; for (let k = first[p]; k < first[p + 1]; k++) todo.push(kids[k]) } }
    for (let k = n - 1; k >= 0; k--) { const q = stack[k]; if (rec[q] !== q) area[rec[q]] += area[q] }
    for (let k = 0; k < n; k++) { const q = stack[k], p = rec[q]; if (p === q) continue; const f = (K * hard[q] * area[q] ** 0.46) / len[q]; h[q] = (h[q] + f * h[p]) / (1 + f) }
    // Loose slopes creep and slide.
    const old = h.slice(); for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { const q = j * N + i; if (water[q]) continue; let m = 0; for (let k = 0; k < 4; k++) m += old[q + D[k][1] * N + D[k][0]]; const g = m / 4 - old[q], steep = Math.max(Math.abs(old[q + 1] - old[q - 1]), Math.abs(old[q + N] - old[q - N])) / (2 * dx); h[q] = old[q] + g * (spread + 0.5 * ss(0.62, 0.95, steep)) }
  }
}
wear(0.019, 46, 0.26); wear(0.010, 10, 0.12); console.log('worn')
// The summit: a crater with a broken rim.
const RIM = 0.34; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = X(i), z = X(j), r = Math.hypot(x, z), a = Math.atan2(x, z), q = j * N + i; if (r > 2.6) continue; const rim = RIM * (1 + 0.16 * Math.sin(a * 3 + 1) + 0.1 * Math.sin(a * 7)), top = 2.62 + 0.05 * Math.sin(a * 2 + 2.2) + 0.035 * Math.sin(a * 5) + fbm(Math.cos(a) * 3, Math.sin(a) * 3, 60) * 0.16, bowl = 2.36 + 0.26 * clamp(r / rim) ** 2.6 + (top - 2.62) * clamp(r / rim) ** 3; const outer = Math.min(h[q], top - (r - rim) * 0.66 + 0.012 * noise(a * 40, r * 9, 3)); if (r >= 1.1) h[q] = Math.min(h[q], top - (r - rim) * (0.66 - 0.1 * ss(1.1, 2.6, r)) + 0.02); h[q] = r < rim ? bowl : outer * (1 - ss(1.1, 1.6, r)) + h[q] * ss(1.1, 1.6, r) }
const bil = (f, x, z) => { const u = clamp((x + HALF) / dx - 0.5, 0, N - 1.001), v = clamp((z + HALF) / dx - 0.5, 0, N - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, q = j * N + i; return (f[q] * (1 - a) + f[q + 1] * a) * (1 - b) + (f[q + N] * (1 - a) + f[q + N + 1] * a) * b }
const down = (x, z, e = 0.05) => { const gx = (bil(h, x + e, z) - bil(h, x - e, z)) / (2 * e), gz = (bil(h, x, z + e) - bil(h, x, z - e)) / (2 * e); return [-gx, -gz] }
// Old flows: thick tongues with steep fronts.
const old = new Float32Array(N * N)
for (let k = 0; k < 20; k++) {
  let a = (k / 20) * 6.283 + rnd() * 0.3, r = 0.9 + rnd() * 2.2, x = Math.sin(a) * r, z = Math.cos(a) * r, dir = [Math.sin(a), Math.cos(a)]; const age = 0.35 + 0.65 * rnd(), wide = 0.13 + rnd() * 0.24, thick = 0.010 + rnd() * 0.022, L = 1.8 + rnd() * 4.6, bed = h.slice(), steps = L / 0.02
  const cover = new Map(); for (let s = 0; s < steps; s++) { const g = down(x, z, 0.12), m = Math.hypot(...g) || 1; dir = [dir[0] * 0.86 + (g[0] / m) * 0.2 + (rnd() - 0.5) * 0.12, dir[1] * 0.86 + (g[1] / m) * 0.2 + (rnd() - 0.5) * 0.12]; const n = Math.hypot(...dir); dir = [dir[0] / n, dir[1] / n]; x += dir[0] * 0.02; z += dir[1] * 0.02; if (lakeEdge(x, z) < 0.25 || cityIn(x, z) > 0) break
    const t = s / steps, w = wide * (0.55 + 0.9 * t) * (1 - ss(0.93, 1, t) * 0.5) * (0.8 + 0.5 * noise(s * 0.05, k, 77)), c = Math.ceil((w * 1.05) / dx), i0 = Math.floor((x + HALF) / dx), j0 = Math.floor((z + HALF) / dx)
    for (let j = j0 - c; j <= j0 + c; j++) for (let i = i0 - c; i <= i0 + c; i++) { if (i < 1 || j < 1 || i >= N - 1 || j >= N - 1) continue; const d = Math.hypot(X(i) - x, X(j) - z) / w * (0.66 + 0.68 * noise(X(i) * 7.5, X(j) * 7.5, 300 + k)); if (d >= 1) continue; const q = j * N + i, v = 1 - d ** 5; if (v > (cover.get(q) ?? 0)) cover.set(q, v) } }
  for (const [q, v] of cover) { const x2 = X(q % N), z2 = X((q / N) | 0), rough = 0.75 + 0.7 * noise(x2 * 11, z2 * 11, 120 + k); h[q] = bed[q] + thick * v * rough; old[q] = Math.max(old[q] * (1 - v), v * age) }
}
// Flat ground for the city.
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const q = j * N + i, c = cityIn(X(i), X(j)); if (c > 0 && !water[q]) { h[q] = h[q] * (1 - c * 0.86) + 0.02 * c } if (water[q]) h[q] = 0; else h[q] = Math.max(h[q], 0.004) }
// Where fresh lava runs: many small parcels let go at the rim.
const lava = new Float32Array(N * N), far = new Float32Array(N * N)
for (const [a0, share, reach] of [[-1.03, 1, 7.6], [1.0, 0.62, 4.6], [2.75, 0.9, 6.8], [-2.3, 0.6, 5.2]]) for (let k = 0; k < 5200 * share; k++) {
  const a = a0 + (rnd() - 0.5) * 0.16; let x = Math.sin(a) * RIM * 1.02, z = Math.cos(a) * RIM * 1.02, dir = [Math.sin(a), Math.cos(a)], gone = 0; const L = reach * (0.35 + 0.65 * Math.sqrt(rnd()))
  while (gone < L) { const g = down(x, z, 0.045), m = Math.hypot(...g) || 1; dir = [dir[0] * 0.72 + (g[0] / m) * 0.32 + (rnd() - 0.5) * 0.26, dir[1] * 0.72 + (g[1] / m) * 0.32 + (rnd() - 0.5) * 0.26]; const n = Math.hypot(...dir) || 1; dir = [dir[0] / n, dir[1] / n]; x += dir[0] * 0.022; z += dir[1] * 0.022; gone += 0.022; if (Math.abs(x) > HALF - 0.2 || Math.abs(z) > HALF - 0.2 || lakeEdge(x, z) < 0) break; const q = Math.floor((z + HALF) / dx) * N + Math.floor((x + HALF) / dx); lava[q] += 1; far[q] += gone }
}
for (let q = 0; q < N * N; q++) if (lava[q]) far[q] /= lava[q]
// Openness to the sky.
const ao = new Float32Array(N * N); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const q = j * N + i; let s = 0; for (let k = 0; k < 12; k++) { const a = (k / 12) * 6.283 + (q % 7) * 0.07, cx = Math.cos(a), cz = Math.sin(a); let hi = 0; for (const d of [1.5, 3, 6, 11, 20, 36]) { const x = Math.round(i + cx * d), y = Math.round(j + cz * d); if (x < 0 || y < 0 || x >= N || y >= N) break; hi = Math.max(hi, (h[y * N + x] - h[q]) / (d * dx)) } s += 1 - hi / Math.sqrt(1 + hi * hi) } ao[q] = s / 12 }
console.log('peak', Math.max(...Array.from({ length: 50 }, (_, k) => bil(h, Math.sin(k) * RIM * 1.05, Math.cos(k) * RIM * 1.05))).toFixed(3))
const blur = (f, times) => { let a = f; for (let t = 0; t < times; t++) { const b = a.slice(); for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { const q = j * N + i; b[q] = a[q] * 0.25 + (a[q - 1] + a[q + 1] + a[q - N] + a[q + N]) * 0.125 + (a[q - N - 1] + a[q - N + 1] + a[q + N - 1] + a[q + N + 1]) * 0.0625 } a = b } return a }
const hot = blur(lava, 1), way = blur(far.map((v, q) => v * (lava[q] ? 1 : 0)), 6), wayIn = blur(lava.map(v => (v ? 1 : 0)), 6), gully = new Float32Array(N * N); for (let q = 0; q < N * N; q++) gully[q] = clamp(Math.log2(area[q] / (dx * dx)) / 13)
const soft = blur(gully, 1), W = 1024, H = 512, RMAX = 13.2, POW = 1.5
const cubic = (f, x, z) => { const u = (x + HALF) / dx - 0.5, v = (z + HALF) / dx - 0.5, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, w = t => [((-t + 2) * t - 1) * t / 2, ((3 * t - 5) * t * t + 2) / 2, (((-3 * t + 4) * t + 1) * t) / 2, ((t - 1) * t * t) / 2], wx = w(a), wy = w(b); let s = 0; for (let n = 0; n < 4; n++) for (let m = 0; m < 4; m++) s += wx[m] * wy[n] * f[clamp(j + n - 1, 0, N - 1) * N + clamp(i + m - 1, 0, N - 1)]; return s }
const ints = new Int32Array(W * H), mapA = Buffer.alloc(W * H * 3), mapB = Buffer.alloc(W * H * 3)
for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const a = ((i + 0.5) / W) * Math.PI * 2, r = RMAX * ((j + 0.5) / H) ** POW, x = Math.sin(a) * r, z = Math.cos(a) * r, q = j * W + i; ints[q] = Math.round(clamp(cubic(h, x, z), 0, 3.2) * 1000)
  mapA[q * 3] = bil(soft, x, z) * 255; mapA[q * 3 + 1] = bil(old, x, z) * 255; mapA[q * 3 + 2] = bil(ao, x, z) ** 1.6 * 255
  const d = 1 - Math.exp(-bil(hot, x, z) * 0.02), w = bil(wayIn, x, z); mapB[q * 3] = clamp(w > 0.01 ? bil(way, x, z) / w / 8 : 0) * 255; mapB[q * 3 + 1] = d * 255; mapB[q * 3 + 2] = cityIn(x, z) * 255 }
// Heights in metres, each told by how far it is from a guess made of its neighbours.
const bytes = []; for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const q = j * W + i, l = i ? ints[q - 1] : j ? ints[q - W] : 0, u = j ? ints[q - W] : l, c = i && j ? ints[q - W - 1] : u, guess = l + u - c, e = ints[q] - guess, z = e >= 0 ? e * 2 : -e * 2 - 1; if (z < 255) bytes.push(z); else bytes.push(255, z & 255, z >> 8) }
writeFileSync(`${out}/land.bin`, gzipSync(Buffer.from(bytes), { level: 9 })); writeFileSync(`${out}/a.rgb`, mapA); writeFileSync(`${out}/b.rgb`, mapB)
const shade = Buffer.alloc(N * N * 3); for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { const q = j * N + i, gx = (h[q + 1] - h[q - 1]) / (2 * dx), gz = (h[q + N] - h[q - N]) / (2 * dx), n = Math.hypot(gx, 1, gz), l = clamp((gx * 0.6 + 0.55 - gz * 0.5) / n), c = water[q] ? [40, 80, 130] : [l * 230, l * 225, l * 215], k = 1 - Math.exp(-hot[q] * 0.02), o = old[q] * 0.5; shade[q * 3] = c[0] * (1 - o) * (1 - k) + 255 * k; shade[q * 3 + 1] = c[1] * (1 - o) * (1 - k) + 90 * k; shade[q * 3 + 2] = c[2] * (1 - o) * (1 - k) } writeFileSync(`${out}/look.rgb`, shade)
console.log('bytes', bytes.length)
