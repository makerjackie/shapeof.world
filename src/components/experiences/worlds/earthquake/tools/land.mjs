/**
 * Makes the land of the model: node land.mjs <out folder>
 * Heights are shaped by noise and then by half a million raindrops; colours follow blue-and-green landscape
 * painting; sunlight and skylight are traced over the finished relief. Writes raw pictures that pack.sh compresses.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
const out = process.argv[2] ?? 'land'; mkdirSync(out, { recursive: true })
const X0 = -42, X1 = 98, Z0 = -35, Z1 = 35, STEP = 0.25, PAD = 14, W = 561 + 2 * PAD, H = 281 + 2 * PAD, SX = X0 - PAD * STEP, SZ = Z0 - PAD * STEP
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t, smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }
let seed = 20261225; const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
const hash = (x, y, s = 0) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1442695041); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296 }
const noise = (x, y, s = 0) => {
  const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10)
  const g = (a, b) => { const t = hash(i + a, j + b, s) * 6.2831853; return Math.cos(t) * (fx - a) + Math.sin(t) * (fy - b) }
  return mix(mix(g(0, 0), g(1, 0), u), mix(g(0, 1), g(1, 1), u), v) * 1.5
}
const fbm = (x, y, o, s = 0) => { let a = 0.5, f = 1, r = 0; for (let k = 0; k < o; k++) { r += a * noise(x * f, y * f, s + k); f *= 2.03; a *= 0.5 } return r }
const ridge = (x, y, o, s = 0) => { let a = 0.55, f = 1, r = 0, p = 1; for (let k = 0; k < o; k++) { const n = Math.max(0, 1 - Math.abs(noise(x * f, y * f, s + k))) ** 2.2; r += a * n * p; p = clamp(n * 1.3); f *= 2.07; a *= 0.5 } return r }

/** The river runs from the hills across the fault to the sea; also the coast. */
const RIVER = [[-42, -13], [-34, -9], [-27, -11], [-19, -5], [-11, -6.5], [-4, -2.5], [4, -3], [12, 1.2], [20, -1.8], [28, 1.6], [36, -1], [43, -4.5], [50, -8], [58, -13]]
const spline = pts => { const r = []; for (let i = 0; i < pts.length - 1; i++) { const a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[i + 1], d = pts[Math.min(pts.length - 1, i + 2)]; for (let k = 0; k < 16; k++) { const t = k / 16, q = (p0, p1, p2, p3) => 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t); r.push([q(a[0], b[0], c[0], d[0]), q(a[1], b[1], c[1], d[1])]) } } r.push(pts.at(-1)); return r }
const river = spline(RIVER)
const toRiver = (x, z) => { let best = 1e9, at = 0; for (let i = 0; i < river.length - 1; i++) { const [ax, az] = river[i], [bx, bz] = river[i + 1], dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)), d = Math.hypot(x - ax - dx * t, z - az - dz * t); if (d < best) { best = d; at = (i + t) / river.length } } return [best, at] }
/** Positive out at sea, in kilometres or so. */
const sea = (x, z) => { const w = fbm(x * 0.055, z * 0.055, 4, 40) * 13; const d = Math.min((x - 47 + w) * 0.8, -(z + 5 + w * 0.8 + (x - 60) * 0.1)); const isle = (cx, cz, r) => r - Math.hypot(x - cx, (z - cz) * 1.25) + fbm(x * 0.16, z * 0.16, 3, 60) * 6; return Math.min(d, -Math.max(isle(66, -21, 4.6), isle(83, -27, 3.4), isle(76, -13.5, 1.9), isle(91, -17, 2.2))) }

const h = new Float32Array(W * H), rock = new Float32Array(W * H), far = new Float32Array(W * H), along = new Float32Array(W * H), out2sea = new Float32Array(W * H)
const cone = (x, z, cx, cz, r, p = 1.4) => Math.max(0, 1 - Math.hypot(x - cx, z - cz) / r) ** p
for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
  const x = SX + i * STEP, z = SZ + j * STEP, wx = x + fbm(x * 0.05, z * 0.05, 4, 10) * 9, wz = z + fbm(x * 0.05 + 7, z * 0.05, 4, 20) * 9
  const [dr, al] = toRiver(x, z), s = sea(x, z); far[j * W + i] = dr; along[j * W + i] = al; out2sea[j * W + i] = s
  const west = smooth(-3.5, -13, x + fbm(x * 0.12, z * 0.12, 4, 90) * 9) * (0.72 + 0.28 * smooth(10, -20, z)), back = smooth(1.5, 13, x) * smooth(48, 24, x + fbm(z * 0.1, 9, 3, 80) * 8) * smooth(-5.5, -17, z + fbm(x * 0.12, z * 0.12, 4, 70) * 10)
  const knoll = 0.55 * cone(x, z, 86, 29.5, 10) + 0.42 * cone(x, z, 38, 31, 8) + 0.36 * cone(x, z, 71, -2, 6.5) + 0.3 * cone(x, z, 14, 31, 7)
  const isles = s < 0 && x > 58 && z < -8 ? smooth(0, -2.6, s) * 0.5 : 0
  const lift = Math.max(west, back, knoll, isles), peaks = ridge(wx * 0.05, wz * 0.05, 4, 30)
  let y = 0.32 + 0.5 * (fbm(x * 0.06, z * 0.06, 4, 50) + 0.25) + lift * (1.3 + 14 * peaks ** 1.5)
  y -= 0.55 * Math.exp(-((x / 2.1) ** 2)) * (0.6 + 0.4 * lift) + lift * 2 * Math.exp(-((x / 4) ** 2))
  y = mix(y, Math.min(y, 0.16 + dr * 0.12), smooth(lift > 0.3 ? 5 : 2.6, 0.5, dr))
  y = s > 0 ? -0.1 - Math.min(1.1, s * 0.12) : mix(0.04, y, smooth(0, -3.2, s))
  h[j * W + i] = y; rock[j * W + i] = clamp(lift)
}

// Rain (after Hans Theobald Beyer, 2015): each drop runs downhill, takes earth with it and drops it where it slows.
{
  const R = 3, brush = []; let total = 0
  for (let a = -R; a <= R; a++) for (let b = -R; b <= R; b++) { const w = Math.max(0, R - Math.hypot(a, b)); if (w > 0) { brush.push([a, b, w]); total += w } } brush.forEach(b => { b[2] /= total })
  for (let n = 0; n < 420000; n++) {
    let x = rnd() * (W - 3) + 1, y = rnd() * (H - 3) + 1, dx = 0, dy = 0, v = 1, water = 1, load = 0
    if (rock[Math.floor(y) * W + Math.floor(x)] < 0.05 && rnd() < 0.85) continue
    for (let k = 0; k < 70; k++) {
      const i = Math.floor(x), j = Math.floor(y), u = x - i, w = y - j, q = j * W + i, a = h[q], b = h[q + 1], c = h[q + W], d = h[q + W + 1]
      const gx = (b - a) * (1 - w) + (d - c) * w, gy = (c - a) * (1 - u) + (d - b) * u, here = a * (1 - u) * (1 - w) + b * u * (1 - w) + c * (1 - u) * w + d * u * w
      dx = dx * 0.06 - gx * 0.94; dy = dy * 0.06 - gy * 0.94; const l = Math.hypot(dx, dy); if (l < 1e-6) break; dx /= l; dy /= l; x += dx; y += dy
      if (x < R + 1 || y < R + 1 || x > W - R - 2 || y > H - R - 2) break
      const I = Math.floor(x), J = Math.floor(y), U = x - I, V = y - J, Q = J * W + I, next = h[Q] * (1 - U) * (1 - V) + h[Q + 1] * U * (1 - V) + h[Q + W] * (1 - U) * V + h[Q + W + 1] * U * V, dh = next - here
      if (next < 0) break
      const room = Math.max(-dh, 0.006) * v * water * 5.2
      if (load > room || dh > 0) { const put = dh > 0 ? Math.min(dh, load) : (load - room) * 0.3; load -= put; h[q] += put * (1 - u) * (1 - w); h[q + 1] += put * u * (1 - w); h[q + W] += put * (1 - u) * w; h[q + W + 1] += put * u * w }
      else { const take = Math.min((room - load) * 0.24, -dh); for (const [a1, b1, w1] of brush) { const t = (j + b1) * W + i + a1; h[t] -= take * w1 * (0.25 + 0.75 * rock[t]) } load += take }
      v = Math.sqrt(Math.max(0.01, v * v - dh * 4)); water *= 0.985
    }
  }
}

// The wind takes the needles off.
for (let pass = 0; pass < 5; pass++) { const o = Float32Array.from(h); for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) { const q = j * W + i, m = (o[q - 1] + o[q + 1] + o[q - W] + o[q + W]) / 8 + (o[q - W - 1] + o[q - W + 1] + o[q + W - 1] + o[q + W + 1]) / 8; if (rock[q] > 0.03) h[q] = mix(o[q], m, o[q] > m ? 0.6 : 0.3) } }

// The finished land at four times the detail.
const BW = 2240, BH = 1120, px = (X1 - X0) / BW
const cubic = (a, b, c, d, t) => b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)))
const at = (g, x, z) => { const u = clamp((x - SX) / STEP, 0, W - 1.001), v = clamp((z - SZ) / STEP, 0, H - 1.001), i = Math.floor(u), j = Math.floor(v), c = (a, b) => g[clamp(j + b, 0, H - 1) * W + clamp(i + a, 0, W - 1)], r = b => cubic(c(-1, b), c(0, b), c(1, b), c(2, b), u - i); return cubic(r(-1), r(0), r(1), r(2), v - j) }
const big = new Float32Array(BW * BH), rk = new Float32Array(BW * BH), wet = new Float32Array(BW * BH), shore = new Float32Array(BW * BH)
for (let j = 0; j < BH; j++) for (let i = 0; i < BW; i++) {
  const x = X0 + (i + 0.5) * px, z = Z0 + (j + 0.5) * px, q = j * BW + i, r = rk[q] = at(rock, x, z); let y = at(h, x, z)
  y += r * (ridge(x * 0.42, z * 0.42, 3, 200) - 0.45) * 0.34
  const dr = at(far, x, z), s = at(out2sea, x, z), wide = (0.34 + 0.62 * at(along, x, z)) * (1 + 0.35 * noise(x * 0.4, z * 0.4, 300)), rv = wide - dr, w = Math.max(s * 0.8, rv)
  shore[q] = w; wet[q] = smooth(-0.05, 0.07, w); if (w > -0.6) y = mix(y, 0, smooth(-0.6, 0, w)); if (w > 0) y = 0
  big[q] = Math.max(y, w > 0 ? 0 : 0.03)
}

// Trees and villages. Forests climb the lower slopes; rows of poplars line the fields.
const trees = [], houses = [], RAIL = 21, CITY = 14
const Y = (x, z) => big[clamp(Math.floor((z - Z0) / px), 0, BH - 1) * BW + clamp(Math.floor((x - X0) / px), 0, BW - 1)], Q = (g, x, z) => g[clamp(Math.floor((z - Z0) / px), 0, BH - 1) * BW + clamp(Math.floor((x - X0) / px), 0, BW - 1)]
const villages = Array.from({ length: 34 }, () => [mix(-36, 95, rnd()), mix(-33, 33, rnd())]).filter(([x, z]) => Q(rk, x, z) < 0.12 && Q(shore, x, z) < -0.8 && Math.abs(x) > 2.5 && Math.abs(z - RAIL) > 1.6)
const slope = (x, z) => Math.hypot(Y(x + 0.3, z) - Y(x - 0.3, z), Y(x, z + 0.3) - Y(x, z - 0.3)) / 0.6
for (const [cx, cz] of villages) for (let k = 0; k < 26; k++) { const a = rnd() * 6.283, d = Math.sqrt(rnd()) * 1.9, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d * 0.8; if (Q(shore, x, z) < -0.35 && Math.abs(z - RAIL) > 0.7 && Math.abs(x) > 0.8 && Math.abs(x) < 97 && Math.abs(z) < 34.4 && houses.every(o => Math.hypot(o[0] - x, o[1] - z) > 0.42)) houses.push([x, z, 0.75 + rnd() * 0.5, rnd()]) }
for (let n = 0; n < 60000 && trees.length < 7600; n++) {
  const x = mix(X0 + 0.4, X1 - 0.4, rnd()), z = mix(Z0 + 0.4, Z1 - 0.4, rnd()), r = Q(rk, x, z), y = Y(x, z), wood = fbm(x * 0.13, z * 0.13, 3, 400) + 0.5, s = slope(x, z)
  if (Q(shore, x, z) > -0.25 || Math.abs(x) < 0.5 || Math.abs(z - RAIL) < 0.6) continue
  const p = r > 0.12 ? smooth(1.9, 0.5, s) * smooth(5.2, 2.2, y) * smooth(0.42, 0.66, wood) : 0.05 * smooth(0.5, 0.7, wood) + (Math.abs(Q(shore, x, z) + 0.45) < 0.2 ? 0.35 : 0)
  if (rnd() < p && houses.every(o => Math.hypot(o[0] - x, o[1] - z) > 0.4)) trees.push([x, z, (r > 0.12 ? 0.75 : 0.6) + rnd() * 0.5, rnd()])
}
console.log('trees', trees.length, 'houses', houses.length, 'top', h.reduce((a, b) => Math.max(a, b)).toFixed(2))

// Light. Trees and houses are added to the relief so that they darken the ground around them.
const solid = Float32Array.from(big)
const dab = (x, z, r, up) => { for (let j = Math.floor((z - r - Z0) / px); j <= (z + r - Z0) / px; j++) for (let i = Math.floor((x - r - X0) / px); i <= (x + r - X0) / px; i++) { if (i < 0 || j < 0 || i >= BW || j >= BH) continue; const d = Math.hypot(X0 + (i + 0.5) * px - x, Z0 + (j + 0.5) * px - z) / r; if (d < 1) { const q = j * BW + i; solid[q] = Math.max(solid[q], big[q] + up * Math.sqrt(1 - d * d)) } } }
for (const [x, z, s] of trees) dab(x, z, 0.2 * s, 0.55 * s); for (const [x, z, s] of houses) dab(x, z, 0.2 * s, 0.24 * s)
const SUN = (() => { const v = [-0.62, 0.62, -0.34], l = Math.hypot(...v); return v.map(c => c / l) })()
const free = (i, j, y, dx, dz, up, far) => { let r = 1.4; const X = dx / px, Z = dz / px; for (let d = 0.09; d < far; d *= 1.17, d += 0.03) { const a = i + X * d, b = j + Z * d; if (a < 0 || b < 0 || a >= BW || b >= BH) return 1; const over = solid[Math.floor(b) * BW + Math.floor(a)] - (y + up * d); if (over > 0) return 0 } return Math.min(1, r) }
const sun = new Float32Array(BW * BH), sky = new Float32Array(BW * BH), DIR = 22, dirs = Array.from({ length: DIR }, (_, k) => { const a = (k + 0.5) / DIR * 6.2831853; return [Math.cos(a), Math.sin(a)] })
for (let j = 0; j < BH; j++) for (let i = 0; i < BW; i++) {
  const q = j * BW + i, y = big[q] + 0.012, l = big[q - (i > 0 ? 1 : 0)], r = big[q + (i < BW - 1 ? 1 : 0)], u = big[q - (j > 0 ? BW : 0)], d = big[q + (j < BH - 1 ? BW : 0)], nx = (l - r) / (2 * px), nz = (u - d) / (2 * px), n = 1 / Math.hypot(nx, 1, nz)
  const facing = Math.max(0, (nx * SUN[0] + SUN[1] + nz * SUN[2]) * n); let lit = 0
  if (facing > 0) for (let k = 0; k < 9; k++) { const a = Math.atan2(SUN[2], SUN[0]) + ((k % 3) - 1 + hash(i, j, k) - 0.5) * 0.055, e = Math.asin(SUN[1]) + (Math.floor(k / 3) - 1 + hash(j, i, k) - 0.5) * 0.055; lit += free(i, j, y, Math.cos(a), Math.sin(a), Math.tan(e), 26) / 9 }
  sun[q] = facing * lit
  // Highest angle in each direction gives the share of the sky that is open.
  let open = 0; const turn = hash(i, j, 77) * 6.2831853 / DIR
  for (const [cx, cz] of dirs) { const c = Math.cos(turn), s = Math.sin(turn), dx = cx * c - cz * s, dz = cx * s + cz * c; let top = -(nx * dx + nz * dz) * -1; top = Math.max(0, -(nx * dx + nz * dz)); for (let t = 0.1 + hash(j, i, 5) * 0.05; t < 7; t *= 1.42) { const a = Math.floor(i + dx / px * t), b = Math.floor(j + dz / px * t); if (a < 0 || b < 0 || a >= BW || b >= BH) break; const e = (solid[b * BW + a] - y) / t; if (e > top) top = e } open += 1 / (1 + top * top) }
  sky[q] = open / DIR
}

// Paint: mineral blue on the heights, mineral green on the slopes, ochre at the feet, gold on the ridges.
const hex = s => [1, 3, 5].map(k => (parseInt(s.slice(k, k + 2), 16) / 255) ** 2.2), blend = (a, b, t) => a.map((v, k) => mix(v, b[k], t))
const C = Object.fromEntries(Object.entries({ blue: '#1f5a96', deep: '#133f74', green: '#2f8a72', jade: '#63b08c', ochre: '#b98a52', earth: '#8a5f38', cream: '#d9c08e', gold: '#f0c468', sea: '#154a72', shoal: '#37878f', f1: '#6c9268', f2: '#98905a', f3: '#4f836a', f4: '#aa9a66', f5: '#7a966a', f6: '#5d8a64' }).map(([k, v]) => [k, hex(v)]))
const color = Buffer.alloc(BW * BH * 3), light = Buffer.alloc(BW * BH * 3), byte = v => Math.round(clamp(v) * 255)
const blur = g => { let a = Float32Array.from(g), b = new Float32Array(BW * BH); const R = 5; for (let pass = 0; pass < 2; pass++) { for (let j = 0; j < BH; j++) { let s = 0, n = 0; for (let i = -R; i < BW; i++) { if (i + R < BW) { s += a[j * BW + i + R]; n++ } if (i - R - 1 >= 0) { s -= a[j * BW + i - R - 1]; n-- } if (i >= 0) b[j * BW + i] = s / n } } for (let i = 0; i < BW; i++) { let s = 0, n = 0; for (let j = -R; j < BH; j++) { if (j + R < BH) { s += b[(j + R) * BW + i]; n++ } if (j - R - 1 >= 0) { s -= b[(j - R - 1) * BW + i]; n-- } if (j >= 0) a[j * BW + i] = s / n } } } return a }
const soft = blur(big)
/** Fields: strips inside blocks that are each turned their own way. */
const field = (x, z) => { let best = 9, second = 9, id = [0, 0]; const s = 4.6, u = x / s, v = z / s, I = Math.floor(u), J = Math.floor(v); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const d = Math.hypot(I + a + 0.15 + hash(I + a, J + b, 500) * 0.7 - u, J + b + 0.15 + hash(I + a, J + b, 501) * 0.7 - v); if (d < best) { second = best; best = d; id = [I + a, J + b] } else if (d < second) second = d } const t = hash(...id, 502) * 3.14, c = Math.cos(t) * x + Math.sin(t) * z, e = -Math.sin(t) * x + Math.cos(t) * z, w = 0.55 + hash(...id, 503) * 0.5, l = 1.6 + hash(...id, 504) * 1.6, i = Math.floor(c / w), j = Math.floor(e / l + hash(i, id[0], 505)), n = Math.floor(hash(i, j, id[0] * 7 + id[1]) * 6), fu = c / w - i, fv = e / l + hash(i, id[0], 505) - j; return [n, Math.min((second - best) * s * 0.7, fu * w, (1 - fu) * w, fv * l, (1 - fv) * l), c] }
const F = [C.f1, C.f2, C.f3, C.f4, C.f5, C.f6]
for (let j = 0; j < BH; j++) for (let i = 0; i < BW; i++) {
  const q = j * BW + i, x = X0 + (i + 0.5) * px, z = Z0 + (j + 0.5) * px, y = big[q], r = rk[q], w = shore[q], gx = (big[q + (i < BW - 1 ? 1 : 0)] - big[q - (i > 0 ? 1 : 0)]) / (2 * px), gz = (big[q + (j < BH - 1 ? BW : 0)] - big[q - (j > 0 ? BW : 0)]) / (2 * px), s = Math.hypot(gx, gz)
  const n = fbm(x * 0.5, z * 0.5, 4, 600), patch = fbm(x * 0.09, z * 0.09, 3, 610), crest = clamp((y - soft[q]) * 5.5)
  let c, gold = 0
  if (w > 0) {
    // Lines run along the shore, as on an old chart, and fade out at sea.
    const d = w * 1.25 + n * 0.3, line = Math.abs((d * 1.1) % 1 - 0.5) * 2; c = blend(C.shoal, C.sea, smooth(0, 3.4, w + n)); c = blend(c, C.jade, smooth(0.72, 0.98, line) * 0.5 * smooth(5.5, 0.6, w)); c = blend(c, C.cream, smooth(0.14, 0.02, w) * 0.7)
  } else {
    // How high on its own slope: feet ochre, belly green, head blue.
    const t = y + n * 1.6 + patch * 2.6; const flat = (() => { const [k, edge, strip] = field(x, z); let f = F[k]; f = blend(f, C.earth, 0.1 + 0.1 * Math.sin(strip * 34)); f = blend(f, C.earth, smooth(0.075, 0.02, edge) * 0.6); return f })()
    let m = blend(C.ochre, C.jade, smooth(0.35, 1, t)); m = blend(m, C.green, smooth(0.9, 2.1, t)); m = blend(m, C.blue, smooth(3.3, 5.2, t + crest * 0.6)); m = blend(m, C.deep, smooth(6, 8.5, t) * 0.7)
    m = blend(m, C.ochre, smooth(1.7, 2.8, s) * smooth(3.4, 1, y) * 0.4)
    // Brush strokes running downhill.
    const a = Math.atan2(gz, gx), stroke = noise((x * -Math.sin(a) + z * Math.cos(a)) * 5.5, (x * Math.cos(a) + z * Math.sin(a)) * 0.9, 620); m = blend(m, m.map(v => v * 0.55), smooth(0.05, 0.5, stroke) * smooth(0.4, 1.3, s) * 0.55); m = blend(m, C.cream, smooth(0.55, 0.95, crest) * 0.16)
    c = blend(flat, m, smooth(0.04, 0.16, r + n * 0.12)); c = blend(c, C.ochre, smooth(1.6, 0.2, Math.abs(x)) * 0.5 * smooth(0.5, 0, Math.abs(noise(z * 0.5, x, 7))))
    c = blend(c, C.cream, smooth(-0.16, -0.02, w) * 0.65); c = c.map(v => v * (1 + n * 0.22)); gold = r > 0.2 ? smooth(0.62, 0.95, crest) * smooth(2, 3.4, y) : 0
  }
  for (let k = 0; k < 3; k++) color[q * 3 + k] = byte(Math.max(0, c[k]) ** (1 / 2.2))
  light[q * 3] = byte(Math.sqrt(sun[q])); light[q * 3 + 1] = byte(sky[q]); light[q * 3 + 2] = byte(w > 0 ? 0.5 + 0.5 * wet[q] : gold * 0.45)
}
writeFileSync(`${out}/color.ppm`, Buffer.concat([Buffer.from(`P6\n${BW} ${BH}\n255\n`), color])); writeFileSync(`${out}/light.ppm`, Buffer.concat([Buffer.from(`P6\n${BW} ${BH}\n255\n`), light]))

// Heights for the mesh, one every half kilometre, in 256 steps of 0.05.
const GW = 281, GH = 141, g = Buffer.alloc(GW * GH); let top = 0
for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) { const x = X0 + i * 0.5, z = Z0 + j * 0.5; let s = 0, n = 0; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { s += Y(x + a * 0.12, z + b * 0.12); n++ } const y = s / n; top = Math.max(top, y); g[j * GW + i] = Math.round(clamp(y / 12.75) * 255) }
writeFileSync(`${out}/height.pgm`, Buffer.concat([Buffer.from(`P5\n${GW} ${GH}\n255\n`), g]))
/** 6 bytes each: place, place, size, tint. Houses first. */
const list = [...houses, ...trees], bin = Buffer.alloc(4 + list.length * 6); bin.writeUInt16LE(houses.length, 0); bin.writeUInt16LE(trees.length, 2)
list.forEach(([x, z, s, t], k) => { const o = 4 + k * 6; bin.writeUInt16LE(Math.round((x - X0) / (X1 - X0) * 65535), o); bin.writeUInt16LE(Math.round((z - Z0) / (Z1 - Z0) * 65535), o + 2); bin[o + 4] = byte(s / 2); bin[o + 5] = byte(t) })
writeFileSync(`${out}/things.bin`, bin); console.log('highest', top.toFixed(2), 'things', bin.length)
