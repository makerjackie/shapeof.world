import { basis, type View } from './camera'
import { clamp, dot, horizontal, rotate, type Sky, type Vec } from './model'

// A moonless numerical experiment. Reference zenith brightness in
// magnitudes / square arcsecond. Mix the fluxes, not their logarithms.
const bright = 15.8,
  dark = 21.8
const ratio = 10 ** (0.4 * (dark - bright))
export function limitingMagnitude(lights: number) {
  const mu = dark - 2.5 * Math.log10(1 + (ratio - 1) * lights)
  return 7.93 - 5 * Math.log10(10 ** (4.316 - mu / 5) + 1)
}
export function extinction(altitude: number) {
  const mass = 1 / (Math.sin((altitude * Math.PI) / 180) + 0.50572 * (altitude + 6.07995) ** -1.6364)
  // Threshold is for the zenith, so add only the *excess* extinction.
  return 0.11 * (mass - 1)
}

export const BINS = 96
export class Pollution {
  // First contact time in seconds, then the height and horizontal
  // extent of that stroke in screen fractions. A tap has zero length.
  // Negative times denote an already settled exposure, e.g. a shared link.
  readonly swept = new Float32Array(BINS * 4).fill(-10)
  settlingUntil = -1
  // Channels: lights in the buildings, diffuse glow, limiting V.
  pixels = new Uint8Array(4 * BINS)
  revision = 0
  private bins: number[][] = []
  private windows = new Uint8Array(BINS).fill(255)
  count = 0
  fraction = 1
  constructor() {
    this.measure()
  }

  prepare(points: Float32Array, sky: Sky, view: View, aspect: number) {
    const matrix = basis(view),
      right = matrix.slice(0, 3) as Vec,
      front = matrix.slice(6) as Vec
    this.bins = Array.from({ length: BINS }, () => [])
    for (let i = 0; i < points.length; i += 5) {
      const p = rotate(sky.rotation, [points[i], points[i + 1], points[i + 2]])
      if (p[2] < -0.014) continue
      const { ray, apparent } = horizontal(p)
      if (apparent <= 0) continue
      // Continue the projection beyond the screen. The two outer districts
      // include the part of the hemisphere outside the picture.
      const x = view.x + (2 * view.focal * dot(right, ray)) / (aspect * (1 + dot(front, ray)))
      const bin = clamp(Math.floor(x * BINS), 0, BINS - 1)
      this.bins[bin].push(points[i + 3] + extinction(apparent))
    }
    for (const bin of this.bins) bin.sort((a, b) => a - b)
    this.measure()
  }
  settle() {
    this.swept.fill(-10)
    this.settlingUntil = -1
  }
  reset() {
    this.settle()
    this.windows.fill(255)
    this.measure()
  }
  wipe(start: number, end: number, radius: number, seconds = -10, height = 0.75) {
    const a = Math.min(start, end),
      b = Math.max(start, end)
    const from = a < radius + 0.045 ? 0 : Math.floor((a - radius) * BINS)
    const to = b > 1 - radius - 0.045 ? BINS : Math.ceil((b + radius) * BINS)
    let changed = false
    for (let i = from; i < to; ++i) {
      if (!this.windows[i]) continue
      this.windows[i] = 0
      this.swept.set([seconds, height, a, b], i * 4)
      changed = true
    }
    if (!changed) return false
    this.settlingUntil = seconds + 0.69
    this.measure()
    return true
  }
  // One bit per district. A partially extinguished city fits in a link.
  get mask() {
    let text = ''
    for (let i = 0; i < BINS; i += 4) {
      let bits = 0
      for (let j = 0; j < 4; ++j) if (this.windows[i + j]) bits |= 1 << j
      text += bits.toString(16)
    }
    return text
  }
  restore(mask: string) {
    if (!/^[0-9a-f]{24}$/.test(mask)) return
    this.settle()
    for (let i = 0; i < BINS; ++i) this.windows[i] = parseInt(mask[i >> 2], 16) & (1 << (i % 4)) ? 255 : 0
    this.measure()
  }
  private measure() {
    this.revision++
    this.count = 0
    this.fraction = this.windows.reduce((a, b) => a + b, 0) / (BINS * 255)
    for (let i = 0; i < BINS; i++) {
      let light = 0
      for (let j = -14; j <= 14; ++j)
        light += ((15 - Math.abs(j)) * this.windows[clamp(i + j, 0, BINS - 1)]) / (225 * 255)
      // Broad light dome adjacent to a district, weaker citywide scatter.
      const flux = 0.965 * light + 0.035 * this.fraction ** 2
      const threshold = limitingMagnitude(flux)
      this.pixels[i * 4] = this.windows[i]
      this.pixels[i * 4 + 1] = Math.round((255 * Math.log(1 + (ratio - 1) * flux)) / Math.log(ratio))
      const packed = Math.round((65535 * threshold) / 8)
      this.pixels[i * 4 + 2] = packed >> 8
      this.pixels[i * 4 + 3] = packed & 255
      const stars = this.bins[i]
      if (!stars) continue
      let n = 0
      while (n < stars.length && stars[n] <= threshold) n++
      this.count += n
    }
  }
}

// Aim across the roofs toward a group of real first-magnitude stars.
// Evaluate once at the narrowest field so both orientations face the
// same landmarks. The rest of the hemisphere still enters the count.
export function cityAzimuth(sky: Sky, points: Float32Array) {
  const positions = []
  for (let i = 0; i < points.length && points[i + 3] < 2.5; i += 5) {
    const p = horizontal(rotate(sky.rotation, [points[i], points[i + 1], points[i + 2]]))
    const m = points[i + 3] + extinction(Math.max(p.apparent, 0))
    if (p.apparent > 14 && p.apparent < 67 && m < limitingMagnitude(1)) positions.push({ p, m })
  }
  let best = -1,
    angle = sky.observer.latitude < 0 ? 0 : 180
  for (let a = 0; a < 360; a += 2) {
    let score = 0
    for (const { p, m } of positions) {
      const dx = ((p.az - a) * Math.PI) / 180,
        dy = (p.apparent - 38) / 26
      score += (1.28 - 0.21 * m) * Math.exp(9.6 * (Math.cos(dx) - 1) - dy * dy)
    }
    if (score > best) {
      best = score
      angle = a
    }
  }
  return angle
}
