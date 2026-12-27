import { Raycaster, Vector3 } from 'three'
import { afterAll, expect, it } from 'vitest'
import { occlusal } from './anatomy'
import { createArch } from './arch'

const arch = createArch()
afterAll(() => arch.dispose())

it('keeps the socket for 36 clear and exposes 28 permanent tooth positions without wisdom teeth', () => {
  arch.update(1)
  arch.group.updateMatrixWorld(true)
  const seen: number[] = []
  for (let q = 1; q <= 4; q++) {
    for (let rank = 1; rank <= 8; rank++) {
      const id = q * 10 + rank
      const point = arch.anchor(id)
      if (point && Number.isFinite(point.length())) seen.push(id)
    }
  }
  expect(seen).toEqual([
    11, 12, 13, 14, 15, 16, 17, 21, 22, 23, 24, 25, 26, 27, 31, 32, 33, 34, 35, 36, 37, 41, 42, 43, 44, 45, 46, 47,
  ])
  const ray = new Raycaster(new Vector3(0, 10, 0), new Vector3(0, -1, 0))
  const hits = ray.intersectObject(arch.group).filter((hit) => hit.point.y < 8)
  expect(hits.length).toBeGreaterThan(0)
  expect(arch.partAt(hits[0])).toBe('gum')
})

it('brings the upper first molar to the same lower cusp without sliding the lower arch', () => {
  const ray = new Raycaster(new Vector3(-2.45, 3, 1.75), new Vector3(0, 1, 0))
  const surface = occlusal(-2.45, 1.75).height
  const lower = arch.anchor(31)!
  function gap(at: number) {
    arch.update(at)
    arch.group.updateMatrixWorld(true)
    const hit = ray.intersectObject(arch.group).find((h) => arch.toothAt(h))
    expect(arch.toothAt(hit!)).toBe(26)
    expect(arch.partAt(hit!)).toBe('molar')
    expect(arch.anchor(31)).toEqual(lower)
    return hit!.point.y - surface
  }
  const open = gap(0),
    halfway = gap(0.5),
    closed = gap(1)
  expect(halfway).toBeLessThan(open)
  expect(halfway).toBeGreaterThan(closed)
  expect(closed).toBeGreaterThanOrEqual(0)
  expect(closed).toBeLessThan(0.1)
  expect(gap(0)).toBeCloseTo(open)
})

it('shows the upper central incisor in front of the lower one only after closing', () => {
  const ray = new Raycaster(new Vector3(-60, 7.5, -13.1), new Vector3(0.988, 0, -0.157).normalize())
  function incisors(close: number) {
    arch.update(close)
    arch.group.updateMatrixWorld(true)
    return ray.intersectObject(arch.group).filter((h) => arch.partAt(h) === 'incisor')
  }
  expect(incisors(0).map(arch.toothAt)).toEqual([41])
  const closed = incisors(1)
  expect(closed.map(arch.toothAt)).toEqual([11, 41])
  expect(closed[1].distance - closed[0].distance).toBeGreaterThan(1)
})
