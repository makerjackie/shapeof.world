import { ease, mix, TAU, wrap, type Complex } from './complex-mapping-model'

/** Geographic coordinates in radians, east and north positive. */
export const DEG = Math.PI / 180
export const CUT_LONGITUDE = -169 * DEG
export const CENTRAL = CUT_LONGITUDE + Math.PI
export const LAT_LIMIT = Math.atan(Math.sinh(Math.PI))
export const GREENLAND = { re: -40 * DEG, im: 72 * DEG }
export const BESIDE_AFRICA = { re: -24 * DEG, im: 0 }
export const GREENLAND_KM2 = 2166086
export const AFRICA_KM2 = 30370000

// Look over Asia and the Pacific. As the hand descends, roll the same
// meridian to the front. Only after the cut turn the far side into view.
const START_LAT = 44 * DEG
const START_LON = 141 * DEG
export const GLOBE_RADIUS = .833
export const AXLE = -.257
export function globeView(cut: number, opening: number) {
  const turn = ease(opening / .43)
  const north = (1 - ease(cut / .50)) * (1 - turn)
  const tilt = START_LAT * north
  const gap = (CENTRAL + Math.PI - START_LON) * north + Math.PI * turn
  return {
    longitude: CENTRAL + Math.PI - gap,
    sinGap: Math.sin(gap), cosGap: Math.cos(gap),
    sinTilt: Math.sin(tilt), cosTilt: Math.cos(tilt),
  }
}

/** Project the cut and its southward tangent in the ball's own frame.
 * The inverse transform in atlas.glsl also places the dashed guide. */
export function bladeAt(cut: number, view = globeView(cut, 0)) {
  const { sinGap, cosGap, sinTilt, cosTilt } = view
  const r = Math.sin(cut * Math.PI), h = Math.cos(cut * Math.PI)
  const dx = h * sinGap, dy = -r * cosTilt - h * cosGap * sinTilt
  const speed = Math.hypot(dx, dy)
  return {
    x: r * sinGap, y: h * cosTilt - r * cosGap * sinTilt,
    dx: speed < 1e-8 ? 0 : dx / speed, dy: speed < 1e-8 ? -1 : dy / speed,
  }
}

/** Distance down the page from the north pole. The tip moves along a
 * foreshortened arc, so equal finger travel need not cut equal latitudes. */
export function bladeDrop(cut: number) {
  const { x, y } = bladeAt(cut)
  return GLOBE_RADIUS * ((Math.cos(START_LAT) - y) * Math.cos(AXLE) - x * Math.sin(AXLE))
}

export function advanceBlade(cut: number, drop: number, tolerance = 0) {
  if (drop <= 0) return cut
  const target = bladeDrop(cut) + drop
  if (target >= bladeDrop(1) - tolerance) return 1
  let lo = cut, hi = 1
  for (let i = 0; i < 18; i++) {
    const mid = (lo + hi) / 2
    if (bladeDrop(mid) < target) lo = mid
    else hi = mid
  }
  return mix(lo, hi, .5)
}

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
export const COMPARE = { x: mercator(BESIDE_AFRICA).re, y: .315, scale: 1.47 }
export function atlasPosition(p: Complex) {
  const m = mercator(p)
  return { re: (m.re - COMPARE.x) * COMPARE.scale, im: (m.im - COMPARE.y) * COMPARE.scale }
}
export function atAtlasPoint(p: Complex) {
  // Keep a grabbable part of the island on the sheet, even if the pointer leaves it.
  const x = Math.max(-.88, Math.min(.88, p.re)), y = Math.max(-.86, Math.min(.9, p.im))
  return islandAt(x / COMPARE.scale + COMPARE.x, y / COMPARE.scale + COMPARE.y)
}
