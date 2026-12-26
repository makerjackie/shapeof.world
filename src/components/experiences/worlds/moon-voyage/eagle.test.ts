// @vitest-environment node
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { expect, it } from 'vitest'
import { cabin, insulation, splitEagle } from './eagle'
import { openEagle } from './kit'

it('keeps complete connected components of the packed LM on their own stage', async () => {
  const data = readFileSync(fileURLToPath(new URL('./art/eagle.bin', import.meta.url)))
  const original = cabin(await openEagle(Uint8Array.from(data).buffer))
  const stages = splitEagle(original), a = stages.ascent, b = stages.descent
  a.computeBoundingBox(); b.computeBoundingBox()
  expect(a.boundingBox!.min.y).toBeCloseTo(2.86, 2)
  expect(a.boundingBox!.max.y).toBeGreaterThan(7)
  expect(b.boundingBox!.min.y).toBeCloseTo(0, 2)
  expect(b.boundingBox!.max.y).toBeCloseTo(4.13, 1)
  // The new caps are non-welded triangles. The only shared index vertices
  // are from the original spacecraft, each retained in exactly one stage.
  const shared = (g: typeof a) => g.index!.count - new Set(g.index!.array).size
  expect(shared(a) + shared(b)).toBe(shared(original))
  original.dispose(); stages.dispose()
})

it('recreates the same insulation spray when the launch is rewound', () => {
  const scraps = insulation()
  scraps.update(-.1, 0)
  expect(scraps.flecks.visible).toBe(false)
  scraps.update(.35, 0)
  const sample = scraps.flecks.instanceMatrix.array.slice()
  scraps.update(1.8, 0)
  expect(scraps.flecks.instanceMatrix.array[13]).not.toEqual(sample[13])
  scraps.update(.35, 0)
  expect(scraps.flecks.instanceMatrix.array).toEqual(sample)
  scraps.dispose()
})
