import { describe, expect, it } from 'vitest'

import { about, change, headline, KM_A_DAY, late } from './facts'
import { EDGES, GATES, homeward, LANES, PLACES, voyage, type GateId } from './network'

const shut = (...gates: GateId[]) => new Set<GateId>(gates)
const lane = (id: string) => LANES.find(item => item.id === id)!
const miles = (from: string, to: string, ...gates: GateId[]) => voyage(from, to, shut(...gates))!.km / 1.852
const through = (from: string, to: string, ...gates: GateId[]) => voyage(from, to, shut(...gates))?.legs.map(({ edge }) => edge.gate).filter(Boolean)
const places = (from: string, to: string, ...gates: GateId[]) => voyage(from, to, shut(...gates))!.legs.flatMap(({ edge }) => [edge.a, edge.b])

describe('sea lanes', () => {
  it('stands every gate on exactly one leg, inside that leg', () => {
    for (const gate of GATES) {
      const [edge, ...more] = EDGES.filter(item => item.gate === gate)
      expect(more).toHaveLength(0)
      expect(edge.gateAt).toBeGreaterThan(20)
      expect(edge.gateAt).toBeLessThan(edge.km - 20)
    }
  })
  it('joins legs only at known places, and keeps their points in order', () => {
    for (const edge of EDGES) {
      expect(PLACES[edge.a] && PLACES[edge.b]).toBeTruthy()
      for (let i = 1; i < edge.at.length; i++) expect(edge.at[i]).toBeGreaterThan(edge.at[i - 1])
      expect(edge.at.at(-1)).toBeCloseTo(edge.km, 0)
    }
  })
  it('measures Shanghai to Rotterdam within 4% of the published 10,600 and 13,800 nautical miles', () => {
    expect(Math.abs(miles('SHA', 'RTM') / 10_600 - 1)).toBeLessThan(.04)
    expect(Math.abs(miles('SHA', 'RTM', 'suez') / 13_800 - 1)).toBeLessThan(.04)
  })
  it('measures Shenzhen to Rotterdam within 4% of the 10,000 and 13,000 nautical miles UNCTAD gives', () => {
    expect(Math.abs(miles('SZX', 'RTM') / 10_000 - 1)).toBeLessThan(.04)
    expect(Math.abs(miles('SZX', 'RTM', 'suez') / 13_000 - 1)).toBeLessThan(.04)
  })
  it('takes the real ways round', () => {
    expect(through('SHA', 'RTM')).toEqual(['malacca', 'bab', 'suez'])
    for (const port of ['SZX', 'SHA', 'SIN']) expect(places(port, 'RTM', 'suez')).toContain('CAP')
    // With Malacca shut a ship for Europe goes between the islands of Indonesia and still uses Suez.
    expect(through('SHA', 'RTM', 'malacca')).toEqual(['bab', 'suez'])
    expect(through('SHA', 'NYC')).toEqual(['panama'])
    expect(through('SHA', 'NYC', 'panama')).toContain('suez')
    expect(places('SHA', 'NYC', 'panama', 'suez')).toContain('CAP')
  })
  it('leaves no way out of the Persian Gulf or the Black Sea', () => {
    expect(voyage('RAS', 'SHA', shut('hormuz'))).toBeNull()
    expect(voyage('ODS', 'SHA', shut('bosporus'))).toBeNull()
    expect(change(lane('gulf-cn'), shut('hormuz')).after).toBeNull()
  })
  it('never makes a voyage shorter by shutting something', () => {
    for (let bits = 0; bits < 1 << GATES.length; bits++) {
      const closed = new Set(GATES.filter((_, i) => bits >> i & 1))
      for (const { from, to } of LANES) {
        const now = voyage(from, to, closed), back = voyage(to, from, closed)
        expect(homeward(to, closed).get(from)?.cost ?? Infinity).toBeGreaterThanOrEqual(homeward(to, shut()).get(from)!.cost - 1e-6)
        expect(Math.abs((now?.km ?? 0) - (back?.km ?? 0))).toBeLessThan(1e-6)
        if (now) for (const { edge } of now.legs) expect(edge.gate && closed.has(edge.gate)).toBeFalsy()
      }
    }
    expect(homeward('RTM', shut()).get('RTM')!.km).toBe(0)
  })
})

describe('readouts', () => {
  it('makes 31 days into 41, ten days late, as UNCTAD has it', () => {
    const suez = change(lane('cn-nwe'), shut('suez'))
    expect(suez.after! - suez.before).toBeCloseTo(suez.km / KM_A_DAY, 6)
    expect([suez.before, suez.after!].map(Math.round)).toEqual([31, 41])
    expect(late(suez)).toBe(10)
    expect(late(change(lane('gulf-cn'), shut('hormuz')))).toBeNull()
  })
  it('talks about a voyage that used the gate shut last', () => {
    expect(headline(shut('suez', 'panama'), 'panama')!.lane.id).toBe('cn-usec')
    expect(headline(shut('hormuz'), 'hormuz')!.after).toBeNull()
    expect(headline(shut(), null)).toBeNull()
    for (const gate of GATES) expect(headline(shut(gate), gate)).not.toBeNull()
  })
  it('rounds to two figures', () => { expect([6023, 697, 48, 0].map(about)).toEqual([6000, 700, 48, 0]) })
})
