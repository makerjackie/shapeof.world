/** What each corner of the ship sees of the sky, with the light that nearby plates hand on; then packs it all. */
const N = 720, BOUNCES = 2

/** The first 16 spherical harmonics: enough to keep the shadow of a broad light. */
function harmonics([x, y, z]) {
  return [.282095, .488603 * y, .488603 * z, .488603 * x, 1.092548 * x * y, 1.092548 * y * z, .315392 * (3 * z * z - 1), 1.092548 * x * z, .546274 * (x * x - y * y),
    .590044 * y * (3 * x * x - y * y), 2.890611 * x * y * z, .457046 * y * (5 * z * z - 1), .373176 * z * (5 * z * z - 3), .457046 * x * (5 * z * z - 1), 1.445306 * z * (x * x - y * y), .590044 * x * (x * x - 3 * y * y)]
}

function makeTree(P, I) {
  const n = I.length / 3, box = new Float32Array(n * 6), mid = new Float32Array(n * 3), order = Uint32Array.from({ length: n }, (_, i) => i)
  for (let t = 0; t < n; t++) for (let k = 0; k < 3; k++) { const a = P[3 * I[3 * t] + k], b = P[3 * I[3 * t + 1] + k], c = P[3 * I[3 * t + 2] + k]; box[6 * t + k] = Math.min(a, b, c); box[6 * t + 3 + k] = Math.max(a, b, c); mid[3 * t + k] = (a + b + c) / 3 }
  const bounds = [], links = []
  const build = (from, to) => {
    const id = links.length / 2, b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], m = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]
    for (let i = from; i < to; i++) { const t = order[i]; for (let k = 0; k < 3; k++) { b[k] = Math.min(b[k], box[6 * t + k]); b[3 + k] = Math.max(b[3 + k], box[6 * t + 3 + k]); m[k] = Math.min(m[k], mid[3 * t + k]); m[3 + k] = Math.max(m[3 + k], mid[3 * t + k]) } }
    bounds.push(...b); links.push(0, 0)
    if (to - from <= 4) { links[2 * id] = -1 - from; links[2 * id + 1] = to - from; return id }
    const k = [0, 1, 2].sort((x, y) => (m[3 + y] - m[y]) - (m[3 + x] - m[x]))[0]
    const part = order.slice(from, to).sort((x, y) => mid[3 * x + k] - mid[3 * y + k]); order.set(part, from)
    const half = (from + to) >> 1; build(from, half); links[2 * id] = id + 1; links[2 * id + 1] = build(half, to); return id
  }
  build(0, n)
  const B = new Float32Array(bounds), L = new Int32Array(links), stack = new Int32Array(64)
  const E = new Float32Array(n * 9)
  for (let i = 0; i < n; i++) { const t = order[i], a = 3 * I[3 * t], b = 3 * I[3 * t + 1], c = 3 * I[3 * t + 2]; for (let k = 0; k < 3; k++) { E[9 * i + k] = P[a + k]; E[9 * i + 3 + k] = P[b + k] - P[a + k]; E[9 * i + 6 + k] = P[c + k] - P[a + k] } }
  /** Nearest triangle along the ray, or -1. */
  return (ox, oy, oz, dx, dy, dz, far, any) => {
    const ix = 1 / dx, iy = 1 / dy, iz = 1 / dz; let top = 0, best = -1; stack[top++] = 0
    while (top) {
      const id = stack[--top], b = 6 * id
      let t0 = (B[b] - ox) * ix, t1 = (B[b + 3] - ox) * ix; if (t0 > t1) { const s = t0; t0 = t1; t1 = s }
      let u0 = (B[b + 1] - oy) * iy, u1 = (B[b + 4] - oy) * iy; if (u0 > u1) { const s = u0; u0 = u1; u1 = s } if (u0 > t0) t0 = u0; if (u1 < t1) t1 = u1
      u0 = (B[b + 2] - oz) * iz; u1 = (B[b + 5] - oz) * iz; if (u0 > u1) { const s = u0; u0 = u1; u1 = s } if (u0 > t0) t0 = u0; if (u1 < t1) t1 = u1
      if (t1 < 0 || t0 > t1 || t0 > far) continue
      const l = L[2 * id]
      if (l >= 0) { stack[top++] = l; stack[top++] = L[2 * id + 1]; continue }
      for (let i = -1 - l, e = i + L[2 * id + 1]; i < e; i++) {
        const q = 9 * i, ax = E[q + 3], ay = E[q + 4], az = E[q + 5], bx = E[q + 6], by = E[q + 7], bz = E[q + 8]
        const px = dy * bz - dz * by, py = dz * bx - dx * bz, pz = dx * by - dy * bx, det = ax * px + ay * py + az * pz; if (det > -1e-9 && det < 1e-9) continue
        const inv = 1 / det, sx = ox - E[q], sy = oy - E[q + 1], sz = oz - E[q + 2], u = (sx * px + sy * py + sz * pz) * inv; if (u < 0 || u > 1) continue
        const rx = sy * az - sz * ay, ry = sz * ax - sx * az, rz = sx * ay - sy * ax, v = (dx * rx + dy * ry + dz * rz) * inv; if (v < 0 || u + v > 1) continue
        const t = (bx * rx + by * ry + bz * rz) * inv; if (t > 1e-4 && t < far) { far = t; best = order[i]; if (any) return best }
      }
    }
    return best
  }
}

export function bake(ship, lamps, file, { writeFileSync, gzipSync }) {
  const n = ship.size, P = new Float32Array(ship.p.flat()), I = new Uint32Array(ship.i), start = Date.now(), hit = makeTree(P, I)
  console.log(n, 'corners', I.length / 3, 'faces')
  // corners often lie inside a neighbouring part; look out from a little towards the middle of their faces
  const mid = new Float64Array(n * 3), share = new Uint16Array(n)
  for (let t = 0; t < I.length; t += 3) for (let c = 0; c < 3; c++) { const v = I[t + c]; share[v]++; for (let k = 0; k < 3; k++) mid[3 * v + k] += (P[3 * I[t] + k] + P[3 * I[t + 1] + k] + P[3 * I[t + 2] + k]) / 3 }
  const dirs = Array.from({ length: N }, (_, i) => { const z = 1 - 2 * (i + .5) / N, r = Math.sqrt(1 - z * z), a = i * 2.399963229728653; return [r * Math.cos(a), r * Math.sin(a), z] }), Y = dirs.map(harmonics)
  const T = new Float32Array(n * 16), lit = new Float32Array(n), hits = new Int32Array(n * N), first = new Uint32Array(n + 1); let used = 0
  const O = new Float32Array(n * 3)
  for (let v = 0; v < n; v++) for (let k = 0; k < 3; k++) O[3 * v + k] = P[3 * v + k] + (mid[3 * v + k] / Math.max(1, share[v]) - P[3 * v + k]) * .12 + ship.n[v][k] * .012
  for (let v = 0; v < n; v++) {
    const m = ship.n[v], ox = O[3 * v], oy = O[3 * v + 1], oz = O[3 * v + 2]; first[v] = used
    for (let i = 0; i < N; i++) {
      const d = dirs[i], c = m[0] * d[0] + m[1] * d[1] + m[2] * d[2]; if (c <= .001) continue
      const t = hit(ox, oy, oz, d[0], d[1], d[2], 200, false)
      if (t < 0) { const w = c * 4 / N; for (let k = 0; k < 16; k++) T[16 * v + k] += Y[i][k] * w } else { hits[used++] = i; hits[used++] = t }
    }
    for (const lamp of lamps) {
      const dx = lamp.p[0] - ox, dy = lamp.p[1] - oy, dz = lamp.p[2] - oz, l = Math.hypot(dx, dy, dz), c = (m[0] * dx + m[1] * dy + m[2] * dz) / l; if (c <= 0) continue
      const along = -(dx * lamp.d[0] + dy * lamp.d[1] + dz * lamp.d[2]) / l, cone = lamp.spread < -1 ? 1 : Math.min(1, Math.max(0, (along - Math.cos(lamp.spread * 1.5)) / (Math.cos(lamp.spread * .4) - Math.cos(lamp.spread * 1.5)))); if (cone <= 0) continue
      if (hit(ox, oy, oz, dx / l, dy / l, dz / l, l - .1, true) < 0) lit[v] += lamp.power * c * cone * cone / (l * l + .2) / Math.PI
    }
    if (v % 20000 === 0) console.log(v, ((Date.now() - start) / 1000).toFixed(0) + ' s')
  }
  first[n] = used
  const direct = T.slice(), lamp0 = lit.slice()
  let T0 = direct, l0 = lamp0
  for (let b = 0; b < BOUNCES; b++) {
    const T1 = direct.slice(), l1 = lamp0.slice()
    for (let v = 0; v < n; v++) { const m = ship.n[v]
      for (let h = first[v]; h < first[v + 1]; h += 2) { const d = dirs[hits[h]], t = hits[h + 1], c = (m[0] * d[0] + m[1] * d[1] + m[2] * d[2]) * 4 / N / 3 * ship.m[I[3 * t]][2]
        const q = ship.n[I[3 * t]]; if (q[0] * d[0] + q[1] * d[1] + q[2] * d[2] > .2) continue      // the back of a face hands on nothing
        for (let e = 0; e < 3; e++) { const w = I[3 * t + e]; l1[v] += l0[w] * c; for (let k = 0; k < 16; k++) T1[16 * v + k] += T0[16 * w + k] * c } } }
    T0 = T1; l0 = l1
  }
  let peak = 0, top = 0; for (const x of T0) peak = Math.max(peak, Math.abs(x)); for (const x of l0) top = Math.max(top, x)
  // blocks of like numbers, each kept as the step from the one before: that is what gzip is good at
  const reach = ship.p.flat().reduce((most, v) => Math.max(most, Math.abs(v)), 0) * 1.0001, tile = 32
  const bytes = [], block = (count, get, wide) => { const lo = new Uint8Array(n), hi = new Uint8Array(n); for (let k = 0; k < count; k++) { let was = 0; for (let v = 0; v < n; v++) { const now = get(v, k), step = now - was; was = now; lo[v] = step & 255; hi[v] = step >> 8 & 255 } bytes.push(Buffer.from(lo)); if (wide) bytes.push(Buffer.from(hi)) } }
  const round = Math.round, clip = (x, m) => Math.max(-m, Math.min(m, x))
  block(3, (v, k) => round(P[3 * v + k] / reach * 32767), true)
  const oct = ship.n.map(([x, y, z]) => { const l = Math.abs(x) + Math.abs(y) + Math.abs(z); let a = x / l, b = y / l; if (z < 0) [a, b] = [(1 - Math.abs(b)) * (a < 0 ? -1 : 1), (1 - Math.abs(a)) * (b < 0 ? -1 : 1)]; return [round(a * 2047), round(b * 2047)] })
  block(2, (v, k) => oct[v][k], true)
  block(2, (v, k) => round(clip(ship.t[v][k] / tile, 1) * 32767), true)
  block(1, v => ship.m[v][0] - 0, false); block(1, v => round(Math.min(1, ship.m[v][1] / 2.5) * 255), false); block(1, v => round(Math.sqrt(l0[v] / top) * 255), false)
  // Mean and first-order lighting travel with the mesh, so the hull is
  // visible on its own. Higher orders only refine shadows and reflections.
  // Store a quantisation step per order. The mean keeps full precision.
  const step = [1, 2, 2, 3]
  const transfer = (v, k) => round(T0[16 * v + k] * 127 / peak / step[Math.floor(Math.sqrt(k))])
  block(4, transfer, false)
  const boundary = bytes.length
  block(12, (v, k) => transfer(v, k + 4), false)
  const detail = gzipSync(Buffer.concat(bytes.splice(boundary)), { level: 9 })
  { const flat = new Uint8Array(I.length * 3); let was = 0; const count = I.length; for (let i = 0; i < count; i++) { const step = I[i] - was; was = I[i]; const z = step < 0 ? -2 * step - 1 : 2 * step; flat[i] = z & 255; flat[count + i] = z >> 8 & 255; flat[2 * count + i] = z >> 16 & 255 } bytes.push(Buffer.from(flat)) }
  const head = Buffer.alloc(28); head.set(step, 24); head.writeUInt32LE(n, 0); head.writeUInt32LE(I.length, 4); head.writeFloatLE(reach, 8); head.writeFloatLE(tile, 12); head.writeFloatLE(peak, 16); head.writeFloatLE(top, 20)
  const packed = gzipSync(Buffer.concat([head, ...bytes]), { level: 9 })
  writeFileSync(file, packed)
  writeFileSync(file.replace(/\.gz$/, '') + '-light.gz', detail)
  console.log('reach', reach.toFixed(2), 'peak', peak.toFixed(3), 'lamp', top.toFixed(2), 'size', (packed.length / 1024).toFixed(0) + ' KB', 'light', (detail.length / 1024).toFixed(0) + ' KB', ((Date.now() - start) / 1000).toFixed(0) + ' s')
}
