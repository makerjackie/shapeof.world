import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  advanceBlade, AFRICA_KM2, atlasPosition, atAtlasPoint, BESIDE_AFRICA, bladeAt, bladeDrop,
  CENTRAL, CUT_LONGITUDE, DEG, geographic, globeView, GREENLAND,
  GREENLAND_KM2, LAT_LIMIT, mercator, readCoast, relocate,
} from './atlas-model'
import { TAU, wrap, type Complex } from './complex-mapping-model'

const bytes = readFileSync(new URL('./art/greenland.bin', import.meta.url))
const coast = readCoast(Uint8Array.from(bytes).buffer)
const atEquator = coast.map(ring => ring.map(p => relocate(p, GREENLAND, BESIDE_AFRICA)))

function unit({ re, im }: Complex) {
  return [Math.cos(re) * Math.cos(im), Math.sin(re) * Math.cos(im), Math.sin(im)]
}
const dot = (u: number[], v: number[]) => u[0]*v[0] + u[1]*v[1] + u[2]*v[2]

// Sum signed solid angles of triangles, independently of the Mercator shader.
// The last vertex of each island connects back to the first.
function solidAngle(rings: Complex[][]) {
  let area = 0
  for (const ring of rings) {
    const [a, ...points] = ring.map(unit)
    let sum = 0
    for (let j = 1; j < points.length; j++) {
      const b = points[j-1], c = points[j]
      const cross = [b[1]*c[2]-b[2]*c[1], b[2]*c[0]-b[0]*c[2], b[0]*c[1]-b[1]*c[0]]
      sum += 2 * Math.atan2(dot(a, cross), 1 + dot(a,b) + dot(b,c) + dot(c,a))
    }
    area += Math.abs(sum)
  }
  return area
}

function printedArea(rings: Complex[][]) {
  return rings.reduce((sum, ring) => {
    const points = ring.map(mercator)
    const twice = points.reduce((a, p, i) => {
      const next = points[(i+1) % points.length]
      return a + p.re * next.im - p.im * next.re
    }, 0)
    return sum + Math.abs(twice) * Math.PI ** 2 / 2
  }, 0)
}

describe('a world sheet on a spherical globe', () => {
  it('joins at the Bering Strait cut on 169°W and opens around 11°E', () => {
    expect(CUT_LONGITUDE / DEG).toBeCloseTo(-169, 11)
    expect(CENTRAL / DEG).toBeCloseTo(11, 11)
    expect(globeView(1, 1).longitude).toBeCloseTo(CENTRAL, 13)
    expect(atlasPosition(BESIDE_AFRICA).re).toBeCloseTo(0, 13)
    expect(LAT_LIMIT / DEG).toBeCloseTo(85.05112878, 8)
    for (const sign of [1,-1]) {
      const corner = geographic(sign, sign)
      expect(corner.im).toBeCloseTo(sign * LAT_LIMIT, 14)
      expect(wrap(corner.re - CUT_LONGITUDE, TAU)).toBeCloseTo(0, 13)
      expect(mercator(corner).im).toBeCloseTo(sign, 13)
    }
  })

  it('keeps 73°E through 135°E together on the right, with no cut across China', () => {
    const view = globeView(0, 0)
    for (const latitude of [18, 35, 54]) {
      const im = latitude * DEG
      const x = (lon: number) => mercator({ re: lon * DEG, im }).re
      expect(x(73)).toBeGreaterThan(0)
      for (let lon = 73; lon <= 135; lon++) {
        expect(x(lon) - x(73)).toBeCloseTo((lon - 73) / 180, 13)
        // The same band of mainland must also face the viewer before cutting.
        const front = Math.cos(im) * Math.cos(lon * DEG - view.longitude) * view.cosTilt
          + Math.sin(im) * view.sinTilt
        expect(front).toBeGreaterThan(0)
      }
      expect(x(-179) - x(179)).toBeCloseTo(2 / 180, 13)
    }
  })

  it('keeps the blade on the front of the Pacific meridian from pole to pole', () => {
    for (let i = 1; i < 100; i++) {
      const cut = i / 100
      const v = globeView(cut, 0)
      const { x, y, dx, dy } = bladeAt(cut, v)
      // Undo the orthographic projection just as the shader reads the relief.
      const z = Math.sqrt(1 - x*x - y*y)
      const forward = z * v.cosTilt - y * v.sinTilt
      const lon = v.longitude + Math.atan2(x, forward)
      expect(wrap(lon - CUT_LONGITUDE, TAU)).toBeCloseTo(0, 12)
      expect(x * v.cosGap - forward * v.sinGap).toBeCloseTo(0, 12)
      expect(y * v.cosTilt + z * v.sinTilt).toBeCloseTo(Math.cos(cut * Math.PI), 12)
      expect(Math.hypot(dx, dy)).toBeCloseTo(1, 13)
    }
    expect(bladeAt(.5).x).toBeCloseTo(0, 13)
    expect(bladeAt(.5).y).toBeCloseTo(0, 13)
  })

  it('follows the finger without a backward slip, also when resuming midway', () => {
    let last = 0
    for (let i = 1; i <= 500; i++) {
      const cut = i / 500, drop = bladeDrop(cut)
      expect(drop).toBeGreaterThan(last)
      expect(advanceBlade(0, drop)).toBeCloseTo(cut, 5)
      expect(advanceBlade(cut / 2, drop - bladeDrop(cut / 2))).toBeCloseTo(cut, 5)
      last = drop
    }
    expect(advanceBlade(.3, -.2)).toBe(.3)
    expect(advanceBlade(.3, 2)).toBe(1)
    for (const radius of [116, 167, 311]) {
      const travel = bladeDrop(1) - bladeDrop(.5)
      expect(advanceBlade(.5, travel - 1/radius, 1.5/radius)).toBe(1)
      expect(advanceBlade(.5, travel - 2/radius, 1.5/radius)).toBeLessThan(1)
    }
  })

  it('inverts the projection and the paper crop, including the date line', () => {
    for (let lat = -85; lat <= 85; lat += 5) {
      for (let lon = -180; lon <= 180; lon += 20) {
        const ll = { re: lon*DEG, im: lat*DEG }
        const p = mercator(ll), back = geographic(p.re, p.im)
        expect(wrap(back.re - ll.re, TAU)).toBeCloseTo(0, 13)
        expect(back.im).toBeCloseTo(ll.im, 13)
      }
    }
    for (const ll of [GREENLAND, BESIDE_AFRICA]) {
      const returned = atAtlasPoint(atlasPosition(ll))
      expect(returned.re).toBeCloseTo(ll.re, 13)
      expect(returned.im).toBeCloseTo(ll.im, 13)
    }
  })

  it('gives equal local scale in perpendicular directions, but multiplies area by sec²(latitude)', () => {
    for (const lat of [-80, -45, 0, 23, 60, 72, 84]) {
      const phi = lat * DEG, cos = Math.cos(phi), delta = 1e-6
      const tangent = (u: number, v: number) => {
        const points = [-delta,delta].map(t => mercator({ re: .2 + u*t/cos, im: phi + v*t }))
        return [(points[1].re-points[0].re), (points[1].im-points[0].im)].map(x => x*Math.PI/(2*delta))
      }
      const [a,b] = tangent(.6,.8), [c,d] = tangent(-.8,.6)
      expect(a*c+b*d).toBeCloseTo(0, 6)
      expect(Math.hypot(a,b)).toBeCloseTo(1/cos, 7)
      expect(Math.hypot(c,d)).toBeCloseTo(1/cos, 7)
      expect(a*d-b*c).toBeCloseTo(1/(cos*cos), 6)
    }
  })

  it('rotates the actual coastline without stretching it or losing its islands', () => {
    expect(coast).toHaveLength(17)
    let worst = 0
    for (let i = 0; i < coast.length; i++) {
      coast[i].forEach((p,j) => {
        const q = relocate(atEquator[i][j], BESIDE_AFRICA, GREENLAND)
        worst = Math.max(worst, Math.hypot(q.re - p.re, q.im - p.im))
        const texture = relocate(p, GREENLAND, { re: 0, im: 0 })
        // No coast can touch the .32 × .52 radian mask boundary.
        expect(Math.abs(texture.re)).toBeLessThan(.16)
        expect(Math.abs(texture.im)).toBeLessThan(.26)
      })
    }
    expect(worst).toBeLessThan(1e-13)
    expect(solidAngle(atEquator)).toBeCloseTo(solidAngle(coast), 12)
  })

  it('uses published areas for the comparison and measures the display distortion separately', () => {
    expect(GREENLAND_KM2).toBe(2_166_086)
    expect(AFRICA_KM2 / GREENLAND_KM2).toBeCloseTo(14.02068, 5)
    const area = solidAngle(coast)
    const approximateKm2 = area * 6371.0084 ** 2
    // A generalized 1:50m coastline on a sphere is not a cadastral survey.
    expect(Math.abs(approximateKm2 / GREENLAND_KM2 - 1)).toBeLessThan(.02)
    expect(printedArea(coast) / area).toBeCloseTo(16.39013, 4)
    expect(printedArea(atEquator) / area).toBeCloseTo(1.010227, 5)
  })
})
