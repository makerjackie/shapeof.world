import { describe, expect, it } from 'vitest'
import { DEMO_INPUT, driveLink, HILL, runDescent, SAMPLES } from '~/lib/drive-compare'
import { decodeShareState, encodeShareState, SHARE_STATE_PARAM } from '~/lib/share-state'
import { experiment, focus, restore, setup, share } from './lab'
import { adjustRecovery, compareRecovery, incomingAmps, limitingCondition, otherWheelKW } from './recovery'

describe('One braking input, two packs', () => {
  it('probes the same instant for the same wheel load and changes only starting charge', () => {
    const warm = compareRecovery(DEMO_INPUT)
    const near = adjustRecovery(warm,'soc',HILL.near)
    const a = warm.selected, b = near.selected
    expect(near.reference).toBe(a)
    expect(a.startC).toBe(b.startC)
    expect(a.peak.time).toBe(b.peak.time)
    expect(a.peak.speedKmh).toBe(b.peak.speedKmh)
    expect(a.peak.brakeKW).toBe(b.peak.brakeKW)
    expect(a.peak.limited).toBe(false)
    expect(b.peak.limited).toBe(true)
    expect(limitingCondition(a)).toBeNull()
    expect(limitingCondition(b)).toBe('soc')
    expect(a.peak.regenKW).toBeGreaterThan(b.peak.regenKW)
    expect(incomingAmps(a.peak)).toBeGreaterThan(incomingAmps(b.peak))
    expect(a.peak.frictionKW).toBeLessThan(b.peak.frictionKW)
    expect(a.recoveredWh).toBeGreaterThan(b.recoveredWh)
    expect(b.recoveredWh).toBe(runDescent(DEMO_INPUT,{soc:HILL.near}).last.recoveredWh)
  })

  it('changes only temperature, including when charge is already high', () => {
    for (const soc of [HILL.soc, HILL.near]) {
      const warm = compareRecovery(DEMO_INPUT,soc)
      const mild = adjustRecovery(warm,'temp',0)
      const cold = adjustRecovery(mild,'temp',-10)
      expect(cold.axis).toBe('temp')
      expect(cold.selected.startSoc).toBe(soc)
      expect(cold.reference).toBe(warm.selected)
      expect(mild.selected.recoveredWh).toBeGreaterThan(cold.selected.recoveredWh)
      expect(mild.selected.recoveredWh).toBeLessThan(warm.selected.recoveredWh)
      expect(cold.selected.recoveredWh).toBe(0)
      expect(limitingCondition(cold.selected)).toBe('temp')
      expect(limitingCondition(mild.selected)).toBe(soc===HILL.near ? 'both' : 'temp')
      expect(incomingAmps(cold.selected.peak)).toBe(0)
      expect(cold.selected.peak.frictionKW).toBeCloseTo(cold.selected.peak.brakeKW,9)
    }
  })

  it('balances wheel power separately from accessories drawing on a full or very cold pack', () => {
    for (const soc of [0,.62,.98,1]) for (const t of [-20,0,26,40]) {
      const { selected:{ peak:f, recoveredWh } } = compareRecovery(DEMO_INPUT,soc,t)
      expect(f.regenKW + f.frictionKW + otherWheelKW(f)).toBeCloseTo(f.brakeKW,8)
      expect(f.regenKW).toBeGreaterThanOrEqual(0)
      expect(otherWheelKW(f)).toBeGreaterThanOrEqual(0)
      if (soc === 1 || t === -20) {
        expect(incomingAmps(f)).toBe(0)
        expect(recoveredWh).toBe(0)
      }
    }
  })

  it('uses peak conditions for the ceiling and clips generation only when the request exceeds it', () => {
    for (const soc of [0,.62,.9,.91,.98,1]) for (const t of [-20,-8,0,16,26,38,40]) {
      const { selected:{ peak:f, limits:l } } = compareRecovery(DEMO_INPUT,soc,t)
      expect(l.charge).toBeGreaterThanOrEqual(0)
      expect(l.temperature).toBeGreaterThanOrEqual(0)
      expect(l.charge).toBeLessThanOrEqual(1)
      expect(l.temperature).toBeLessThanOrEqual(1)
      expect(l.ceilingKW).toBeCloseTo(l.motorKW*l.charge*l.temperature,10)
      expect(f.brakeKW-f.frictionKW).toBeCloseTo(Math.min(f.brakeKW,l.ceilingKW),8)
      expect(f.regenKW).toBeLessThanOrEqual(l.ceilingKW+1e-9)
      if (soc === .62) expect(l.charge).toBe(1)
      if (soc === .98) expect(l.charge).toBeLessThan(.2)
      if (t === 26) expect(l.temperature).toBe(1)
      if (t === -20) expect(l.temperature).toBe(0)
      if (t === 40) expect(l.temperature).toBeLessThan(1)
    }
    // Same sloping road and nearly full pack, but this request fits entirely
    // below the envelope. It must not be labelled as limited.
    const light = compareRecovery([.02],HILL.near).selected
    expect(light.limits.charge).toBeLessThan(1)
    expect(light.peak.brakeKW).toBeGreaterThan(0)
    expect(light.peak.brakeKW).toBeLessThan(light.limits.ceilingKW)
    expect(light.peak.frictionKW).toBeCloseTo(0,8)
    expect(light.peak.limited).toBe(false)
    expect(limitingCondition(light)).toBeNull()
  })

  it('keeps repeated braking aligned when current and heat change', () => {
    const mix = [0, .3, .3, 0, 0, .14, 0, .9, .5, .36]
    const test = compareRecovery(mix,.95,-5,'temp')
    for (const { peak, startSoc, startC, recoveredWh } of [test.selected,test.reference]) {
      const full = runDescent(mix,{soc:startSoc,packC:startC})
      expect(peak).toEqual(full.peak)
      expect(peak.time).toBeCloseTo(7/9,9)
      expect(peak.car.wheelAngle).toBe(test.selected.peak.car.wheelAngle)
      expect(recoveredWh).toBe(full.last.recoveredWh)
    }
  })

  it('also accepts a replay that never brakes and recovers nothing', () => {
    const { selected, reference } = compareRecovery([0])
    expect(selected.recoveredWh).toBe(0)
    expect(reference.recoveredWh).toBe(0)
    expect(selected.peak.brakeKW).toBe(0)
    expect(selected.limits.ceilingKW).toBeGreaterThan(0)
    expect(selected.peak.limited).toBe(false)
    expect(otherWheelKW(selected.peak)).toBeCloseTo(0,9)
  })
})

describe('Braking links and guide', () => {
  it('restores even a changing input and recomputes both results from conditions alone', () => {
    const input = Array.from({length:SAMPLES},(_,i)=>i%2 ? .22 : .44)
    const url = new URL(driveLink('ev-battery','zh',input),'https://example.org')
    const state = decodeShareState(url.searchParams.get(SHARE_STATE_PARAM))
    const first = restore({...state, wh:'123456', metal:'1'},true)
    expect(focus(first)).toBe('regen')
    expect(first.metal).toBe(0)
    expect(first.recovery!.selected.startSoc).toBe(HILL.near)
    expect(first.recovery!.selected.recoveredWh).toBe(runDescent(input,{soc:HILL.near}).last.recoveredWh)
    first.recovery = adjustRecovery(first.recovery!,'temp',4)
    const packed = encodeShareState(share(first))
    expect(packed).not.toContain('wh:')
    expect(packed.length).toBeGreaterThan(0)
    expect(packed.length).toBeLessThanOrEqual(600)
    const copy = restore(decodeShareState(packed),false)
    expect(copy.recovery!.input).toEqual(input)
    expect(copy.recovery!.axis).toBe('temp')
    expect(copy.recovery!.selected.recoveredWh).toBe(first.recovery.selected.recoveredWh)
    expect(copy.recovery!.reference.recoveredWh).toBe(first.recovery.reference.recoveredWh)
    expect(copy.still).toBe(false)
    expect(copy.playing).toBe(false)
  })

  it('keeps the request when leaving and revisiting, with no carry-over from charging', () => {
    const l = restore({mode:'charge',regen:'1',p:'0x12-60',soc:'-1',cellTemp:'350',axis:'bad'},false)
    expect(l.recovery!.selected.startSoc).toBe(0)
    expect(l.recovery!.selected.startC).toBe(40)
    expect(l.recovery!.axis).toBe('soc')
    const input = l.descent
    Object.assign(l,setup('metal',l),{ metal:.5 })
    expect(l.recovery).toBeNull()
    Object.assign(l,setup('regen',l))
    expect(l.recovery!.selected.startSoc).toBe(HILL.soc)
    expect(l.metal).toBe(0)
    Object.assign(l,experiment(l))
    expect(l.recovery!.selected.startSoc).toBe(HILL.near)
    expect(l.recovery!.input).toBe(input)
    expect(l.recovery!.selected.peak.time).toBeCloseTo(12/9,8)
    expect(focus(restore({mode:'charge',power:'1'},false))).toBe('metal')
    expect(focus(restore({mode:'charge',warmed:'1'},false))).toBe('warm')
    expect(focus(restore({mode:'inside',regen:'1',deep:'1'},false))).toBe('pedal')
  })
})
