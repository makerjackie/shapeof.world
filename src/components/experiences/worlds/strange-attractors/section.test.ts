import { describe, expect, it } from 'vitest'
import { CLASSIC, rk4, velocity, type Point } from './model'
import { advance, BOTTOM, measureSplits, resolveSection, sectionX, TOP } from './section'
import { enlargement, fieldOfView, focusPoint, scan, WIDTH } from './loupe'
import { arrange, lens, project } from './optics'
import { heightAfterDrag, microscope } from './microscope'

describe('glass through the Lorenz flow', () => {
  it('integrates even the fractional step to the glass with the reference equations', () => {
    const p: Point = [-7, -12, 21]
    for (const h of [1 / 320, 1 / 800, 1 / 1600, .0001719]) {
      const q = rk4(p, CLASSIC, h)
      advance(p, h)
      p.forEach((v, i) => expect(v).toBeCloseTo(q[i], 13))
    }
  })

  it.each([BOTTOM, 22, 27, TOP])('stops before the unresolved third split at z = %s', z => {
    const { roots, error } = measureSplits(z, 3)!
    const [a, b, c] = roots.map(p => p.y)
    expect(c - a).toBeGreaterThan(10 * error)
    expect(b - a).toBeLessThan(10 * error)
    if (z === 27) {
      expect(b - a).toBeGreaterThan(8e-10)
      expect(b - a).toBeLessThan(9e-10)
    }
  })

  it.each([BOTTOM, 18.657, 27, 30.625, TOP])('resolves two successive splits at z = %s', z => {
    const sheet = resolveSection(z, 100)!
    expect(sheet.z).toBe(z)
    expect(sheet.x).toBe(sectionX(z))
    const [a, b, c, d] = sheet.heights
    expect(d).toBeGreaterThan(c)
    expect(c - b).toBeGreaterThan(10 * (b - a))
    expect(b - a).toBeGreaterThan(10 * sheet.error)
    if (z === 27) {
      expect(c - a).toBeCloseTo(.04956, 4)
      expect(b - a).toBeCloseTo(.000006233, 8)
    }
    for (const y of sheet.heights) expect(velocity([sheet.x, y, z], CLASSIC)[2]).toBeGreaterThan(0)
    const raster = new Float32Array(WIDTH * 4)
    const mid = WIDTH * 2
    scan(sheet, 1, raster)
    expect(raster[mid + 2] - raster[mid]).toBeGreaterThan(.29)
    expect(raster[mid + 1] - raster[mid]).toBeLessThan(.001)
    scan(sheet, 2, raster)
    expect(raster[mid + 1] - raster[mid]).toBeGreaterThan(.56)
    expect(raster[mid + 2]).toBeGreaterThan(1)
    expect(fieldOfView(sheet, 2).scale).toBeGreaterThan(1000 * fieldOfView(sheet, 1).scale)
    // The chosen thread must stay in the loupe as the wider pair separates.
    for (let j = 0; j <= 32; j++) {
      scan(sheet, j / 16, raster)
      expect(Math.abs(raster[mid])).toBeLessThan(.9)
    }
  })

  it('keeps the glass under the finger and calibrates the loupe to its visible scale', () => {
    const s = resolveSection(27, 36)!
    for (const [w, h] of [[1440, 900], [390, 844], [360, 640], [844, 390], [667, 375]]) {
      const l = lens(w, h), pose = arrange(l, CLASSIC, 'slice', 'lorenz', 0, 0)
      for (const from of [BOTTOM, 21, TOP]) {
        const anchor = (z: number) => project(l, pose, [0, 0, z])[1]
        const to = 29.072
        expect(heightAfterDrag(l, pose, from, anchor(to) - anchor(from))).toBeCloseTo(to, 9)
      }
      const [x, y] = focusPoint(l, pose, s)
      expect(x).toBeGreaterThan(l.camera[0])
      expect(x).toBeLessThan(w)
      expect(y).toBeGreaterThan(h * .23)
      expect(y).toBeLessThan(h * .75)
      expect(enlargement(l, pose, s, 1)).toBeGreaterThan(100)
      expect(enlargement(l, pose, s, 2)).toBeGreaterThan(1e6)
    }
  })

  it('tracks every drag position but announces only the first move, release and keyboard changes', () => {
    const l = lens(390, 844), pose = arrange(l, CLASSIC, 'slice', 'lorenz', 0, 0)
    const events: number[] = []
    const stage = microscope(state => events.push(state.z), () => {})
    const xy = (z: number): [number, number] => [210, project(l, pose, [0, 0, z])[1]]
    try {
      stage.reset(BOTTOM, 0)
      stage.down(1, xy(BOTTOM))
      for (const z of [17, 20, 22, 23.31, 28, 25.017]) {
        stage.move(1, xy(z), l, pose)
        expect(stage.cut.height).toBeCloseTo(z, 9)
      }
      expect(events).toHaveLength(1)
      expect(events[0]).toBeCloseTo(17)
      stage.up(1, false)
      expect(events[1]).toBeCloseTo(25.017, 9)
      stage.key('ArrowUp')
      expect(events[2]).toBeCloseTo(26.017, 9)
      stage.key('Home')
      expect(events[3]).toBe(BOTTOM)
    } finally { stage.dispose() }
  })

  it('keeps the plane fixed while pinching and settles near the precision limit on release', () => {
    const l = lens(390, 844), pose = arrange(l, CLASSIC, 'slice', 'lorenz', 0, 0)
    let power = 0
    const stage = microscope(state => { power = state.zoom }, () => {})
    try {
      stage.reset(24.15, 0)
      stage.down(1, [120, 450])
      stage.down(2, [180, 450])
      stage.move(2, [120 + 60 * Math.exp(1.96 / 1.55), 450], l, pose)
      expect(power).toBeCloseTo(1.96, 9)
      stage.up(2, false)
      stage.move(1, [110, 320], l, pose)
      stage.up(1, false)
      expect(power).toBe(2)
      expect(stage.cut.height).toBe(24.15)
    } finally { stage.dispose() }
  })
})
