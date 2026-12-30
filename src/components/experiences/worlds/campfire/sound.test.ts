import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { coalLevel } from './sound'
import { recordings } from './recordings'

const mix = { intensity: 1, hrr: 1, dhrr: 0, camDist: 2.2, camAz: 0 }
it('leaves no cricket pulses after water or under the lid', () => {
  for (const intensity of [0, .06]) expect(coalLevel({ ...mix, intensity }).level).toBe(0)
})

it('keeps one continuous fire even with heat flicker, but follows deliberate wind', () => {
  const normal = coalLevel(mix)
  expect(normal.level).toBeCloseTo(1)
  for (let i = 0; i < 120; i++) {
    expect(coalLevel({ ...mix, hrr: 1 + .8 * Math.sin(i), dhrr: 4 * Math.cos(i) })).toEqual(normal)
  }
  expect(coalLevel({ ...mix, wind: 1 }).level).toBeGreaterThan(1.49)
  expect(recordings.coals.cut[1]).toBeGreaterThan(28)
  expect(recordings.log).toHaveLength(3)
})

it('does not start the candle breath again on a change of view', () => {
  const candle = readFileSync(join(process.cwd(), 'src/components/experiences/worlds/campfire/candle/CandleScene.tsx'), 'utf8')
  expect(candle).not.toMatch(/useCandleSound|new AudioContext/)
})
