import { describe, expect, it } from 'vitest'
import { aboveMoon, CORRECTION, DOCK, DROGUE, ENTRY, JETTISON, LUNAR_START, LUNAR_STOP, MAINS, REEF, riseAt, SM_DROP, SPLASH, TEI, UPRIGHT } from './arrival'
import { aperture, moduleGap } from './acts-return'
import { chapterAt, clockAt, flightAt, h, massAt, rideSeconds } from './mission'
import { returnAt, returnFrom, returnTo } from './where'

describe('from Tranquility Base back to the Pacific', () => {
  it('keeps the original landing and all return events on a reversible clock', () => {
    const events = [
      [219.8, LUNAR_START], [232, LUNAR_STOP], [237.4, DOCK], [239.62, JETTISON],
      [243.6, TEI.from], [248.3, TEI.to], [253.9, CORRECTION.from], [254.3, CORRECTION.to],
      [261.8, SM_DROP], [267.65, ENTRY], [281.2, DROGUE], [285.6, MAINS],
      [287.5, MAINS + REEF], [299, SPLASH], [305.3, UPRIGHT],
    ]
    for (const [t, get] of [...events, ...events.reverse()]) expect(clockAt(t / rideSeconds)).toBeCloseTo(get, 5)
    expect(chapterAt(216.999 / rideSeconds).chapter.id).toBe('land')
    expect(chapterAt(1).chapter.id).toBe('entry')
    expect(SPLASH).toBe(h(195, 18, 35))
    expect(flightAt(clockAt(1)).speed).toBe(0)
  })
  it('leaves the lower stage on the Moon and counts Columbia while joined', () => {
    expect(riseAt(LUNAR_START - 1).km).toBe(0)
    expect(riseAt(LUNAR_START + 20).km).toBeCloseTo(.31)
    expect(flightAt(LUNAR_STOP).moon).toBeCloseTo(18.52)
    expect(massAt(LUNAR_START - .01) - massAt(LUNAR_START)).toBeCloseTo(2.439, 2)
    expect(massAt(DOCK) - massAt(DOCK - .01)).toBeGreaterThan(16)
    expect(massAt(JETTISON - .01) - massAt(JETTISON)).toBeCloseTo(2.478, 2)
    expect(massAt(SPLASH)).toBeCloseTo(4.932, 2)
  })
  it('closes the docking rims once and separates the service module before entry', () => {
    expect(aperture(DOCK - 95)).toBeGreaterThan(7)
    expect(aperture(DOCK)).toBe(0)
    expect(aperture(JETTISON)).toBe(0)
    expect(aperture(JETTISON + 1)).toBeGreaterThan(.3)
    expect(moduleGap(SM_DROP)).toBe(0)
    expect(moduleGap(SM_DROP + 1)).toBeGreaterThan(.2)
    expect(moduleGap(SM_DROP + 20)).toBeGreaterThan(25)
  })
  it('passes the MSC-00171 departure, SM separation and atmospheric entry fixes', () => {
    const fps = .0003048
    expect(returnFrom).toBeCloseTo(TEI.to, 2)
    expect(returnTo).toBeCloseTo(ENTRY, 2)
    expect(aboveMoon(returnFrom)).toBe(true)
    expect(aboveMoon(SM_DROP)).toBe(false)
    expect(Math.abs(flightAt(returnFrom).speed / fps - 8589)).toBeLessThan(4)
    expect(Math.abs(flightAt(SM_DROP).speed / fps - 29615.5)).toBeLessThan(4)
    expect(Math.abs(flightAt(SM_DROP).earth / 1.852 - 1778.3)).toBeLessThan(.5)
    const r = returnAt(ENTRY), v = r.clone().sub(returnAt(ENTRY - .1)).multiplyScalar(10)
    expect(Math.abs(v.length() / fps - 36194.4)).toBeLessThan(3)
    expect(Math.asin(r.normalize().dot(v.normalize())) * 180 / Math.PI).toBeCloseTo(-6.48, 1)
    expect(flightAt(ENTRY - .01).earth).toBeCloseTo(121.92, 0)
  })
  it('lifts briefly before descending under two drogues and three mains', () => {
    expect(flightAt(ENTRY + 196).earth).toBeGreaterThan(flightAt(ENTRY + 95).earth)
    expect(flightAt(DROGUE).earth).toBeCloseTo(7.315)
    expect(flightAt(MAINS).earth).toBeCloseTo(3.048)
    expect(flightAt(SPLASH - 1).speed).toBeCloseTo(.009, 3)
    expect(flightAt(SPLASH).earth).toBe(0)
  })
})
