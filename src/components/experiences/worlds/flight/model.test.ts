import { describe, expect, it } from 'vitest'
import { airPerSecond, CRUISE, downwash, G, handPush, kilosPerMetre, LIFTOFF, liftTonnes, parked, PLANE, roll, simLift, STALL, TOP_SPEED, upsideLift, wingLift } from './model'
import { CLAY, decodeOwn, distances, encodeOwn, KNOTS, lineOf, MAP, OWN_CODE, pinch, REACH } from './shapes'
import { behindWords, handWords, overWords, runwayWords, tunnelWords, whyPages } from './words'

describe('air pushed down', () => {
  it('is about the weight of the plane each second in cruise', () => {
    expect(airPerSecond()).toBeGreaterThan(290); expect(airPerSecond()).toBeLessThan(320)
    expect(airPerSecond() / PLANE.tonnes).toBeCloseTo(1.09, 1)
    // Momentum per second equals the weight.
    expect(airPerSecond() * 1000 * downwash()).toBeCloseTo(PLANE.tonnes * 1000 * G, 0)
    expect(downwash()).toBeCloseTo(9, 0); expect(CRUISE.speed * 3.6).toBe(900)
  })
  it('spreads the weight over the wing as the card says', () => { const perMetre = (PLANE.tonnes * 1000) / PLANE.wing; expect(perMetre).toBeGreaterThan(600); expect(perMetre).toBeLessThan(700); expect(101325 / (perMetre * G)).toBeCloseTo(16.2, 0) })
})
describe('wing sections', () => {
  it('follow the measured curve and fall off beyond the stall', () => {
    expect(wingLift(0)).toBeCloseTo(0.4); expect(wingLift(8)).toBeCloseTo(1.18); expect(wingLift(18)).toBeLessThan(wingLift(STALL - 1.5)); expect(wingLift(-4)).toBeLessThan(0)
    expect(upsideLift(2)).toBeLessThan(0); expect(upsideLift(5)).toBeGreaterThan(0.1); expect(upsideLift(8)).toBeLessThan(wingLift(8))
    expect(kilosPerMetre(1)).toBeCloseTo(301, 0)
  })
  it('compare shapes in the same simulation', () => { expect(simLift('plate', 0)).toBeCloseTo(0, 1); expect(simLift('plate', 4)).toBeLessThan(simLift('wing', 4)); expect(simLift('bird', 4)).toBeGreaterThan(simLift('wing', 4)) })
})
describe('a hand out of the window', () => {
  it('is held up when tilted, most of all at about twenty degrees, and hardly at all upright', () => {
    expect(handPush(0).up).toBeCloseTo(0); expect(handPush(-15).up).toBeCloseTo(-handPush(15).up)
    const best = Array.from({ length: 86 }, (_, a) => handPush(a).up), top = best.indexOf(Math.max(...best)); expect(top).toBeGreaterThan(14); expect(top).toBeLessThan(35); expect(best[top]).toBeGreaterThan(500); expect(best[top]).toBeLessThan(900); expect(best[85]).toBeLessThan(best[top] * 0.15)
    expect(handPush(80).back).toBeGreaterThan(handPush(20).back)
  })
})
describe('take-off', () => {
  const run = (speed: number, nose: boolean, seconds: number) => { let r = parked(); for (let t = 0; t < seconds; t += 1 / 60) r = roll(r, { speed, nose }, 1 / 60); return r }
  it('needs both speed and a raised nose', () => {
    expect(LIFTOFF).toBeGreaterThan(275); expect(LIFTOFF).toBeLessThan(300); expect(liftTonnes(LIFTOFF, 1)).toBeCloseTo(PLANE.tonnes, 3); expect(liftTonnes(200, 0) / liftTonnes(100, 0)).toBeCloseTo(4)
    expect(run(TOP_SPEED, false, 20).height).toBe(0); expect(run(220, true, 20).height).toBe(0); expect(run(TOP_SPEED, true, 14).height).toBeGreaterThan(30); expect(run(100, true, 9).nose).toBe(0)
    // Half the weight and a little more is still on the wheels at that speed with a level nose, as the words say.
    const left = 1 - liftTonnes(LIFTOFF, 0) / PLANE.tonnes; expect(left).toBeGreaterThan(0.5); expect(left).toBeLessThan(0.65)
  })
})
describe('shapes', () => {
  it('survive a round trip through a link', () => {
    const code = encodeOwn(CLAY); expect(code).toMatch(OWN_CODE); const back = decodeOwn(code); back.top.forEach((v, k) => expect(v).toBeCloseTo(CLAY.top[k], 1)); expect(encodeOwn(back)).toBe(code)
    for (const bad of ['', 'zzzzzzzzzzzz', 'short', '<script>1234']) expect(OWN_CODE.test(bad)).toBe(false)
  })
  it('never cross over when pinched', () => {
    let own = CLAY; for (let k = 0; k < 300; k++) own = pinch(own, k % 2 ? 'top' : 'bottom', KNOTS[(k * 7) % KNOTS.length], Math.sin(k * 1.7) * 0.5)
    own.top.forEach((v, k) => { expect(v).toBeGreaterThan(own.bottom[k]); expect(Math.abs(v)).toBeLessThanOrEqual(REACH) })
  })
  it('have an inside and an outside', () => { for (const id of ['wing', 'plate', 'upside', 'bird', 'own', 'hand'] as const) { const d = distances(lineOf(id), 64, 32), at = (x: number, y: number) => d[Math.floor(((y - MAP.bottom) / MAP.height) * 32) * 64 + Math.floor(((x - MAP.left) / MAP.width) * 64)]; expect(at(-0.25, 0), id).toBeGreaterThan(0.1); expect(Math.min(...d), id).toBeLessThan(0); expect([...d].every(Number.isFinite)).toBe(true) } })
})
describe('words', () => {
  it('fit on a phone', () => {
    const all = [overWords, behindWords, ...[-20, 0, 20, 50, 80].map(handWords), ...(['wing', 'plate', 'upside', 'bird', 'own'] as const).flatMap(s => [-8, 2, 6, 18].map(a => tunnelWords(s, a))), ...[0, 150, 300].flatMap(v => [runwayWords(v, false, 0, LIFTOFF), runwayWords(v, true, 0, LIFTOFF), runwayWords(v, true, 9, LIFTOFF)])]
    for (const w of all) { expect(w.title.length, w.title).toBeLessThanOrEqual(14); expect(w.text.length, w.text).toBeLessThanOrEqual(66) } for (const p of whyPages) expect(p.text.length).toBeLessThanOrEqual(95)
  })
})
