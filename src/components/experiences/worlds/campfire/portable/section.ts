import { FIELDS, type Slice } from '../fields'
import { clamp, D, F, Grid, HEAT, interpolate, ROOM, STRIDE, T, U, V, W } from './grid'
import { fieldAt } from './measurement'

const PALETTES = Object.fromEntries(FIELDS.map(f => [f.id, f.colors.map(hex =>
  [1, 3, 5].map(start => Number.parseInt(hex.slice(start, start + 2), 16)))]))

/** Display the plane in its own metric coordinates. It can be sampled as a
 * texture on WebGL and projected as two triangles per tile on a 2D canvas. */
export class CrossSection {
  readonly map = document.createElement('canvas')
  private readonly raw = document.createElement('canvas')
  private readonly velocity = new Float32Array(3)
  private readonly brush = this.map.getContext('2d', { willReadFrequently: true })!
  private readonly point = this.raw.getContext('2d')!
  private stamp = ''

  paint(grid: Grid, field: Float32Array, time: number, slice: Slice) {
    const { n, h, plane, dx } = grid
    const { field: which, horizontal, offset, cut } = slice
    const stamp = [time, which, horizontal, offset, cut].join(',')
    if (this.stamp === stamp) return false
    this.stamp = stamp
    const height = horizontal ? n : h
    if (this.map.height !== (horizontal ? 480 : 720) || this.raw.width !== n) {
      this.map.width = 480
      this.map.height = horizontal ? 480 : 720
      this.raw.width = n
      this.raw.height = height
    }
    const { width: pw, height: ph } = this.map
    const frame = this.point.createImageData(n, height)
    const pixels = frame.data
    const palette = PALETTES[which]
    const spec = FIELDS.find(f => f.id === which)!
    const stride = horizontal ? n : plane
    const c = clamp((offset + (horizontal ? 0 : .6)) / dx - .5, 0, (horizontal ? h : n) - 1.0001)
    const index = Math.floor(c), w = c - index
    for (let y = 0, p = 0; y < height; y++) {
      for (let x = 0; x < n; x++, p += 4) {
        const i = x + (horizontal ? y * plane : (h - y - 1) * n) + index * stride
        const j = i + stride
        const cell = w < .5 ? i : j
        const mix = (key: number) => field[i * STRIDE + key] * (1 - w) + field[j * STRIDE + key] * w
        const ageEmpty = which === 'age' && mix(F) + mix(D) < .0001
        const value = fieldAt(grid, field, i, which) * (1 - w) + fieldAt(grid, field, j, which) * w
        const v = clamp((value - spec.min) / (spec.max - spec.min)) * (palette.length - 1)
        const l = Math.min(Math.floor(v), palette.length - 2), f = v - l
        const visible = clamp(Math.max(mix(T) / (970 - ROOM), mix(HEAT) / 3500))
        const weight = ageEmpty ? 0 : cut ? (['air', 'speed', 'vorticity'].includes(which) ? .32 + .68 * visible : visible) : 1
        for (let k = 0; k < 3; k++) {
          const sample = palette[l][k] * (1 - f) + palette[l + 1][k] * f
          pixels[p + k] = grid.solid[cell] ? 38 + k * 7 : (1 - weight) * (12 + k * 7) + weight * sample
        }
        pixels[p + 3] = grid.solid[cell] ? 254 : ageEmpty ? 79 : cut ? 87 + 168 * visible : 255
      }
    }
    const ctx = this.brush
    this.point.putImageData(frame, 0, 0)
    ctx.clearRect(0, 0, pw, ph)
    ctx.drawImage(this.raw, 0, 0, pw, ph)
    ctx.lineWidth = 1
    ctx.strokeStyle = 'rgba(162,219,237,.28)'
    ctx.beginPath()
    for (let x = 40; x < pw; x += 40) { ctx.moveTo(x, 0); ctx.lineTo(x, ph) }
    for (let y = 40; y < ph; y += 40) { ctx.moveTo(0, y); ctx.lineTo(pw, y) }
    ctx.stroke()
    ctx.strokeStyle = '#99dce6'
    ctx.lineWidth = 2
    ctx.strokeRect(1, 1, pw - 2, ph - 2)

    // In-plane velocity, one arrow every ten centimetres.
    ctx.strokeStyle = 'rgba(242,250,255,.92)'
    ctx.lineCap = 'round'
    ctx.lineWidth = 1.65
    ctx.beginPath()
    for (let x = 20; x < pw; x += 40) for (let y = 20; y < ph; y += 40) {
      const i = x / 400 / dx - .5, j = horizontal ? c : (ph - y) / 400 / dx - .5
      const k = horizontal ? y / 400 / dx - .5 : c
      interpolate(grid, field, i, j, k, this.velocity, 0, 3, U)
      const vx = this.velocity[0], vy = horizontal ? this.velocity[W - U] : -this.velocity[V - U]
      const m = Math.hypot(vx, vy)
      if (m < .05) continue
      const a = vx / m, b = vy / m, size = Math.min(14, 4 + m * 3.5)
      ctx.moveTo(x - a * size, y - b * size)
      ctx.lineTo(x + a * size, y + b * size)
      ctx.lineTo(x + a * (size - 4) + b * 3, y + b * (size - 4) - a * 3)
      ctx.moveTo(x + a * size, y + b * size)
      ctx.lineTo(x + a * (size - 4) - b * 3, y + b * (size - 4) + a * 3)
    }
    ctx.stroke()
    return true
  }
}
