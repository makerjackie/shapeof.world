import { describe, expect, it } from 'vitest'
import { blastRadius, bounces, drop, dropVolume, kept, left, machines, photons, rayleigh, sheetRadius, sheetThickness, sizes, spacing, stackReflectivity, yieldOf } from './model'

describe('tin drops', () => {
  it('fly 1.6 mm apart', () => expect(spacing).toBeCloseTo(1600, 6))
  it('are as wide as the main beam when it fires', () => expect(sheetRadius(drop.gap) * 2).toBeGreaterThan(390))
  it('are then thinner than a flu virus', () => { const thick = sheetThickness(sheetRadius(drop.gap)); expect(thick).toBeGreaterThan(70); expect(thick).toBeLessThan(sizes.virus * 1e9) })
  it('use about 0.3 kg of tin a day', () => { const kilos = dropVolume * 1e-12 * drop.density * drop.perSecond * 86400 / 1000; expect(kilos).toBeGreaterThan(0.28); expect(kilos).toBeLessThan(0.33) })
  it('give the most light when the sheet fits the beam', () => {
    const at = (radius: number) => yieldOf({ radius, tilt: 0, flattened: true })
    expect(at(200)).toBeCloseTo(0.06, 3); expect(at(60)).toBeLessThan(at(200)); expect(at(230)).toBeLessThan(at(200)); expect(yieldOf({ radius: 13.5, tilt: 0, flattened: false })).toBe(0.01)
  })
  it('lose tin from the sheet if the main shot waits', () => { expect(kept(drop.gap)).toBe(1); expect(kept(7)).toBeLessThan(0.6) })
  it('push a blast one to two centimetres wide in a microsecond', () => { expect(blastRadius(1)).toBeGreaterThan(10); expect(blastRadius(1)).toBeLessThan(20); expect(blastRadius(0.1)).toBeLessThan(6) })
})

describe('mirrors', () => {
  it('need dozens of layers', () => { expect(stackReflectivity(1)).toBeLessThan(0.01); expect(stackReflectivity(40)).toBeGreaterThan(0.71); expect(stackReflectivity(40)).toBeLessThan(0.75); expect(stackReflectivity(60) - stackReflectivity(50)).toBeLessThan(0.01) })
  it('leave one or two per cent', () => { expect(left(bounces)).toBeCloseTo(0.0198, 3); expect(left(bounces, 0.67)).toBeCloseTo(0.0122, 3) })
})

describe('resolution', () => {
  it('fits what the makers quote with a k₁ between 0.26 and 0.33', () => {
    for (const { wave, aperture, finest } of Object.values(machines)) { const k1 = finest * aperture / wave; expect(k1).toBeGreaterThan(0.26); expect(k1).toBeLessThan(0.33); expect(rayleigh(0.25, wave, aperture)).toBeLessThan(finest) }
  })
  it('has fourteen times fewer photons in EUV', () => { expect(photons(30, 13.5)).toBeCloseTo(20.4, 0); expect(photons(30, 193) / photons(30, 13.5)).toBeCloseTo(14.3, 1) })
})
