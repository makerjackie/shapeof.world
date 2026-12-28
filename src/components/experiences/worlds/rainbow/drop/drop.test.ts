import { describe, expect, it } from 'vitest'

import { buildRainbowProfile, rainbowAngleDeg, waterRefractiveIndex } from '../rainbow-optics'
import { buildCamera, EYE_HEIGHT_M } from '../rainbow-scene'
import { COMES, EDGE, FACE, faceImpact, leaves, middle, outOf, palette, shownIndex, STRAND, strands, WIDENED } from './light'
import { dragAcross, dropPlace, lightWay, toPage } from './place'
import { Painted, pageAt, sends, spotAt } from './probe'

/** Degrees between the light that leaves and the way back to the Sun. */
const angle = ([x, y]: [number, number]) => Math.acos(-x / Math.hypot(x, y)) * 180 / Math.PI

describe('light in the big drop', () => {
  it('shows the middle of the spectrum at its real angles', () => {
    expect(shownIndex(550)).toBe(waterRefractiveIndex(550))
    expect(EDGE[1].deg).toBeCloseTo(42.0, 0)
    expect(EDGE[2].deg).toBeCloseTo(51, 0)
    expect(angle(middle(EDGE[1].impact, 1).out)).toBeCloseTo(EDGE[1].deg, 6)
    expect(angle(middle(EDGE[2].impact, 2).out)).toBeCloseTo(EDGE[2].deg, 6)
  })

  it('turns back at the edge: never past 42° after one bounce, never under 51° after two', () => {
    for (let b = .03; b < .985; b += .005) {
      expect(leaves(b, 1)).toBeLessThanOrEqual(EDGE[1].deg + 1e-9)
      if (b > .6) expect(leaves(b, 2)).toBeGreaterThanOrEqual(EDGE[2].deg - 1e-9)
    }
    expect(leaves(.5, 1)).toBeLessThan(leaves(.7, 1))
    expect(leaves(.985, 1)).toBeLessThan(leaves(.9, 1))
  })

  it('sends both bows down towards the same eye, with their colours the other way round', () => {
    for (const order of [1, 2] as const) {
      const { out } = middle(EDGE[order].impact, order)
      expect(out[0]).toBeLessThan(0)
      expect(out[1]).toBeLessThan(0)
    }
    const red = (order: 1 | 2) => angle(outOf(EDGE[order].impact, order, 640).out), violet = (order: 1 | 2) => angle(outOf(EDGE[order].impact, order, 425).out)
    expect(red(1)).toBeGreaterThan(violet(1))
    expect(red(2)).toBeLessThan(violet(2))
  })

  it('widens the colours by the amount the page names', () => {
    const real = rainbowAngleDeg(waterRefractiveIndex(640), 1) - rainbowAngleDeg(waterRefractiveIndex(425), 1)
    const drawn = rainbowAngleDeg(shownIndex(640), 1) - rainbowAngleDeg(shownIndex(425), 1)
    expect(drawn / real).toBeCloseTo(WIDENED, 0)
  })

  it('starts from white light: all colours together have no tint', () => {
    for (const count of [9, 12, 24]) {
      const sum = palette(count).reduce((all, { rgb }) => all.map((v, k) => v + rgb[k]), [0, 0, 0])
      for (const v of sum) expect(v).toBeCloseTo(1, 9)
    }
  })

  it('draws finite strands whose path only goes forward', () => {
    const face = new Float32Array(FACE).fill(1)
    const data = strands({ beams: [{ order: 1, impact: .97, gain: 1 }, { order: 2, impact: .03, gain: .5 }], face: { order: 1, level: face, gain: 1 } })
    expect(data.length % STRAND).toBe(0)
    expect(data.length / STRAND).toBeLessThan(6000)
    expect(data.every(Number.isFinite)).toBe(true)
    for (let i = 0; i < data.length; i += STRAND) {
      expect(data[i + 5]).toBeGreaterThan(data[i + 4])
      expect(data[i + 11]).toBeGreaterThan(0)
      expect(data[i + 12]).toBeGreaterThan(0)
    }
    expect(data[0]).toBeCloseTo(-COMES, 5)
    expect(strands({ beams: [] }).length).toBe(0)
    expect(faceImpact(0)).toBeGreaterThan(0)
    expect(faceImpact(FACE - 1)).toBeLessThan(1)
  })
})

describe('where the drop is on the page', () => {
  it('fits every screen, with the Sun to the right and the light leaving to the right', () => {
    for (const [width, height] of [[1440, 900], [390, 844], [360, 640], [667, 375], [1024, 768]]) {
      const place = dropPlace(width, height)
      expect(place.cx - place.radius).toBeGreaterThan(8)
      expect(place.cx + place.radius).toBeLessThan(width)
      expect(place.radius * 2).toBeGreaterThan(Math.min(width, height) * .5)
      const { path, out } = middle(EDGE[1].impact, 1), from = path[path.length - 1]
      const a = toPage(place, from), b = toPage(place, [from[0] + out[0], from[1] + out[1]])
      expect(b[0]).toBeGreaterThan(a[0])
      expect(b[1]).toBeGreaterThan(a[1])
      // 42° from the way back to the Sun, whatever the size of the page.
      const [ax, ay] = lightWay(place.sun), long = Math.hypot(b[0] - a[0], b[1] - a[1])
      expect(Math.acos(((b[0] - a[0]) * -ax + (b[1] - a[1]) * ay) / long) * 180 / Math.PI).toBeCloseTo(EDGE[1].deg, 5)
    }
  })

  it('follows a drag across the beam and ignores one along it', () => {
    const place = { radius: 200, sun: 12 }, [ax, ay] = lightWay(12)
    expect(dragAcross(place, ax * 50, -ay * 50)).toBeCloseTo(0, 9)
    expect(dragAcross(place, 0, -100)).toBeGreaterThan(.45)
  })
})

describe('a drop carried across the sky', () => {
  const camera = buildCamera({ eye: [0, EYE_HEIGHT_M, 0], orbit: 1, sunElevationDeg: 12, width: 1440, height: 900 })
  const profile = buildRainbowProfile({ dropRadiusMm: .5, orders: [1, 2] })

  it('finds its angle from the page and back', () => {
    for (const spot of [{ deg: 24, round: 0 }, { deg: 42, round: 35 }, { deg: 51, round: -50 }]) {
      const at = pageAt(camera, 12, spot)!, back = spotAt(camera, 12, at[0], at[1])
      expect(back.deg).toBeCloseTo(spot.deg, 6)
      expect(back.round).toBeCloseTo(spot.round, 6)
    }
  })

  it('sends one colour at a time: blue under red at 42°, hardly anything between the bows, red under blue at 51°', () => {
    const hue = (deg: number) => { const { rgb } = sends(profile, deg); return rgb[0] - rgb[2] }
    expect(hue(42.4)).toBeGreaterThan(60)
    expect(hue(40.4)).toBeLessThan(hue(42.4))
    expect(sends(profile, 46.5).level).toBeLessThan(sends(profile, 42).level * .4)
    expect(hue(50.4)).toBeGreaterThan(hue(53))
  })

  it('keeps the way it went, and only that', () => {
    const painted = new Painted()
    painted.fit(1440, 900)
    painted.stroke(.2, .5, .6, .5, .04)
    const at = (x: number, y: number) => painted.data[Math.floor(y * painted.height) * painted.width + Math.floor(x * painted.width)]
    expect(at(.4, .5)).toBe(255)
    expect(at(.4, .8)).toBe(0)
    expect(at(.8, .5)).toBe(0)
    painted.clear()
    expect(at(.4, .5)).toBe(0)
  })
})
