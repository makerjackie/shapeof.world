import { describe, expect, it } from 'vitest'

import { COFFEE, HONEY, inCup, LAYOUTS, STROKE_SECONDS, strokeAt, viewOf, type Shot, type Spot } from './cup-model'

const PAGES = { desktop: [1440, 900], wide: [1920, 1080], phone: [390, 844], small: [360, 640], landscape: [844, 390], low: [667, 375], tablet: [820, 1180] } as const

/** Where a point of the table lands on the page, in px from the top left. */
function onPage(view: ReturnType<typeof viewOf>, height: number, { x, y }: Spot) {
  return { x: (x - view.left) * view.scale, y: height - (y - view.bottom) * view.scale }
}

describe('viewOf', () => {
  for (const [name, [w, h]] of Object.entries(PAGES)) for (const shot of ['both', 'coffee', 'play'] as Shot[]) {
    it(`never shows the edge of the picture on ${name}, ${shot}`, () => {
      const view = viewOf(w, h, shot), { box, over } = LAYOUTS[view.layout]
      expect(view.left).toBeGreaterThanOrEqual(box.x0 - 1e-6)
      expect(view.bottom).toBeGreaterThanOrEqual(box.y0 - 1e-6)
      expect(view.left + w / view.scale).toBeLessThanOrEqual(box.x1 + 1e-6)
      expect(view.bottom + h / view.scale).toBeLessThanOrEqual(box.y1 + over + 1e-6)
      // Only behind the header may the mirrored wood show.
      expect((view.bottom + h / view.scale - box.y1) * view.scale).toBeLessThan(76)
    })
    it(`keeps the liquid on the page, above the bar, on ${name}, ${shot}`, () => {
      const view = viewOf(w, h, shot), place = LAYOUTS[view.layout]
      for (const cup of shot === 'coffee' ? [place.coffee] : [place.coffee, place.honey]) {
        const at = onPage(view, h, cup)
        expect(at.x - view.scale).toBeGreaterThanOrEqual(0)
        expect(at.x + view.scale).toBeLessThanOrEqual(w)
        expect(at.y - view.scale).toBeGreaterThan(40)
        expect(at.y + view.scale).toBeLessThan(h - (h < 510 ? 44 : 76))
        // On upright pages the words stand above the cups.
        if (view.layout === 'tall') expect(at.y - 1.2 * view.scale).toBeGreaterThan(h < 700 ? 214 : 196)
      }
    })
  }

  it('stacks the cups on upright phones and leans in over the coffee', () => {
    expect(viewOf(390, 844, 'both').layout).toBe('tall')
    expect(viewOf(1440, 900, 'both').layout).toBe('wide')
    expect(viewOf(390, 844, 'coffee').scale).toBeGreaterThan(viewOf(390, 844, 'both').scale * 1.2)
    expect(viewOf(1440, 900, 'coffee').scale).toBeGreaterThan(viewOf(1440, 900, 'both').scale * 1.2)
  })
})

describe('the table', () => {
  it('leaves room between the cups, and lays the spoons beside them', () => {
    for (const { coffee, honey, rest } of Object.values(LAYOUTS)) {
      const rim = 1.17
      expect(Math.hypot(coffee.x - honey.x, coffee.y - honey.y)).toBeGreaterThan(2 * rim)
      for (const spoon of rest) for (const cup of [coffee, honey]) expect(Math.hypot(spoon.x - cup.x, spoon.y - cup.y)).toBeGreaterThan(rim)
    }
  })
})

describe('strokeAt', () => {
  it('stays inside the cup for every demo stroke', () => {
    for (const stroke of ['stir', 'push'] as const) for (let t = 0; t <= STROKE_SECONDS[stroke]; t += 0.05) {
      const at = strokeAt(stroke, t)
      expect(at).not.toBeNull()
      expect(inCup(at!, 0.1)).toBe(true)
    }
  })
  it('lifts the spoon out when the stroke is over', () => {
    expect(strokeAt('stir', STROKE_SECONDS.stir + 0.01)).toBeNull()
    expect(strokeAt('push', -0.01)).toBeNull()
  })
  it('pushes left to right, and stirs two laps clockwise', () => {
    expect(strokeAt('push', STROKE_SECONDS.push)!.x).toBeGreaterThan(strokeAt('push', 0)!.x)
    let turned = 0, before = strokeAt('stir', 0)!
    for (let t = 0.02; t <= STROKE_SECONDS.stir; t += 0.02) {
      const at = strokeAt('stir', t)!
      turned += Math.atan2(before.x * at.y - before.y * at.x, before.x * at.x + before.y * at.y)
      before = at
    }
    expect(turned / (2 * Math.PI)).toBeCloseTo(-2, 0)
  })
})

it('honey loses its speed much sooner than coffee', () => {
  expect(HONEY / COFFEE).toBeGreaterThan(10)
})
