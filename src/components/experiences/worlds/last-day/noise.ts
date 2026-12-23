import { Data3DTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat } from 'three'

/** Small repeatable random numbers. */
export function random(seed: number) {
  let s = seed >>> 0
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
const table = (() => { const r = random(66), p = Array.from({ length: 256 }, (_, i) => i); for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]] } return Uint8Array.from([...p, ...p]) })()
const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10)
const grad = (h: number, x: number, y: number, z: number) => { const g = h & 15, u = g < 8 ? x : y, v = g < 4 ? y : g === 12 || g === 14 ? x : z; return ((g & 1) ? -u : u) + ((g & 2) ? -v : v) }
/** Gradient noise, about -1 to 1. `wrap` makes it repeat after that many cells. */
export function noise(x: number, y: number, z: number, wrap = 256) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), fx = x - X, fy = y - Y, fz = z - Z, u = fade(fx), v = fade(fy), w = fade(fz)
  const m = (n: number) => ((n % wrap) + wrap) % wrap & 255
  const x0 = m(X), x1 = m(X + 1), y0 = m(Y), y1 = m(Y + 1), z0 = m(Z), z1 = m(Z + 1)
  const h = (a: number, b: number, c: number) => table[table[table[a] + b] + c]
  const mix = (a: number, b: number, t: number) => a + (b - a) * t
  return mix(
    mix(mix(grad(h(x0, y0, z0), fx, fy, fz), grad(h(x1, y0, z0), fx - 1, fy, fz), u), mix(grad(h(x0, y1, z0), fx, fy - 1, fz), grad(h(x1, y1, z0), fx - 1, fy - 1, fz), u), v),
    mix(mix(grad(h(x0, y0, z1), fx, fy, fz - 1), grad(h(x1, y0, z1), fx - 1, fy, fz - 1), u), mix(grad(h(x0, y1, z1), fx, fy - 1, fz - 1), grad(h(x1, y1, z1), fx - 1, fy - 1, fz - 1), u), v), w)
}
export function fbm(x: number, y: number, z: number, octaves: number, ridge = false) {
  let sum = 0, amp = .5, f = 1
  for (let i = 0; i < octaves; i++) { const n = noise(x * f + i * 17.3, y * f, z * f - i * 9.1); sum += amp * (ridge ? 1 - 2 * Math.abs(n) : n); amp *= .5; f *= 2.03 }
  return sum
}
let volume: Data3DTexture | null = null
/** One repeating block of noise for all shaders: two soft fields (r, g), billows (b), and a field of fine grain (a). */
export function noiseVolume() {
  if (volume) return volume
  const N = 64, data = new Uint8Array(N ** 3 * 4), r = random(9)
  const cells = [8, 16].map(n => ({ n, at: Float32Array.from({ length: n ** 3 * 3 }, () => r()) }))
  const worley = ({ n, at }: { n: number; at: Float32Array }, x: number, y: number, z: number) => {
    const px = x * n, py = y * n, pz = z * n, X = Math.floor(px), Y = Math.floor(py), Z = Math.floor(pz); let best = 9
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) {
      const a = (X + i + n) % n, b = (Y + j + n) % n, c = (Z + k + n) % n, o = ((a * n + b) * n + c) * 3
      const dx = X + i + at[o] - px, dy = Y + j + at[o + 1] - py, dz = Z + k + at[o + 2] - pz, d = dx * dx + dy * dy + dz * dz
      if (d < best) best = d
    }
    return 1 - Math.min(1, Math.sqrt(best))
  }
  for (let k = 0, o = 0; k < N; k++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++, o += 4) {
    const x = i / N, y = j / N, z = k / N
    let a = 0, b = 0, amp = .55, f = 4
    for (let n = 0; n < 3; n++) { a += amp * noise(x * f, y * f, z * f, f); b += amp * noise(x * f + .5, y * f + .5, z * f + 2.5, f); amp *= .5; f *= 2 }
    data[o] = 255 * Math.min(1, Math.max(0, .5 + a * .8)); data[o + 1] = 255 * Math.min(1, Math.max(0, .5 + b * .8))
    data[o + 2] = 255 * (worley(cells[0], x, y, z) * .66 + worley(cells[1], x, y, z) * .34); data[o + 3] = r() * 255
  }
  volume = new Data3DTexture(data, N, N, N)
  volume.format = RGBAFormat; volume.wrapS = volume.wrapT = volume.wrapR = RepeatWrapping; volume.minFilter = LinearMipmapLinearFilter; volume.magFilter = LinearFilter; volume.generateMipmaps = true; volume.needsUpdate = true
  return volume
}
