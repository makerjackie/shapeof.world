import { clamp, ease, lerp } from './model'

export const moonKm = 384400,
  webbKm = 1500000
export const portrait = (w: number, h: number) => (w <= 720 && h >= 511) || w / h <= 0.9
export type XY = { x: number; y: number }

/** Sky-plane coordinates of the final picture. Centres are at scale.
 * The bodies themselves are enlarged for visibility. The camera tracks Webb. */
export function distances(w: number, h: number, pull = 1) {
  const phone = portrait(w, h)
  const start = { x: w * (phone ? 0.5 : 0.627), y: h * (phone ? 0.511 : 0.468) }
  const end = { x: w * (phone ? 0.697 : 0.835), y: h * (phone ? 0.424 + 0.035 * (1 - ease(622, 827, h)) : 0.491) }
  const home = { x: w * (phone ? 0.261 : 0.156), y: h * (phone ? 0.719 : 0.585) }
  const x = lerp(start.x, end.x, pull),
    y = lerp(start.y, end.y, pull)
  const factor = 1 + 3.45 * (1 - pull) ** 2
  const pointAt = (km: number) => ({
    x: x + (home.x - end.x) * (1 - km / webbKm) * factor,
    y: y + (home.y - end.y) * (1 - km / webbKm) * factor,
  })
  return {
    webb: { x, y },
    earth: pointAt(0),
    moon: pointAt(moonKm),
    radius: Math.min(w * 0.084, h * 0.137) * (phone ? 1.31 : 1) * factor,
    span: Math.min(w * (phone ? 0.405 : 0.217), h * 0.38),
  }
}

// Coordinates in the ESA publication JPEG, identified in the NIRSpec
// locator(s). The crop is taken before reducing the photograph to 75%.
export const galaxy = { x: (915 - 64) / 2440, y: (2131.5 - 1040) / 2080 }
export function fieldFrame(w: number, h: number, t: number) {
  const phone = portrait(w, h)
  const zoom = ease(0, 0.37, t)
  // Follow the galaxy into the magnified view, then make room for the
  // incoming light to cross the field and land on the telescope.
  const drift = ease(0.145, 0.389, t)
  const x = w * lerp(lerp(phone ? 0.46 : 0.569, phone ? 0.5 : 0.61, zoom), 0.863, drift)
  const y = h * lerp(lerp(phone ? 0.471 : 0.49, phone ? 0.425 : 0.455, zoom), phone ? 0.562 : 0.511, drift)
  const width = Math.max(h * 1.254, w * 0.82) * Math.pow(4.6, zoom)
  const height = (width * 2080) / 2440
  return { x, y, left: x - width * galaxy.x, top: y - height * galaxy.y, width, height }
}

export function comparison(w: number, h: number, t: number) {
  const phone = portrait(w, h)
  const left = phone ? 0 : w * 0.18,
    right = w
  const top = phone ? h * 0.14 + 48 * (1 - ease(640, 834, h)) : 0,
    bottom = phone ? h * 0.842 : h
  const width = Math.max(right - left, ((bottom - top) * 1520) / 1160)
  const height = (width * 1160) / 1520
  const edge = phone ? 26 : 35
  const travel = right - left
  const divider = right - clamp(t) * travel
  return {
    left: (left + right - width) / 2,
    top: top - (height - (bottom - top)) * 0.26,
    width,
    height,
    x: clamp(divider, left + edge, right - edge),
    y: h * (phone ? 0.485 : 0.501),
    travel,
    divider,
  }
}
