import { describe, expect, it } from 'vitest'
import { chance, darkAt, DARK_HALF, dice, DISTANCE, Draw, HALF_WIDE, patch, spread, START, stripe, visibility, wavesApart, type Slits } from './optics'
import { spyAt, spyWords } from './words'

const both: Slits = { ...START, open: 'both', knows: 0 }
/** Adds up little waves from every point of the open slits, with true distances and no far-field shortcut. */
function byHand(slits: Slits, x: number, steps = 240) {
  const k = (2 * Math.PI) / (slits.wavelength * 1e-6); let re = 0, im = 0
  for (const side of slits.open === 'both' ? [-1, 1] : [slits.open === 'left' ? -1 : 1]) for (let i = 0; i < steps; i++) {
    const from = (side * slits.gap) / 2 + ((i + 0.5) / steps - 0.5) * slits.width, r = Math.hypot(DISTANCE, x - from)
    re += Math.cos(k * r) / steps; im += Math.sin(k * r) / steps
  }
  return re * re + im * im
}
const count = (slits: Slits, photons: number, low: number, high: number, seed = 7) => { const draw = new Draw(slits), roll = dice(seed); let n = 0; for (let i = 0; i < photons; i++) { const x = draw.at(roll()); if (x >= low && x < high) n++ } return n }

describe('double slit', () => {
  it('spaces the stripes by wavelength × distance ÷ gap', () => {
    expect(stripe(both)).toBeCloseTo(1.92, 6)
    expect(stripe({ wavelength: 700, gap: 0.25 }) / stripe({ wavelength: 400, gap: 0.25 })).toBeCloseTo(1.75, 6)
    expect(wavesApart(both, stripe(both))).toBeCloseTo(1, 4); expect(wavesApart(both, darkAt(both))).toBeCloseTo(0.5, 4)
  })
  it('agrees with adding up the waves by hand', () => {
    for (const slits of [both, { ...both, wavelength: 650, gap: 0.15 }, { ...both, gap: 0.45, width: 0.1 }, { ...both, open: 'left' as const }]) {
      for (let x = -13.9; x < 14; x += 0.37) expect(Math.abs(chance(slits, x) - byHand(slits, x))).toBeLessThan(0.045)
    }
    // Peaks found by hand sit a stripe apart.
    const peaks: number[] = []; for (let x = -4.5; x < 4.5; x += 0.005) if (byHand(both, x) > byHand(both, x - 0.005) && byHand(both, x) >= byHand(both, x + 0.005)) peaks.push(x)
    expect(peaks).toHaveLength(5); expect((peaks[4] - peaks[0]) / 4).toBeCloseTo(stripe(both), 1)
  })
  it('keeps the stripes under the broad patch of one slit', () => {
    expect(spread(both)).toBeCloseTo(9.6, 6); expect(patch(both, spread(both))).toBeLessThan(1e-6)
    for (let x = -13; x < 13; x += 0.21) expect(chance(both, x)).toBeLessThanOrEqual(4 * patch(both, x) + 1e-9)
    // Gap is five widths, so the fifth bright stripe falls where one slit sends nothing.
    expect(both.gap / both.width).toBeCloseTo(5, 6); expect(chance(both, 5 * stripe(both))).toBeLessThan(1e-4)
  })
  it('sends light into the dark stripe when one slit is shut', () => {
    const at = darkAt(both); expect(chance(both, at)).toBeLessThan(1e-3); expect(chance({ ...both, open: 'left' }, at)).toBeGreaterThan(0.9)
    const lit = count(both, 20_000, at - DARK_HALF, at + DARK_HALF), shut = count({ ...both, open: 'left' }, 10_000, at - DARK_HALF, at + DARK_HALF)
    expect(lit).toBeLessThan(20); expect(shut).toBeGreaterThan(150); expect(new Draw({ ...both, open: 'left' }).total / new Draw(both).total).toBeCloseTo(0.5, 1)
  })
  it('loses the stripes as the detector gets better', () => {
    expect(visibility(0)).toBe(1); expect(visibility(1)).toBe(0); expect(visibility(0.6)).toBeCloseTo(0.8, 9)
    const sure = { ...both, knows: 1 }; for (let x = -13; x < 13; x += 0.5) expect(chance(sure, x)).toBeCloseTo(2 * patch(sure, x), 9)
  })
  it('never says more or less about the stripes than the number beside the words', () => {
    // What each sentence claims, as the share of the stripes that may be left while it is on screen.
    const claims = { sure: [0, 9], unread: [0, 9], trace: [10, 40], partly: [40, 85], poor: [85, 99], guess: [99, 100] } as const, met = new Set<string>()
    for (const spy of ['on', 'unread'] as const) for (let step = 0; step <= 100; step++) {
      const words = spyAt(spy, step / 100), left = Math.round(visibility(step / 100) * 100); met.add(words)
      if (words === 'unreadPartly') { expect(left).toBeGreaterThan(9); continue }
      const [low, high] = claims[words as keyof typeof claims]; expect(left, `${spy} ${step}`).toBeGreaterThanOrEqual(low); expect(left, `${spy} ${step}`).toBeLessThanOrEqual(high)
    }
    expect(met.size).toBe(7); expect(spyAt('off', 1)).toBe('off'); expect(spyWords[spyAt('on', 0.12)].text).toContain('几乎没变'); expect(spyWords[spyAt('on', 0.95)].title).toContain('只剩一点')
  })
  it('draws places as often as the formula says', () => {
    for (const slits of [both, { ...both, open: 'right' as const }, { ...both, knows: 0.8, wavelength: 610 }]) {
      const cells = 56, photons = 100_000, seen = new Array(cells).fill(0), draw = new Draw(slits), roll = dice(41)
      for (let i = 0; i < photons; i++) seen[Math.min(cells - 1, Math.floor(((draw.at(roll()) + HALF_WIDE) / (2 * HALF_WIDE)) * cells))]++
      let misfit = 0, used = 0
      for (let c = 0; c < cells; c++) {
        let p = 0; for (let i = 0; i < 200; i++) p += chance(slits, ((c + (i + 0.5) / 200) / cells) * 2 * HALF_WIDE - HALF_WIDE) * ((2 * HALF_WIDE) / cells / 200)
        const want = (p / draw.total) * photons; if (want > 5) { misfit += (seen[c] - want) ** 2 / want; used++ }
      }
      expect(misfit / used).toBeLessThan(1.7)
    }
  })
})
