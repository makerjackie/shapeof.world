import { describe, expect, it } from 'vitest'
import { growReach, simulate } from './discharge'
import {
  AIR_ROWS,
  AIR_STEP,
  CLOUD,
  LIGHT_SPEED,
  NEAR,
  RETURN_SPEED,
  SLOW,
  START,
  STEP_US,
  atFront,
  exposure,
  gap,
  length,
  movedLayout,
  random,
  realDuration,
  returnPath,
  strokeLight,
  tips,
  type Flash,
} from './model'
import { channel, lens, project } from './view'

function checkConnection({ air, reach }: Flash) {
  const spine = air.edges.filter((e) => e.main)
  expect(spine.length).toBe(AIR_ROWS)
  expect(spine[0].a.y).toBe(CLOUD)
  const reached = new Set([spine[0].a])
  for (const { a, b } of air.edges) {
    if (!reached.has(a) || reached.has(b) || !Number.isFinite(b.x + b.y + b.us) || b.us <= a.us)
      throw Error('An air branch lost its parent or its timing')
    reached.add(b)
  }
  for (let i = 1; i < spine.length; i++) expect(spine[i - 1].b).toBe(spine[i].a)
  expect(spine.at(-1)?.b).toBe(air.end)
  expect(air.end.y).toBe(NEAR)
  expect(gap(air.end, reach.down[0])).toBe(0)
  expect(reach.down.at(-1)).toBe(reach.junction)
  const connected = reach.up.filter((f) => f.path.at(-1) === reach.junction)
  expect(connected.map((x) => x.site)).toEqual([reach.joined])
  for (const path of [reach.down, ...reach.up.map((f) => f.path)]) {
    for (let i = 1; i < path.length; i++) {
      if (!(path[i].us > path[i - 1].us && path[i].us <= reach.duration && gap(path[i - 1], path[i]) > 0))
        throw Error('Invalid local step')
    }
  }
  expect(reach.duration).toBe(reach.junction.us)
}

describe('negative cloud-to-ground example', () => {
  it('reproduces the same seed and layout, including a worker round trip', () => {
    const a = simulate(210, START)
    expect(simulate(210, { ...START })).toEqual(a)
    expect(simulate(211, START).air).not.toEqual(a.air)
    const roof = { ...START, rodX: -9, rodHeight: 15 }
    expect(simulate(210, roof, a.air)).toEqual(simulate(210, roof))
    expect(a.reach.joined).toBe('tree')
    expect(simulate(210, roof, a.air).reach.joined).toBe('rod')
    checkConnection(structuredClone(a))
  })
  it('makes one connected route through the two resolutions even at the placement limits', () => {
    const rng = random(392)
    for (let i = 0; i < 28; i++) {
      const layout = {
        rodX: i % 3 === 0 ? -16 : i % 3 === 1 ? 12 : -2,
        rodHeight: i % 2 ? 24 : 4,
        treeHeight: i % 4 < 2 ? 8 : 28,
        personX: i % 3 === 1 ? 0 : 16,
      }
      checkConnection(simulate((rng() * 4294967296) >>> 0, layout))
    }
  }, 12000)
  it('selects taller rods more often with paired seeds and identical incoming tips', () => {
    const heights = [4, 10, 16, 24],
      hits = heights.map(() => 0),
      rng = random(51)
    for (let seed = 0; seed < 96; seed++) {
      const head = { x: (rng() - 0.5) * 32, y: NEAR, us: 0 }
      heights.forEach((rodHeight, j) => {
        const r = growReach(seed, head, { ...START, rodHeight })
        if (r.joined === 'rod') hits[j]++
      })
    }
    for (let i = 1; i < hits.length; i++) expect(hits[i]).toBeGreaterThan(hits[i - 1])
    expect(hits[0]).toBeGreaterThan(0)
    expect(hits.at(-1)).toBeLessThan(96)
  }, 20000)
  it('uses a short luminous step, a longer pause, and actual path length on the return', () => {
    const f = simulate(210, START)
    for (const e of f.air.edges.filter((e) => e.main)) {
      const interval = e.b.us - e.a.us
      expect(e.a.y - e.b.y).toBe(AIR_STEP)
      expect(gap(e.a, e.b)).toBeLessThanOrEqual(Math.SQRT2 * AIR_STEP)
      expect(interval).toBeGreaterThanOrEqual(32)
      expect(interval).toBeLessThanOrEqual(50)
      expect(interval - STEP_US).toBeGreaterThan(STEP_US)
    }
    const path = returnPath(f)
    expect(path[0]).toBe(f.reach.junction)
    expect(path.at(-1)?.y).toBe(CLOUD)
    expect(length(path)).toBeGreaterThan(path.at(-1)!.y - path[0].y)
    expect(realDuration(f, 'return') * RETURN_SPEED).toBeCloseTo(length(path), 8)
    expect((realDuration(f, 'air') * SLOW.air) / 1e6).toBeCloseTo(3.41, 0)
    expect((realDuration(f, 'reach') * SLOW.reach) / 1e6).toBeGreaterThan(1)
    expect((realDuration(f, 'return') * SLOW.return) / 1e6).toBeGreaterThan(2)
    expect(atFront(path, 0)).toEqual({ x: path[0].x, y: path[0].y })
    expect(atFront(path, length(path) + 0.01)).toBe(path.at(-1))
    expect(
      atFront(
        [
          { x: 0, y: 0 },
          { x: 3, y: 4 },
          { x: 3, y: 10 },
        ],
        7,
      ),
    ).toEqual({ x: 3, y: 6 })
    expect(RETURN_SPEED / LIGHT_SPEED).toBeCloseTo(1 / 3, 3)
  })
})

describe('placement and optical scale', () => {
  it('snaps to the ridge and never puts the walker inside a mast', () => {
    const roof = movedLayout(START, 'rod', -7, -5)
    expect(tips(roof)[1]).toMatchObject({ x: -9, y: 21 })
    expect(tips(movedLayout(roof, 'rod', 7, 0))[1].y).toBe(15)
    expect(movedLayout(START, 'tree', 0, -80).treeHeight).toBe(28)
    for (const k of ['person', 'rod'] as const)
      for (let x = -32; x <= 32; x += 0.5) {
        const p = movedLayout(START, k, x, 0)
        expect(Math.abs(p.personX - p.rodX)).toBeGreaterThanOrEqual(3.5)
      }
  })
  it('keeps tips fixed to the objects and orders heights throughout the dolly', () => {
    for (const [w, h] of [
      [1440, 900],
      [390, 844],
      [360, 640],
      [844, 390],
      [667, 375],
    ]) {
      for (const zoom of [0, 0.25, 0.5, 0.75, 1]) {
        const l = lens(w, h, 1, zoom)
        for (const tip of tips({ ...START, rodX: -9, rodHeight: 24, treeHeight: 28 }))
          expect(channel(l, tip)).toEqual(project(l, tip))
        let y = l.ground
        for (let z = 1; z < CLOUD; z += 5) {
          const at = channel(l, { x: 2, y: z })
          if (!(at.y < y && Number.isFinite(at.x))) throw Error('Fold in the channel projection')
          y = at.y
        }
        if (zoom === 1) expect(channel(l, { x: 0, y: NEAR }).y).toBeGreaterThan(0)
      }
    }
  })
  it('keeps even wide detours and their roots together in portrait mode', () => {
    const f = simulate(939219850, { ...START, rodX: -9, rodHeight: 15 })
    const l = lens(390, 844, 1, 1)
    const points = [...f.reach.down, ...f.reach.up.flatMap((u) => u.path)]
    expect(points.some((p) => Math.abs(p.x) > 32)).toBe(true)
    for (const point of points) {
      const { x, y } = channel(l, point)
      expect(x).toBeGreaterThan(15)
      expect(x).toBeLessThan(l.width - 15)
      expect(y).toBeGreaterThan(0)
      expect(y).toBeLessThanOrEqual(l.ground)
    }
  })
  it('bounds a full brightness cycle even under rapid seeks and fades in reduced motion', () => {
    for (const calm of [true, false]) {
      let light = 0,
        period = 0
      for (const target of [1, 0])
        while (light !== target && period < 6) {
          const next = exposure(light, target, 1 / 120, calm)
          expect(Math.abs(next - light)).toBeLessThanOrEqual(1 / (120 * (calm ? 1.45 : 0.45)) + 1e-9)
          light = next
          period += 1 / 120
        }
      expect(period).toBeGreaterThanOrEqual(calm ? 2.89 : 0.89)
      expect(light).toBe(0)
    }
    expect(strokeLight(0, 0, true)).toBe(0)
    expect(strokeLight(1, 0, true)).toBe(1)
    expect(strokeLight(1, 2, true)).toBeLessThan(0.1)
  })
})
