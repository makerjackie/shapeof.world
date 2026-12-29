import { expect, it } from 'vitest'
import { bundles, ridge } from './bundles'
it('has one inner and three outer bundles per section with three tiers and two tip links per stack', () => {
  const cells = bundles()
  for (const col of new Set(cells.map((x) => x.col))) {
    const section = cells.filter((x) => x.col === col)
    expect(section.map((x) => x.row)).toEqual([0, 1, 2, 3])
    for (const cell of section) {
      expect(cell.rods.filter((r) => !!r.tip).length * 3).toBe(2 * cell.rods.length)
      for (const rod of cell.rods) {
        if (rod.tip) {
          expect(rod.tip.level).toBe(rod.level + 1)
          expect(rod.tip.height).toBeGreaterThan(rod.height)
          expect(rod.tip.base.y).toBeGreaterThan(rod.base.y)
        } else expect(rod.level).toBe(2)
      }
    }
  }
  expect(ridge(0, false) - ridge(0.6, false)).toBeGreaterThan(0.4)
  expect(ridge(0, true) - ridge(0.6, true)).toBeLessThan(0.1)
})
