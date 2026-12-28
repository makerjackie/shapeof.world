import type { CupFrame, LabFrame } from '../frame'

export type Pen = CanvasRenderingContext2D
export type Paint = string | CanvasGradient
type Stops = readonly (readonly [number, string])[]

export const tau = 2 * Math.PI
export const clamp = (x: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x))
export const mix = (a: number, b: number, u: number) => a + (b - a) * u
export function smooth(a: number, b: number, x: number) {
  const u = clamp((x - a) / (b - a))
  return u * u * (3 - 2 * u)
}
export function noise(i: number) {
  let k = Math.imul(i ^ (i >>> 16), 0x7feb352d)
  k = Math.imul(k ^ (k >>> 15), 0x846ca68b)
  return ((k ^ (k >>> 16)) >>> 0) / 4294967296
}

function colors(g: CanvasGradient, stops: Stops) {
  for (const [s, color] of stops) g.addColorStop(s, color)
  return g
}
export function ramp(p: Pen, x: number, y: number, u: number, v: number, stops: Stops) {
  return colors(p.createLinearGradient(x, y, u, v), stops)
}
export const across = (p: Pen, x: number, u: number, stops: Stops) => ramp(p, x, 0, u, 0, stops)
export const down = (p: Pen, y: number, v: number, stops: Stops) => ramp(p, 0, y, 0, v, stops)
export function rect(p: Pen, x: number, y: number, w: number, h: number, fill: Paint) {
  p.fillStyle = fill
  p.fillRect(x, y, w, h)
}
export function stroke(p: Pen, color: Paint, weight: number) {
  p.strokeStyle = color
  p.lineWidth = weight
  p.stroke()
}
export function oval(
  p: Pen, x: number, y: number, rx: number, ry: number,
  fill: Paint | null, edge?: Paint, weight = 1,
) {
  p.beginPath()
  p.ellipse(x, y, rx, ry, 0, 0, tau)
  if (fill) {
    p.fillStyle = fill
    p.fill()
  }
  if (edge) stroke(p, edge, weight)
}
export function glow(
  p: Pen, x: number, y: number, rx: number, ry: number, color: string, soft = 0.6, spin = 0,
) {
  if (rx <= 0 || ry <= 0) return
  p.save()
  p.translate(x, y)
  if (spin) p.rotate(spin)
  p.scale(rx, ry)
  const g = p.createRadialGradient(0, 0, 0, 0, 0, 1)
  g.addColorStop(0, color)
  const alpha = parseInt(color.slice(7) || 'ff', 16)
  g.addColorStop(soft, color.slice(0, 7) + Math.round(alpha * .26).toString(16).padStart(2, '0'))
  g.addColorStop(1, color.slice(0, 7) + '00')
  rect(p, -1, -1, 2, 2, g)
  p.restore()
}

/** All vessel-local paths use 1,000 units per outside diameter and y=0 at table contact. */
export interface View {
  cup: CupFrame
  h: number
  y: number
  t: number
  low: boolean
  quiet: boolean
}
export function view(cup: CupFrame, frame: LabFrame): View {
  const k = 1000 / cup.width
  return {
    cup, h: cup.height * k, y: (cup.surface - cup.bottom) * k,
    t: frame.reduced ? 0 : cup.time, low: frame.quality === 'low', quiet: frame.reduced,
  }
}

/** One mutable backing store per optical layer, rebuilt only on a geometry change. */
export class Layer {
  private image?: HTMLCanvasElement
  private key = ''
  paint(key: string, width: number, height: number, render: (p: Pen) => void) {
    const image = this.image ??= document.createElement('canvas')
    if (key !== this.key || image.width !== width || image.height !== height) {
      image.width = width
      image.height = height
      const p = image.getContext('2d')
      if (p) {
        p.save()
        render(p)
        p.restore()
        this.key = key
      }
    }
    return image
  }
  dispose() {
    if (this.image) this.image.width = this.image.height = 1
    this.image = undefined
    this.key = ''
  }
}
