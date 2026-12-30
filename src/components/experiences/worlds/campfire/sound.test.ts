import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { FireAudioEngine, LIVE_FIRE } from './engine/audio/fire-dsp.js'

const rate = 24000
function run(intensity: number, flicker = false) {
  const fire = new FireAudioEngine({ sampleRate: rate, seed: 7, params: LIVE_FIRE })
  const n = rate / 4, left = new Float32Array(n), right = new Float32Array(n)
  const wetL = new Float32Array(n), wetR = new Float32Array(n)
  const levels = []
  let peak = 0
  for (let block = 0; block < 48; block++) {
    const flame = flicker ? Math.sin(Math.PI * block / 4) : 0
    fire.setControls({ intensity, hrr: 1 + .8 * flame, dhrr: 4 * flame, camDist: 2.2, camAz: 0 })
    fire.render(left, right, wetL, wetR, n)
    let power = 0
    for (let i = 0; i < n; i++) {
      peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]), Math.abs(wetL[i]), Math.abs(wetR[i]))
      power += left[i] ** 2 + right[i] ** 2
    }
    // The soft start is intentional. Measure every 250 ms window from
    // the third second on, including the ones containing random pops.
    if (block >= 12) levels.push(power / (n * 2))
  }
  return { peak, levels }
}

it('leaves no cricket pulses after water or under the lid', () => {
  expect(run(0).peak).toBeLessThan(1e-10)
  expect(run(.06).peak).toBeLessThan(1e-10)
})

it('keeps the visible fire quiet and steady even with periodic heat flicker', () => {
  const { levels, peak } = run(1, true)
  expect(peak).toBeLessThan(.04)
  expect(Math.min(...levels)).toBeGreaterThan(1e-8)
  expect(10 * Math.log10(Math.max(...levels) / Math.min(...levels))).toBeLessThan(3)
})

it('does not start the candle breath again on a change of view', () => {
  const candle = readFileSync(join(process.cwd(), 'src/components/experiences/worlds/campfire/candle/CandleScene.tsx'), 'utf8')
  expect(candle).not.toMatch(/useCandleSound|new AudioContext/)
})
