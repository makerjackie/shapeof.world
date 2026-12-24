/** Two small seamless textures made on the spot: clouds of light and dark, and ripples. */
import * as T from 'three'

export function randoms(seed: number) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }
const SIZE = 256
/** Smooth noise that repeats after SIZE; `first` is the number of blobs across. */
function blobs(first: number, octaves: number, seed: number) {
  const out = new Float32Array(SIZE * SIZE), next = randoms(seed); let gain = 1, total = 0
  for (let o = 0, n = first; o < octaves && n <= SIZE; o++, n *= 2, gain *= .5) {
    const grid = Float32Array.from({ length: n * n }, next), step = SIZE / n; total += gain
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
      const gx = x / step, gy = y / step, x0 = Math.floor(gx), y0 = Math.floor(gy); let fx = gx - x0, fy = gy - y0; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy)
      const g = (a: number, b: number) => grid[((y0 + b) % n) * n + (x0 + a) % n]
      out[y * SIZE + x] += gain * ((g(0, 0) * (1 - fx) + g(1, 0) * fx) * (1 - fy) + (g(0, 1) * (1 - fx) + g(1, 1) * fx) * fy)
    }
  }
  let low = 9, high = -9; for (const v of out) { low = Math.min(low, v); high = Math.max(high, v) }
  return out.map(v => (v - low) / (high - low || 1))
}
function texture(data: Uint8Array) { const t = new T.DataTexture(data, SIZE, SIZE, T.RGBAFormat); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t }
export function noiseTexture() {
  const a = blobs(4, 6, 11), b = blobs(8, 5, 23), c = blobs(32, 3, 37), next = randoms(5), data = new Uint8Array(SIZE * SIZE * 4)
  for (let i = 0; i < SIZE * SIZE; i++) data.set([a[i] * 255, b[i] * 255, c[i] * 255, next() * 255], i * 4)
  return texture(data)
}
/** Slopes of a rippled surface, for the glitter on the water. */
export function rippleTexture() {
  const h = blobs(8, 5, 71), data = new Uint8Array(SIZE * SIZE * 4), at = (x: number, y: number) => h[((y + SIZE) % SIZE) * SIZE + (x + SIZE) % SIZE]
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) data.set([128 + Math.max(-127, Math.min(127, (at(x - 1, y) - at(x + 1, y)) * 1400)), 128 + Math.max(-127, Math.min(127, (at(x, y - 1) - at(x, y + 1)) * 1400)), at(x, y) * 255, 255], (y * SIZE + x) * 4)
  return texture(data)
}
