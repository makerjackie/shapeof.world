import { TAU, wrap, type Complex } from './complex-mapping-model'

/** Geographic coordinates in radians, east and north positive. */
export const DEG = Math.PI / 180
export const CENTRAL = -60 * DEG
export const LAT_LIMIT = Math.atan(Math.sinh(Math.PI))
export const GREENLAND = { re: -40 * DEG, im: 72 * DEG }
export const BESIDE_AFRICA = { re: -24 * DEG, im: 0 }
export const GREENLAND_KM2 = 2166086
export const AFRICA_KM2 = 30370000

// The print encloses the same square of the Mercator plane as a world tile.
export function mercator({ re, im }: Complex) {
  return { re: wrap(re - CENTRAL, TAU) / Math.PI, im: Math.asinh(Math.tan(im)) / Math.PI }
}

export function geographic(x: number, y: number) {
  return { re: wrap(x * Math.PI + CENTRAL, TAU), im: Math.atan(Math.sinh(y * Math.PI)) }
}

/** Rotate the island on the sphere. Match the local east/north frame at each
 * centre, so a move is an isometry even at the ragged north coast. */
export function relocate(p: Complex, from: Complex, to: Complex): Complex {
  const c = Math.cos(p.im), z = Math.sin(p.im)
  const x = c * Math.cos(p.re - from.re), y = c * Math.sin(p.re - from.re)
  const tilt = to.im - from.im
  return {
    re: wrap(to.re + Math.atan2(y, x * Math.cos(tilt) - z * Math.sin(tilt)), TAU),
    im: Math.asin(Math.min(1, Math.max(-1, x * Math.sin(tilt) + z * Math.cos(tilt)))),
  }
}

/** Closed exterior rings. Units are thousandths of a degree from 74°W, 84°N. */
export function readCoast(buffer: ArrayBuffer) {
  const data = new DataView(buffer)
  let offset = 0
  const next = () => { const n = data.getUint16(offset, true); offset += 2; return n }
  const rings: Complex[][] = []
  while (offset < buffer.byteLength) {
    const count = next()
    const ring = Array.from({ length: count }, () => ({
      re: (next() / 1000 - 74) * DEG, im: (84 - next() / 1000) * DEG,
    }))
    rings.push(ring)
  }
  return rings
}

// The handles can move anywhere on the paper, keeping both poles out of the island.
export function islandAt(x: number, y: number) {
  const p = geographic(Math.max(-.8, Math.min(.8, x)), y)
  p.im = Math.min(GREENLAND.im, Math.max(-GREENLAND.im, p.im))
  return p
}

/** Crop to the North Atlantic for the hands-on comparison. */
export const COMPARE = { x: .20, y: .315, scale: 1.47 }
export function atlasPosition(p: Complex) {
  const m = mercator(p)
  return { re: (m.re - COMPARE.x) * COMPARE.scale, im: (m.im - COMPARE.y) * COMPARE.scale }
}
export function atAtlasPoint(p: Complex) {
  // Keep a grabbable part of the island on the sheet, even if the pointer leaves it.
  const x = Math.max(-.88, Math.min(.88, p.re)), y = Math.max(-.86, Math.min(.9, p.im))
  return islandAt(x / COMPARE.scale + COMPARE.x, y / COMPARE.scale + COMPARE.y)
}
