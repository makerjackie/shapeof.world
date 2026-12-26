import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { connect, decodeNetwork, reach, summarize } from './model'
import { angle, EARTH_KM, geographic, greatCircle, mapRuler, unit, wrap } from './sphere'
import { searchDirectory } from './search'
import names from './cities.zh.json'

const bytes = readFileSync(resolve(import.meta.dirname, '../../../../../public/assets/flow/nonstop-2014.bin'))
const net = decodeNetwork(bytes)
const airport = (code: string) => net.byCode.get(code)!

describe('OpenFlights snapshot', () => {
  it('matches the independently grouped pairs, not ticket listings', () => {
    expect(net.airports).toHaveLength(3214)
    expect(net.size).toBe(36906)
    expect(net.sharedOnly).toBe(3052)
    expect(net.airports.filter(port => !port.out.length)).toHaveLength(15)
    expect(net.airports.reduce((n, port) => n + port.incoming, 0)).toBe(net.size)
    const oneWay = net.airports.reduce((n, port) => n + port.out.filter(link => !link.to.out.some(l => l.to === port)).length, 0)
    expect(oneWay).toBe(810)
  })
  it('preserves historical codes even where the newer airport file disagrees', () => {
    expect(airport('IST').name).toMatch(/Atat/i)
    expect(airport('INC').city).toBe('Yinchuan')
    expect(airport('BER')).toBeUndefined()
  })
  it('rejects corrupt responses instead of displaying a partial graph', () => {
    for (const length of [0, 5, 123, bytes.length - 1]) expect(() => decodeNetwork(bytes.subarray(0, length))).toThrow()
    expect(() => decodeNetwork(new Uint8Array(bytes.length))).toThrow()
    expect(() => decodeNetwork(Buffer.concat([bytes, Buffer.of(0)]))).toThrow()
    const prefixed = Buffer.concat([Buffer.of(6), bytes])
    expect(decodeNetwork(prefixed.subarray(1)).size).toBe(net.size)
  })
  it.each([
    ['ATL', 217, 153, 43, 35], ['LHR', 170, 7, 77, 0], ['PEK', 204, 110, 52, 0], ['SIN', 124, 0, 40, 0],
  ] as const)('counts outgoing destinations from %s', (id, total, local, regions, sharedOnly) => {
    expect(summarize(airport(id))).toMatchObject({ total, local, regions, sharedOnly })
  })
  it('supports Chinese names, historical codes, spelling variants, accents and multi-airport cities', () => {
    const search = searchDirectory(net)
    expect(Object.keys(names).every(k => net.byCode.has(k))).toBe(true)
    for (const [name, code] of [['西安','XIY'], [' xIAn ', 'XIY'], ['长沙','CSX'], ['ningbo','NGB'], ['JfK','JFK'], ['Zürich','ZRH']]) {
      expect(search(name)[0]?.code).toBe(code)
    }
    expect(search('上海').slice(0, 2).map(x => x.code).sort()).toEqual(['PVG','SHA'])
    expect(search('')).toHaveLength(net.airports.length)
    expect(search('unlisted airport')).toHaveLength(0)
  })
})

describe('removing just one airport', () => {
  it('minimizes legs first, then spherical distance, and counts ties before the distance tiebreak', () => {
    const start = airport('WUH'), end = airport('JFK')
    for (const [closed, via, alternatives, km] of [[undefined,'PEK',6,12034],['PEK','ICN',5,12437]] as const) {
      const path = connect(net, start, end, closed && airport(closed))!
      expect(path.stops.map(a => a.code)).toEqual(['WUH',via,'JFK'])
      expect(path.alternatives).toBe(alternatives)
      expect(Math.round(path.km)).toBe(km)
    }
  })
  it('includes a feeder once and excludes the origin, even with reciprocal links', () => {
    const start = airport('ENH'), end = airport('JFK'), closed = airport('WUH')
    expect(reach(start)).toEqual({ direct: 1, total: 65 })
    expect(reach(start, closed)).toEqual({ direct: 0, total: 0 })
    expect(connect(net, start, end)?.stops.map(a => a.code)).toEqual(['ENH', 'WUH', 'PEK', 'JFK'])
    expect(connect(net, start, end, closed)).toBeNull()
    expect(connect(net, start, end, start)).toBeNull()
    expect(connect(net, start, end, end)).toBeNull()
    expect(connect(net, start, start)).toMatchObject({ stops: [start], km: 0, alternatives: 1 })
  })
  it('keeps evidence and the absence of evidence distinct', () => {
    const a = airport('ABY'), b = airport('LHR')
    expect(connect(net, a, b)).toMatchObject({ shared: 1, alternatives: 1 })
    expect(connect(net, a, b, undefined, true)).toBeNull()
    const isolated = airport('AGN')
    expect(isolated.incoming).toBeGreaterThan(0)
    expect(connect(net, isolated, b)).toBeNull()
  })
})

describe('sphere and flat-map experiment', () => {
  it('unrolls the date line and measures the map path on the same globe', () => {
    expect(wrap(-358)).toBe(2)
    const a = { lat: 0, lon: 179 }, b = { lat: 0, lon: -179 }
    expect(Math.abs(mapRuler(a, b).at(.5).lon)).toBe(180)
    expect(mapRuler(a, b).km).toBeCloseTo(EARTH_KM * angle(unit(a),unit(b)), 6)
  })
  it('measures the demonstrator distances and the northern bend', () => {
    const a = airport('HKG'), b = airport('JFK'), arc = greatCircle(a.point, b.point)
    expect(Math.round(arc.radians * EARTH_KM)).toBe(12970)
    expect(Math.round(mapRuler(a, b).km)).toBe(16399)
    expect(geographic(arc.at(.5)).lat).toBeCloseTo(79, 0)
    expect(arc.at(0)).toEqual(a.point)
    expect(arc.at(1)).toEqual(b.point)
  })
  it('keeps even degenerate and antipodal examples finite', () => {
    for (const d of [0, .000001, 169, 179.99999, 180]) {
      const a = unit({ lon: 0, lat: 0 }), b = unit({ lon: d, lat: 0 }), arc = greatCircle(a, b)
      for (const t of [0, .01, .5, .99, 1]) {
        expect(Math.hypot(...arc.at(t))).toBeCloseTo(1, 6)
        expect(angle(a, arc.at(t))).toBeCloseTo(arc.radians * t, 5)
      }
    }
  })
})
