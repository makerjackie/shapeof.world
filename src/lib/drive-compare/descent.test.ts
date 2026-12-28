import { describe, expect, it } from 'vitest'
import { decodeShareState, encodeShareState } from '~/lib/share-state'
import { DEMO_INPUT, Descent, HILL, HZ, INPUT_HZ, SAMPLES, balanceWh, driveLink, frameAt,
  initialWh, readInputs, resultAt, runDescent, shareInputs, slotAt } from './index'
import { CAR, storedEnergyWh } from './vehicle'

const shot = (at: number, value: number) => [...Array<number>(at * INPUT_HZ).fill(0), value]

describe('The same hill, including the part after the sign', () => {
  it('requires a centre in the zone AND zero speed and admits more than one approach', () => {
    expect(resultAt(HILL.from, 0, 10)).toBe('parked')
    expect(resultAt(HILL.to, 0, 10)).toBe('parked')
    expect(resultAt(HILL.from - 1e-8, 0, 10)).toBe('early')
    expect(resultAt(HILL.to + 1e-8, 0, 10)).toBe('late')
    expect(resultAt(144, .0000001, 20)).toBe('timeout')
    expect(runDescent([1]).last.result).toBe('early')
    const coast = runDescent([0]).last
    expect(coast.result).toBe('past')
    expect(coast.metres).toBeCloseTo(210, 8)
    expect(coast.kineticWh).toBeGreaterThan(initialWh)
    expect(coast.recoveredWh).toBe(0)
    expect(runDescent(shot(3, .36)).last.result).toBe('late')
    expect(runDescent(shot(3, .42)).last.result).toBe('parked')
    expect(runDescent(shot(3, .46)).last.result).toBe('parked')
  })

  it('reproduces the released vehicle model at the same 90 Hz before making a comparison', () => {
    const a = runDescent(), b = runDescent(DEMO_INPUT, { soc: HILL.near })
    expect(a.last.metres).toBeCloseTo(149.232596, 5)
    expect(a.last.recoveredWh).toBeCloseTo(81.984193, 5)
    expect(b.last.recoveredWh).toBeCloseTo(14.746574, 5)
    expect(a.last.gravityWh).toBeCloseTo(47.371892, 5)
    expect(b.last.brakeC).toBeGreaterThan(a.last.brakeC)
    expect(b.last.frictionWh).toBeGreaterThan(a.last.frictionWh)
    expect(a.frames.map(f => [f.metres, f.speedKmh, f.pedal])).toEqual(b.frames.map(f => [f.metres, f.speedKmh, f.pedal]))
    expect(a.peak.time).toBe(3)
    expect(b.peak.time).toBe(a.peak.time)
    expect(a.peak.limited).toBe(false)
    expect(b.peak.limited).toBe(true)
    expect(a.peak.currentA).toBeLessThan(b.peak.currentA)
    expect(b.peak.currentA).toBeLessThan(0)
    expect(a.last.ice.engineWh).toBeGreaterThan(0)
    expect(a.last.ice).toEqual(b.last.ice)
    expect(a.peak.ice.engaged).toBe(true)
    expect(a.last.ice.engaged).toBe(false)
    expect(a.last.ice.rpm).toBe(0)
  })

  it('closes independent road, mechanical and electrochemical ledgers throughout the trace', () => {
    let worstEV = 0, worstICE = 0, excess = 0, mostCurrent = 0
    const samples = [[0], [1], [0.06], shot(3, .42), shot(3, .36), shot(1, .32),
      Array.from({ length: 180 }, (_, i) => i % 3 ? (i % 13) * .04 : 0)]
    for (const trace of samples) for (const soc of [0, .62, .98, 1]) for (const packC of [-20, 0, 26, 60]) {
      const run = runDescent(trace, { soc, packC })
      for (const f of run.frames) {
        const { electricError, combustionError, available } = balanceWh(f)
        worstEV = Math.max(worstEV, Math.abs(electricError))
        worstICE = Math.max(worstICE, Math.abs(combustionError))
        excess = Math.max(excess, f.recoveredWh - available + f.kineticWh, -f.conversionWh, -f.frictionWh,
          -f.rollingWh, -f.dragWh, -f.ice.frictionWh, -f.ice.engineWh, -f.soc, f.soc - 1)
        mostCurrent = Math.max(mostCurrent, Math.abs(f.currentA * f.voltage / 1000 - f.car.power))
      }
      expect(run.last.car.storedWh - storedEnergyWh(soc)).toBeCloseTo(balanceWh(run.last).net, 6)
      expect(run.frames.length).toBeLessThanOrEqual(HZ * HILL.seconds + 1)
      if (soc === 1 || packC === -20 || packC === 60) expect(run.last.recoveredWh).toBe(0)
      expect(run.last.car.wheelAngle * CAR.radius).toBeCloseTo(run.last.metres, 9)
    }
    expect(excess).toBeLessThan(1e-7)
    expect(mostCurrent).toBeLessThan(1e-9)
    expect(worstEV).toBeLessThan(1e-7)
    expect(worstICE).toBeLessThan(1e-7)
  })

  it('stays terminal even under repeated inputs, backwards seeks or a malformed control', () => {
    const s = new Descent({ soc: NaN, packC: Infinity })
    s.sample(NaN)
    s.step()
    expect(s.view().pedal).toBe(0)
    for (let i = 0; i < HZ * 5; i++) { s.sample(12); s.step() }
    const frozen = s.view()
    for (let i = 0; i < HZ; i++) { s.sample(i % 2); s.step() }
    expect(s.view()).toEqual(frozen)
    const r = runDescent()
    expect(frameAt(r, 7).time).toBe(7)
    expect(frameAt(r, -1).time).toBe(0)
    expect(frameAt(r, NaN).time).toBe(0)
    expect(frameAt(r, 99)).toBe(r.last)
    expect(frameAt(r, 7)).toEqual(runDescent().frames[7 * HZ])
  })
})

describe('Share only a bounded set of decisions', () => {
  it('preserves every effective pulse from short presets through a rapid full-length drag', () => {
    const patterns = [[0], [1], DEMO_INPUT, [...DEMO_INPUT, .42, .42],
      Array.from({ length: SAMPLES }, (_, i) => ((i * 23) % 51) / 50)]
    for (const input of patterns) {
      const state = shareInputs(input)
      const packed = encodeShareState(state)
      expect(packed.length).toBeLessThan(200)
      expect(Object.keys(state).length).toBeLessThanOrEqual(3)
      const restored = readInputs(decodeShareState(packed))
      const original = runDescent(input)
      expect(runDescent(restored).last).toEqual(original.last)
      for (const t of [0, 1, 3, 4.5, 8, 18]) {
        const slot = slotAt(t * HZ)
        expect(restored[Math.min(slot, restored.length - 1)]).toBe(input[Math.min(slot, input.length - 1)])
      }
    }
    expect(shareInputs(DEMO_INPUT)).toEqual({ p: '0x27-42' })
    for (const p of ['~', '~-', '~zzz', '0x181', '0x2-3', '100x0', '102', 'NaN', '1'.repeat(600), '2-2-2-']) {
      expect(readInputs({ p })).toEqual(DEMO_INPUT)
    }
  })

  it('uses the public locale and state protocol for all three worlds', () => {
    for (const id of ['car-teardown', 'electric-car', 'ev-battery'] as const) for (const lang of ['en', 'zh'] as const) {
      const url = new URL(driveLink(id, lang, DEMO_INPUT), 'https://example.invalid')
      expect(url.pathname).toBe((lang === 'zh' ? '/zh/' : '/') + id)
      expect(readInputs(decodeShareState(url.searchParams.get('s')))).toEqual(DEMO_INPUT)
    }
  })
})
