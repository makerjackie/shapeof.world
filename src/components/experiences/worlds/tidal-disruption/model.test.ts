import { describe, expect, it } from 'vitest'
import { chapterFor, CUES, DAYS, DISTANCES, follow, massCue, orbitCue, WEIGHTS } from './course'
import { sectionRadius } from './sketch'
import { tideLevels } from './sound'
import { BLOCKS, INDEX_ROWS, indexStreams, SPAN } from './stream-index'
import { edgeOfShadow, Paths, theta } from './lens'
import { AU, bright, EVEN, firstBack, holeRadius, PEAK, SUN_KM, SUNLIGHT, tearRadius, UNIT } from './orbit'
import { START, place } from './theatre'
import { envelope, hill, holds, inside, POINTS, room, Star } from './tide'
import { between, placeOf, shifted, viewOf, wayAt, type Eye } from './view'
import { heavyWords, M87, MILKY, notes, SPILL, explanation } from './words'

describe('numbers on the page', () => {
  it('match the papers', () => {
    expect(holeRadius(MILKY) * SUN_KM).toBeCloseTo(1.269e7, -5); expect((tearRadius(MILKY) * SUN_KM) / 1e8).toBeCloseTo(1.13, 2); expect((START * SUN_KM) / AU).toBeCloseTo(1, 3); expect((SPILL * SUN_KM) / AU).toBeCloseTo(1.54, 2)
    expect(EVEN).toBeGreaterThan(1.05e8); expect(EVEN).toBeLessThan(1.2e8); expect(firstBack(1e6)).toBeCloseTo(41, 0); expect(UNIT / 60).toBeCloseTo(26.55, 1); expect((PEAK / SUNLIGHT) / 1e9).toBeCloseTo(9.4, 1)
  })
  it('follow the light of AT2019qiz', () => { expect(bright(-31)).toBe(0); expect(bright(0)).toBe(PEAK); expect(bright(100) / PEAK).toBeCloseTo((130.6 / 30.6) ** -2.54, 6) })
  it('put the star where it can still go round', () => { for (let k = 4; k <= 10; k += 0.25) expect(place(10 ** k)).toBeGreaterThanOrEqual(3 * holeRadius(10 ** k)); expect(place(1e6) / tearRadius(1e6)).toBeLessThan(1.05) })
})
describe('light', () => {
  it('bends as it should', () => {
    // The shadow: 2.6 radii of the hole wide on either side when seen from afar, half the sky from 1.5 radii.
    expect(edgeOfShadow(1000) * 1000).toBeCloseTo(2.598, 2); expect(edgeOfShadow(1.50001)).toBeCloseTo(Math.PI / 2, 3)
    // Far from the hole light is turned by 2 radii / distance: a ray that leaves the eye at 0.05 comes from 0.05 − 2/200 behind it.
    expect(theta(0.05, 4000)).toBeCloseTo(0.05 - 2 / 200, 3)
  })
  it('knows every ray on its whole way', () => { const p = new Paths(); p.update(12); for (const v of p.table) { expect(Number.isFinite(v)).toBe(true); expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1) } })
})
describe('the star', () => {
  it('uses the closed section up to both saddles in the 2D diagram', () => {
    expect(sectionRadius(1, 0, 0)).toBeCloseTo(1, 4)
    expect(sectionRadius(1, 0, 1)).toBeCloseTo(1.5, 4)
    expect(sectionRadius(-1, 0, 1)).toBeCloseTo(1.5, 4)
    expect(sectionRadius(0, 1, 1)).toBeLessThan(1)
    for (const tide of [.03, .5, .95, .999, 1]) {
      for (let i = 0; i <= 32; i++) {
        const angle = i * Math.PI / 64, x = Math.cos(angle), z = Math.sin(angle)
        const r = sectionRadius(x, z, tide)
        expect(1 + 8 / 27 * tide * (x ** 2 / 2 - z ** 2 / 6) * r ** 3).toBeCloseTo(r, 4)
      }
    }
  })
  it('conserves the volume of the envelope as two sharp tips grow', () => {
    // Independently integrate over a Fibonacci sphere. The CPU reference
    // solves the inner root by bisection, the shader by Newton iteration.
    const directions = 4096
    for (const fill of [0, .1, .33, .52, .79, .9, .986, 1]) {
      const { tide, size } = envelope(fill)
      let volume = 0
      for (let i = 0; i < directions; i++) {
        const z = (2 * i + 1) / directions - 1
        const x2 = (1 - z * z) * Math.cos(i * Math.PI * (3 - Math.sqrt(5))) ** 2
        const c = (8 / 27) * tide * (x2 / 2 - z * z / 6)
        let lo = .75, hi = 1.5
        for (let j = 0; j < 24; j++) {
          const r = (lo + hi) / 2
          if (1 + c * r ** 3 > r) lo = r
          else hi = r
        }
        volume += (size * lo) ** 3
      }
      expect(Math.abs(volume / directions - 1)).toBeLessThan(.002)
    }
  })
  it('stretches without inventing mass or a permanently enlarged core', () => {
    const s = new Star(MILKY, START)
    s.step(5)
    const opening = s.shape.axes[0] / s.shape.axes[1]
    s.move(140); s.doomed = true; s.step(1, .62)
    const { axes, tide } = s.shape
    expect(tide).toBe(1)
    expect(axes[0] / axes[1]).toBeGreaterThan(2 * opening)
    expect(Math.cbrt(axes[0] * axes[1] * axes[2]) * 1.067206).toBeCloseTo(s.body, 5)
    expect(s.mass).toBeLessThan(.5)
  })
  it('spills from the distance in the text on, and not before', () => { expect(room(SPILL, MILKY)).toBeCloseTo(1, 2); expect(room(400, MILKY)).toBeGreaterThan(1); expect(hill(tearRadius(MILKY), MILKY)).toBeCloseTo(Math.cbrt(1 / 3), 6) })
  it('knows how much mass lies inside', () => { for (const m of [0.1, 0.5, 0.9]) expect(inside(holds(m))).toBeCloseTo(m, 3) })
  it('loses nothing far out, a little farther in, and everything past the line', () => {
    const far = new Star(MILKY, 500); far.step(20, 0.05); expect(far.mass).toBe(1)
    const near = new Star(MILKY, 240); near.step(20, 0.05); expect(near.mass).toBeLessThan(1); expect(near.mass).toBeGreaterThan(0.5)
    const lost = new Star(MILKY, 150); lost.doomed = true; lost.step(8, 0.62); expect(lost.gone).toBe(true)
  })
  it('joins each stream to the outer ring smoothly between parcels', () => {
    const star = new Star(MILKY, START), lines = new Float32Array(POINTS * 8)
    for (let i = 0; i < POINTS; i++) {
      lines[i * 4] = -i
      lines[(i + POINTS) * 4] = i
    }
    expect(star.ends(lines, 34.5)).toEqual([-34.5, 34.5])
    expect(star.ends(lines, 160)).toEqual([1 - POINTS, POINTS - 1])
  })
  it('never prunes a parcel nearer than the previous best in the shader', () => {
    const star = new Star(MILKY, 166), lines = new Float32Array(POINTS * 8)
    const gpu = new Float32Array(POINTS * 4 * INDEX_ROWS)
    star.step(14 / star.turning)
    star.lines(lines)
    indexStreams(lines, gpu)
    expect(BLOCKS * SPAN).toBe(POINTS - 1)
    for (let k = 0; k < 2; k++) {
      let arc = 0
      for (let i = 0; i < BLOCKS; i++) {
        const box = 8 * POINTS + 4 * (k * BLOCKS + i)
        for (let j = 0; j <= SPAN; j++) {
          const p = 4 * (k * POINTS + i * SPAN + j)
          const x = lines[p], y = lines[p + 1], w = lines[p + 2]
          if (j > 0) arc += Math.hypot(x - lines[p - 4], y - lines[p - 3])
          expect(gpu[p + 3]).toBeCloseTo(arc, 3)
          // Convexity then includes every linearly interpolated disc.
          expect(gpu[box]).toBeLessThanOrEqual(x - w)
          expect(gpu[box + 1]).toBeLessThanOrEqual(y - w)
          expect(gpu[box + 2]).toBeGreaterThanOrEqual(x + w)
          expect(gpu[box + 3]).toBeGreaterThanOrEqual(y + w)
        }
      }
    }
  })
  it('takes its rivers along when it is moved', () => {
    const star = new Star(MILKY, 300), other = new Star(MILKY, 165), a = new Float32Array(POINTS * 8), b = new Float32Array(POINTS * 8); star.step(14 / star.turning); star.move(165); star.lines(a); other.step(14 / other.turning); other.lines(b)
    for (const i of [4, 10, 20, 40]) for (const k of [0, 1]) { const q = (k * POINTS + i) * 4; expect(Math.hypot(a[q] - b[q], a[q + 1] - b[q + 1])).toBeLessThan(0.12 * Math.hypot(b[q], b[q + 1]) + 0.3) }
  })
  it('sends one river ahead on the inside and one behind on the outside', () => {
    for (const a of [300, START, 165, 120]) {
      const star = new Star(MILKY, a), lines = new Float32Array(POINTS * 8); star.step(14 / star.turning); star.lines(lines); for (const v of lines) expect(Number.isFinite(v)).toBe(true)
      const at = (k: number) => { for (let i = 1; i < POINTS; i++) { const q = (k * POINTS + i) * 4; if (Math.hypot(lines[q], lines[q + 1]) > 30) return [lines[q], lines[q + 1]] } return [0, 0] }
      const [inner, outer] = [at(0), at(1)]; expect(inner[1]).toBeGreaterThan(20); expect(inner[0]).toBeLessThan(0); expect(outer[1]).toBeLessThan(-20)
    }
  })
})
describe('journey and shared experiments', () => {
  it('returns to the same step when a preset is selected by hand', () => {
    expect(new Set(CUES).size).toBe(CUES.length)
    expect([...new Set(CUES.map(chapterFor))]).toEqual(['tide', 'light', 'pass', 'mass'])
    for (const [cue, radius] of Object.entries(DISTANCES)) expect(orbitCue(radius)).toBe(cue)
    for (const [cue, mass] of Object.entries(WEIGHTS)) expect(massCue(mass)).toBe(cue)
    for (const [cue, day] of Object.entries(DAYS)) expect(follow('glow', day)).toBe(cue)
    expect(follow('hold', 0)).toBeUndefined()
    expect(follow('tear', 0)).toBe('stretch')
    expect(follow('ring', 0)).toBe('ring')
    expect(follow('glow', 0)).toBe('peak')
    expect(follow('glow', 170)).toBe('fade')
  })
  it('recovers a partially disrupted star without losing its streams or last core', () => {
    for (const radius of [104, 133, 162, 218, 620]) {
      for (const m of [.03, .05, .38, .73, 1]) {
        const star = new Star(MILKY, radius), lines = new Float32Array(POINTS * 8)
        star.step(1); star.restoreFragment(m); star.lines(lines)
        expect(star.mass).toBeCloseTo(m, 5)
        expect(star.a).toBe(radius)
        expect(star.doomed).toBe(true)
        expect(star.gone).toBe(false)
        expect(lines.every(Number.isFinite)).toBe(true)
        expect(lines.some(value => Math.abs(value) > .001)).toBe(true)
      }
    }
  })
  it('sonifies tidal strength, lost mass and the rise and fall of the flare', () => {
    const star = { phase: 'hold' as const, away: 400, mass: 1, curve: 0, over: 0 }
    const far = tideLevels(star, MILKY), near = tideLevels({ ...star, away: 150 }, MILKY)
    const gas = (mass: number) => tideLevels({ ...star, phase: 'tear', mass }, MILKY).spray
    const disc = (curve: number) => tideLevels({ ...star, phase: 'glow', curve }, MILKY).disc
    expect(far.depth).toBeLessThan(near.depth)
    expect(far.speed).toBeLessThan(near.speed)
    expect(gas(.15)).toBeGreaterThan(gas(.9))
    expect(disc(-10)).toBeLessThan(disc(0))
    expect(disc(0)).toBeGreaterThan(disc(15))
    expect(disc(15)).toBeGreaterThan(disc(120))
    expect(disc(170)).toBeGreaterThan(0)
  })
})
describe('the eye', () => {
  const eye: Eye = { yaw: 0.6, pitch: 0.45, far: 4, fov: 60, at: [0.1, -0.4], roll: 0.1 }, target: [number, number, number] = [START, 0, 0]
  it('shows the star where it should be', () => { const v = viewOf(eye, target, 1.6), p = placeOf(v, target)!; expect(p[0]).toBeCloseTo(0.1, 4); expect(p[1]).toBeCloseTo(-0.4, 4) })
  it('keeps the star under the hand and the hole in its place', () => {
    const v = viewOf(eye, target, 1.6), hole = placeOf(v, [0, 0, 0])!
    for (const at of [[0.4, 0.1], [-0.8, -0.8], [0.9, 0.3]] as [number, number][]) { const w = shifted(v, target, 4, at), p = placeOf(w, target)!, h = placeOf(w, [0, 0, 0])!; expect(p[0]).toBeCloseTo(at[0], 5); expect(p[1]).toBeCloseTo(at[1], 5); expect(Math.hypot(h[0] - hole[0], h[1] - hole[1])).toBeLessThan(0.05); expect(Math.hypot(...wayAt(v, at))).toBeCloseTo(1, 6) }
  })
  it('turns smoothly from one view into another', () => { const a = viewOf(eye, target, 1.6), b = viewOf({ ...eye, far: 500, at: [0, 0] }, [0, 0, 0], 1.6); let last = Math.hypot(...a.eye); for (let k = 0.1; k <= 1; k += 0.1) { const v = between(a, b, k), r = Math.hypot(...v.eye); expect(r).toBeGreaterThan(last); last = r; expect(v.right[0] * v.ahead[0] + v.right[1] * v.ahead[1] + v.right[2] * v.ahead[2]).toBeCloseTo(0, 6) } })
})
describe('words', () => {
  it('distinguishes an observed flare from the Milky Way model', () => {
    expect(explanation('edge', 1)).toContain('1.13')
    expect(explanation('peak', 0)).toContain('另一个星系')
    expect(heavyWords(MILKY).title).toContain('银河系')
    expect(heavyWords(M87).title).toContain('M87')
    expect(heavyWords(5e8).title).toContain('落入视界')
    expect(notes[0].text).toContain('拟合')
  })
})
