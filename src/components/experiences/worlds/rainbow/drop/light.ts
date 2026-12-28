/**
 * Sunlight inside the big drop, as thin strands ready to be drawn. Every strand is traced by `rainbow-optics.ts`:
 * the same bends, bounces and angles that paint the bows in the sky. A thick beam is many strands side by side, once
 * for each colour, so white light is white only where all colours still lie on top of each other.
 *
 * Two things are changed so that they can be seen, and SOURCE.md and the world's notes say so: the spread of
 * the colours is widened, and light that has bounced is drawn brighter than the few per cent that is left of it.
 */
import { cieMatch, exitDirection, rainbowAngleDeg, traceDropRay, waterRefractiveIndex, xyzToLinearRgb } from '../rainbow-optics'

export type Order = 1 | 2
export type Point = [number, number]

const MIDDLE = waterRefractiveIndex(550)
/** How many times wider than in water the colours part in this drawing. The middle of the spectrum is where it really is. */
export const WIDENED = 4
export const shownIndex = (nm: number) => MIDDLE + (waterRefractiveIndex(nm) - MIDDLE) * WIDENED

/** Where the bright edge is for the middle of the spectrum, and where the light has to enter for it. */
export const EDGE: Record<Order, { deg: number; impact: number }> = {
  1: { deg: rainbowAngleDeg(MIDDLE, 1), impact: Math.sin(Math.acos(Math.sqrt((MIDDLE * MIDDLE - 1) / 3))) },
  2: { deg: rainbowAngleDeg(MIDDLE, 2), impact: Math.sin(Math.acos(Math.sqrt((MIDDLE * MIDDLE - 1) / 8))) },
}

/** The angle between the light that leaves and the way back to the Sun, at its real value. */
export const leaves = (impact: number, order: Order) => traceDropRay(impact, MIDDLE, order).scatterDeg

/** Light for one bounce comes in above the middle and light for two below it, so that both leave towards the same eye. */
export const side = (order: Order) => (order === 1 ? 1 : -1)

/** The strand in the middle of a beam: where it comes in, bounces and leaves, and which way it goes then. */
export function middle(impact: number, order: Order): { path: Point[]; out: Point } {
  const ray = traceDropRay(side(order) * impact, MIDDLE, order)
  return { path: ray.path, out: exitDirection(ray) }
}
/** Which way one colour leaves, as it is drawn. */
export function outOf(impact: number, order: Order, nm: number): { from: Point; out: Point } {
  const ray = traceDropRay(side(order) * impact, shownIndex(nm), order)
  return { from: ray.path[ray.path.length - 1], out: exitDirection(ray) }
}

/** Colours of the spectrum in linear light. Together they are white. */
export function palette(count: number) {
  const inks = Array.from({ length: count }, (_, i) => {
    const nm = 405 + (i + .5) / count * 275
    const [x, y, z] = cieMatch(nm)
    return { nm, rgb: xyzToLinearRgb(x, y, z) }
  })
  const sum = [0, 1, 2].map(k => inks.reduce((all, ink) => all + ink.rgb[k], 0))
  return inks.map(({ nm, rgb }) => ({ nm, rgb: rgb.map((v, k) => v / sum[k]) as [number, number, number] }))
}

export type Beam = { order: Order; impact: number; gain: number }
export type Light = {
  beams: Beam[]
  /** Thin rays at even steps from the middle to the edge, and how bright each one is. Where they crowd together the drop is bright. */
  face?: { order: Order; level: Float32Array; gain: number }
}
/** Numbers for one strand: a.xy b.xy, way travelled at a and b, brightness at a and b, r g b, half-width at a and b. */
export const STRAND = 13
/** Half the thickness of a beam, in drop radii. */
export const HALF = .055
/** Where the light comes from, and how far it is followed after it leaves. */
export const COMES = 4.4, GOES = 4.6
export const FACE = 24
export const faceImpact = (i: number) => .012 + (i + .5) / FACE * .972
/** Half the thickness of one thin ray, in drop radii. */
const THIN = .0062

/** Brightness after each bounce, as drawn. A real drop keeps about a twentieth. */
const KEPT = [1, .8, .52]

export function strands({ beams, face }: Light, fine = true): Float32Array {
  const out: number[] = []
  const add = (a: Point, b: Point, sa: number, sb: number, ga: number, gb: number, ink: readonly number[], wa: number, wb: number) => {
    out.push(a[0], a[1], b[0], b[1], sa, sb, ga, gb, ink[0], ink[1], ink[2], wa, wb)
  }
  const bundle = (order: Order, heights: number[], weights: number[], step: number, colours: number) => {
    const width = Math.max(step * .8, .011), share = step / (Math.sqrt(2 * Math.PI) * width)
    heights.forEach((b, i) => {
      if (weights[i] <= .002) return
      const at = traceDropRay(side(order) * b, MIDDLE, 0).path[0]
      add([-COMES, side(order) * b], at, 0, COMES + at[0], share * weights[i] * .62, share * weights[i] * .8, [1, .985, .95], width, width)
    })
    for (const [c, { nm, rgb }] of palette(colours).entries()) {
      const index = shownIndex(nm)
      // Each colour starts a little beside the last, so that far apart strands do not line up into stripes.
      const beside = step * ((c * .618) % 1 - .5)
      const rays = heights.map(b => traceDropRay(side(order) * Math.min(.996, Math.max(.002, b + beside)), index, order))
      const ends = rays.map(ray => {
        const last = ray.path[ray.path.length - 1], way = exitDirection(ray)
        return [last[0] + way[0] * GOES, last[1] + way[1] * GOES, way[0], way[1]]
      })
      rays.forEach((ray, i) => {
        const level = share * weights[i]
        if (weights[i] <= .002) return
        let s = COMES + ray.path[0][0]
        for (let hit = 0; hit <= order; hit++) {
          const a = ray.path[hit], b = ray.path[hit + 1], long = Math.hypot(b[0] - a[0], b[1] - a[1])
          add(a, b, s, s + long, level * KEPT[hit], level * KEPT[hit], rgb, width, width)
          s += long
          if (hit < order) {
            // Most of the light does not bounce. It goes straight out through the back.
            const lost = exitDirection(traceDropRay(ray.impact, index, hit))
            add(b, [b[0] + lost[0] * .85, b[1] + lost[1] * .85], s, s + .85, level * KEPT[hit] * .5, 0, rgb, width, width * 1.5)
          }
        }
        // Neighbours that drift apart share their light over the room between them.
        const gap = (j: number) => ends[j] ? Math.abs((ends[j][0] - ends[i][0]) * ends[i][3] - (ends[j][1] - ends[i][1]) * ends[i][2]) : 0
        const wide = Math.min(.4, Math.max(width, Math.max(gap(i - 1), gap(i + 1)) * .95))
        const last = ray.path[ray.path.length - 1]
        add(last, [ends[i][0], ends[i][1]], s, s + GOES, level * KEPT[order], level * KEPT[order] * width / wide * .8, rgb, width, wide)
      })
    }
  }
  const count = fine ? 15 : 7
  for (const { order, impact, gain } of beams) {
    if (gain <= .002) continue
    const step = 2 * HALF / (count - 1)
    const heights = Array.from({ length: count }, (_, j) => impact - HALF + j * step)
    const inside = heights.filter(b => b > .004 && b < .994)
    bundle(order, inside, inside.map(b => gain * Math.min(1, 1.25 - ((b - impact) / HALF) ** 4)), step, fine ? 24 : 9)
  }
  if (face && face.gain > .002) {
    const inks = palette(fine ? 14 : 7)
    for (let i = 0; i < FACE; i++) {
      const level = face.level[i] * face.gain, height = side(face.order) * faceImpact(i)
      if (level <= .002) continue
      const at = traceDropRay(height, MIDDLE, 0).path[0]
      add([-COMES, height], at, 0, COMES + at[0], level * .7, level * .9, [1, .985, .95], THIN, THIN)
      const rays = inks.map(({ nm }) => traceDropRay(height, shownIndex(nm), face.order))
      const ends = rays.map(ray => {
        const last = ray.path[ray.path.length - 1], way = exitDirection(ray)
        return [last[0] + way[0] * GOES, last[1] + way[1] * GOES]
      })
      rays.forEach((ray, c) => {
        let s = COMES + ray.path[0][0]
        for (let hit = 0; hit <= face.order; hit++) {
          const a = ray.path[hit], b = ray.path[hit + 1], long = Math.hypot(b[0] - a[0], b[1] - a[1])
          add(a, b, s, s + long, level * KEPT[hit], level * KEPT[hit], inks[c].rgb, THIN, THIN)
          s += long
        }
        // The colours of one ray stay joined while they part.
        const next = ends[c + 1] ?? ends[c - 1], wide = Math.max(THIN * 1.6, Math.hypot(next[0] - ends[c][0], next[1] - ends[c][1]) * .6)
        add(ray.path[ray.path.length - 1], [ends[c][0], ends[c][1]], s, s + GOES, level * KEPT[face.order], level * KEPT[face.order] * THIN / wide * .8, inks[c].rgb, THIN, wide)
      })
    }
  }
  return Float32Array.from(out)
}
