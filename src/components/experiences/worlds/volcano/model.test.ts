import { describe, expect, it } from 'vitest'
import { AIR, BUBBLE_DEPTH, climb, columnHeight, cubeSide, eruption, ERUPTIONS, firstBubble, gasShare, holds, kindOf, lidPressure, pipeAt, pressureAt, rateFor, steam, stepUnder, stiffness, TEARS, TEAR_DEPTH, timesWater, under, underAt, type Under } from './model'
import { deepWords, eruptWords, lidWords, notes, sizeWords, thickWords } from './words'

describe('water in melt', () => {
  it('stays dissolved under pressure and leaves when the pressure drops', () => {
    // Table values of Liu, Zhang and Behrens for 100 MPa are close to 4 per cent.
    expect(holds(100)).toBeGreaterThan(3.6); expect(holds(100)).toBeLessThan(4.2); expect(holds(AIR)).toBeLessThan(0.15)
    for (let p = 1; p < 200; p++) expect(holds(p + 1)).toBeGreaterThan(holds(p))
    expect(holds(firstBubble())).toBeCloseTo(5, 3); expect(BUBBLE_DEPTH).toBeGreaterThan(5.5); expect(BUBBLE_DEPTH).toBeLessThan(6.6)
  })
  it('grows several hundred times on the way out', () => {
    expect(steam(AIR)).toBeGreaterThan(550); expect(steam(AIR)).toBeLessThan(700); expect(gasShare(200)).toBe(0); expect(gasShare(AIR)).toBeGreaterThan(0.99)
    expect(gasShare(pressureAt(TEAR_DEPTH))).toBeCloseTo(TEARS, 3); expect(TEAR_DEPTH).toBeGreaterThan(0.45); expect(TEAR_DEPTH).toBeLessThan(0.7)
  })
  it('makes the melt much stiffer when it leaves', () => { expect(stiffness(1123, 5)).toBeCloseTo(4.4, 0); expect(stiffness(1123, 0.1) - stiffness(1123, 5)).toBeGreaterThan(4.5) })
})
describe('thin and thick', () => {
  it('covers honey to nearly solid', () => {
    expect(kindOf(0)).toEqual({ silica: 50, heat: 1200, power: 1.5 }); expect(kindOf(1).silica).toBe(75); expect(kindOf(1).heat).toBe(850)
    // Minutes in thin melt, years in thick melt.
    expect(climb(kindOf(0).power)).toBeLessThan(180); expect(climb(kindOf(1).power) / 31557600).toBeGreaterThan(10); expect(timesWater(1.5)).toBeCloseTo(31623, -1)
  })
})
describe('columns', () => {
  it('follow the measured rule', () => { expect(columnHeight(rateFor(24))).toBeCloseTo(24, 6); expect(rateFor(40) / rateFor(20)).toBeGreaterThan(15); expect(rateFor(24)).toBeGreaterThan(2e4); expect(rateFor(24)).toBeLessThan(5e4) })
  it('are in order of height', () => { for (let k = 1; k < ERUPTIONS.length; k++) expect(ERUPTIONS[k].top).toBeGreaterThan(ERUPTIONS[k - 1].top); expect(cubeSide(eruption('tambora'))).toBeCloseTo(3.45, 2); expect(cubeSide(eruption('kilauea'))).toBeCloseTo(0.37, 2) })
})
describe('under the lid', () => {
  const run = (lift: number, thin: boolean, seconds: number, from: Under = under()) => { let u = from; for (let t = 0; t < seconds; t += 1 / 60) u = stepUnder(u, { lift, thin }, 1 / 60); return u }
  it('has no bubbles while pressed down, some when let up, none again when pressed', () => {
    expect(run(0, false, 3).gas).toBeCloseTo(0, 4); const some = run(0.4, false, 3); expect(some.gas).toBeGreaterThan(0.3); expect(some.gas).toBeLessThan(0.6); expect(some.torn).toBe(-1); expect(run(0, false, 3, some).gas).toBeLessThan(0.01)
    expect(gasShare(lidPressure(0.05))).toBe(0)
  })
  it('answers within a third of a second', () => { expect(run(0.4, false, 0.33).gas).toBeGreaterThan(run(0.4, false, 3).gas * 0.7) })
  it('tears thick melt, throws the lid and can be closed again', () => {
    const torn = run(1, false, 4); expect(torn.torn).toBeGreaterThan(1); expect(torn.lid).toBeGreaterThan(20); expect(torn.front).toBeLessThan(0); expect(underAt(torn, 1.6, 1, false).torn).toBeGreaterThan(0.8); expect(underAt(torn, -1.4, 1, false).torn).toBe(0)
    const shut = run(0, false, 5, torn); expect(shut.torn).toBe(-1); expect(shut.gas).toBeLessThan(0.01); expect(shut.lid).toBeLessThan(0.5)
  })
  it('lets thin melt breathe out', () => { const thin = run(1, true, 20); expect(thin.torn).toBe(-1); expect(thin.gas).toBeLessThan(0.3); expect(thin.big).toBeGreaterThan(0.1); expect(run(1, true, 3).big).toBeGreaterThan(0.6) })
  it('has fewer bubbles further down', () => { const u = run(0.45, false, 3); expect(underAt(u, -1.5, 0.45, false).gas).toBeLessThan(underAt(u, 0.4, 0.45, false).gas) })
})
describe('the pipe', () => {
  it('goes from pieces to foam to bubbles to clear melt to crystals', () => { expect(pipeAt(0.1).torn).toBeGreaterThan(0.9); expect(pipeAt(1).torn).toBe(0); expect(pipeAt(1).gas).toBeGreaterThan(0.5); expect(pipeAt(4).gas).toBeGreaterThan(0.01); expect(pipeAt(6.6).gas).toBe(0); expect(pipeAt(6).crystals).toBe(0); expect(pipeAt(8).crystals).toBeGreaterThan(0.7) })
})
describe('words', () => {
  it('fit on a phone', () => {
    const torn = { ...under(), torn: 2 }, thinOut = { ...under(), big: 0.8 }, all = [eruptWords(true), eruptWords(false), ...[0, 0.15, 0.35, 0.5, 0.58, 0.7].map(l => lidWords({ ...under(), gas: gasShare(lidPressure(l)) }, l, false)), lidWords(torn, 1, false), lidWords(under(), 0, true), lidWords(under(), 0.4, true), lidWords(thinOut, 1, true), ...[0, 0.3, 0.6, 1].map(thickWords), ...[0, 0.4, 1, 3, 6.4, 7.8].map(deepWords), ...ERUPTIONS.map(e => sizeWords(e.id))]
    for (const w of all) { expect(w.title.length, w.title).toBeLessThanOrEqual(14); expect(w.text.length, w.text).toBeLessThanOrEqual(66) } for (const n of notes) expect(n.text.length, n.title).toBeLessThanOrEqual(110)
  })
})
