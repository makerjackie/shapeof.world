import { clamp, CLOUD, mix, NEAR, smooth, type Point } from './model'

export type SceneId = 'cloud' | 'air' | 'reach' | 'return'
export type Lens = {
  width: number
  height: number
  cx: number
  horizon: number
  ground: number
  v: number
  focal: number
  range: number
  skyScale: number
  skyBase: number
  zoom: number
  wide: number
}

/** A shifted, level lens keeps verticals parallel and the horizon out of the text.
 * The camera moves forward to see attachment. The upper kilometre is compressed
 * into the part of the sky left above the enlarged village. */
export function lens(width: number, height: number, wide: number, zoom: number): Lens {
  const portrait = width / height < 0.9 || (width <= 720 && height > 510)
  const low = !portrait && height <= 510
  const base = Math.min(height, width * (portrait ? 1.28 : 0.84))
  const cx = width * (portrait ? 0.505 : mix(mix(0.67, 0.652, wide), 0.612, zoom))
  const v = Math.min(base * mix(mix(0.008, 0.0064, wide), 0.0129, zoom), width * (portrait ? 0.0156 : 0.0096))
  const fraction = portrait ? mix(0.785, 0.763, wide) : low ? 0.745 : mix(0.744, 0.784, wide)
  const ground = height * mix(fraction, portrait ? 0.766 : 0.762, zoom)
  const eye = mix(4.9, 3.6, zoom)
  const horizon = ground - eye * v
  const range = mix(106, 67, zoom)
  const cloudHeight = portrait ? clamp((0.641 - 246 / height) / 1.26, 0.187, 0.258) : 0.373
  const skyScale = height * mix(mix(cloudHeight, 0.552, wide), 0.84, zoom)
  const top = portrait ? clamp((height < 720 ? 207 : 253) / height + 0.14, 0.392, 0.504) : 0.245
  const skyBase = height * mix(mix(portrait ? 0.641 : 0.55, top, wide), -0.04, zoom)
  return { width, height, cx, ground, v, horizon, range, focal: range * v, skyScale, skyBase, zoom, wide }
}

// Only the silhouette grows for legibility. Its physical height remains 1.72 m.
export const personScale = (l: Lens) => mix(1.15, clamp(18 / l.v, 1.26, 2.94), l.zoom)

export function project(l: Lens, p: Point, z = 0) {
  const s = l.focal / (l.range - z)
  return { x: l.cx + p.x * s, y: l.horizon + ((l.ground - l.horizon) * s) / l.v - p.y * s }
}

export function channel(l: Lens, p: Point) {
  const { width, height, cx, ground, v, zoom, skyBase } = l
  const upright = width / height < 0.9 || (width <= 720 && height > 510)
  // Keep the entire local discharge in frame, including a branch that
  // wanders beyond the tree and turns back. Never move a physical tip.
  const knee = 23 * v
  const space = p.x > 0 ? 0.941 * width - cx : cx - width * (upright ? 0.059 : 0.33)
  const slack = Math.max(1, space - knee)
  const frameX = (dx: number) =>
    Math.abs(dx) <= knee ? dx : Math.sign(dx) * (knee + slack * Math.tanh((Math.abs(dx) - knee) / slack))
  if (p.y <= 30) {
    const q = project(l, p)
    if (Math.abs(p.x) > 23) q.x = cx + frameX(p.x * v)
    return q
  }
  // Exactly match the tree and the rod through their full range of heights.
  // Change vertical scale continuously above them. In close-up let the top
  // leave the frame rather than bending a kilometre into a few pixels.
  const d = Math.min(p.y, NEAR) - 30,
    b = NEAR - 30
  // Frame the whole last hundred metres. Neither leader should disappear
  // above the title when we move forward to watch them meet.
  const top = upright ? Math.min(height * 0.424, height < 720 ? 210 : 265) : height * 0.115
  const span = Math.max(height * 0.075, ground - 30 * v - top)
  const heightAt = (meters: number) => {
    const t = meters / b
    return 30 * v + mix(8 * v * Math.log1p(meters / 8), span * t * (1 + 0.64 * (1 - t)), zoom)
  }
  const near = heightAt(b)
  const high = Math.max(0, p.y - NEAR)
  const dy = mix((ground - near - skyBase + 0.139 * height) / (CLOUD - NEAR), v * 0.57, zoom)
  const y = ground - heightAt(d) - high * dy
  const s = smooth(d / b)
  const farScale = mix(Math.min(width * 0.00079, height * 0.00062), v * 0.58, zoom)
  const dx = p.x * mix(v, farScale, s)
  const room = (p.x > 0 ? width - cx : upright ? cx : cx * 0.54) * 0.955
  const x = cx + mix(frameX(dx), room * Math.tanh(dx / room), s)
  return { x, y }
}
