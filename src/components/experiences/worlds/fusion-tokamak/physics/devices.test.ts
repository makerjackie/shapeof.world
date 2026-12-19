// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { DEVICE_SOURCES, EAST, ITER, RECORDS, figureValue, type Figure } from './devices.ts'
import { DEUTERON, ELECTRON, TRITON, electronvoltsFromKelvin } from './species.ts'
import { gyroFrequency } from './textbook.ts'

function figures(device: Record<string, unknown>): Array<[string, Figure]> {
  const found: Array<[string, Figure]> = []
  const visit = (value: unknown, path: string) => {
    if (!value || typeof value !== 'object') return
    if ('value' in value && 'source' in value) {
      found.push([path, value as Figure])
      return
    }
    for (const [key, child] of Object.entries(value)) visit(child, `${path}.${key}`)
  }
  visit(device, '')
  return found
}

describe('device parameters', () => {
  it('give every figure a unit, a known source and a status', () => {
    for (const device of [EAST, ITER]) {
      const list = figures(device)
      expect(list.length).toBeGreaterThan(10)
      for (const [path, figure] of list) {
        expect(figure.unit, path).toBeTruthy()
        expect(figure.source.length, path).toBeGreaterThan(0)
        for (const id of figure.source) expect(DEVICE_SOURCES[id], `${path} -> ${id}`).toBeDefined()
        expect(['checked', 'secondary', 'to-verify']).toContain(figure.status)
      }
    }
    for (const source of Object.values(DEVICE_SOURCES)) expect(source.url).toMatch(/^https?:\/\//)
  })

  it('ITER: R0 / a = 3.1, and the deuteron cyclotron frequency at 5.3 T (40.4 MHz) sits in the 40-55 MHz ICRH band', () => {
    expect(figureValue(ITER.majorRadius) / figureValue(ITER.minorRadius)).toBeCloseTo(3.1, 10)
    const fD = gyroFrequency(DEUTERON, figureValue(ITER.toroidalField))
    expect(fD / 1e6).toBeCloseTo(40.42, 2)
    const [low, high] = ITER.icrhBand.value
    expect(fD).toBeGreaterThanOrEqual(low)
    expect(fD).toBeLessThanOrEqual(high)
    // Tritium's second harmonic (53.9 MHz) is in the band too.
    expect(2 * gyroFrequency(TRITON, 5.3)).toBeGreaterThan(low)
    expect(2 * gyroFrequency(TRITON, 5.3)).toBeLessThan(high)
  })

  it('ITER: 170 GHz electron-cyclotron waves resonate where B = 6.07 T, at R = 5.41 m inside the plasma', () => {
    const f = figureValue(ITER.ecrhFrequency)
    const Bres = (2 * Math.PI * f * ELECTRON.mass) / Math.abs(ELECTRON.charge)
    expect(Bres).toBeCloseTo(6.073, 3)
    const R = (figureValue(ITER.toroidalField) * figureValue(ITER.majorRadius)) / Bres
    expect(R).toBeCloseTo(5.41, 2)
    expect(R).toBeGreaterThan(figureValue(ITER.majorRadius) - figureValue(ITER.minorRadius))
  })

  it('EAST: 140 GHz needs 5.0 T at the fundamental, above the 3.5 T field, so it works at the second harmonic, 2.5 T', () => {
    const f = figureValue(EAST.ecrhFrequency)
    const Bres = (2 * Math.PI * f * ELECTRON.mass) / Math.abs(ELECTRON.charge)
    expect(Bres).toBeCloseTo(5.0, 1)
    expect(Bres).toBeGreaterThan(figureValue(EAST.toroidalField))
    expect(Bres / 2).toBeLessThan(figureValue(EAST.toroidalField))
  })

  it('ITER target 150 million degC is 12.9 keV and ten times the 15 million degC of the Sun core (ITER wording)', () => {
    const value = figureValue(ITER.targetTemperature)
    expect(electronvoltsFromKelvin(value + 273.15) / 1e3).toBeCloseTo(12.926, 3)
    expect(value / 1.5e7).toBe(10)
  })
})

describe('records', () => {
  it('every record states its scope in both languages, a date and a known source', () => {
    for (const record of RECORDS) {
      expect(record.metricZh.length, record.id).toBeGreaterThan(3)
      expect(record.metricEn.length, record.id).toBeGreaterThan(3)
      expect(record.noteZh.length, record.id).toBeGreaterThan(3)
      expect(record.date).toMatch(/^\d{4}/)
      for (const id of record.source) expect(DEVICE_SOURCES[id]).toBeDefined()
    }
  })

  it('keeps the C0 numbers: EAST 1066 s H-mode, WEST 2322 s discharge, HH70 claim marked secondary', () => {
    const byId = new Map(RECORDS.map((record) => [record.id, record]))
    expect(byId.get('east-h-mode-1066s')?.value).toBe(1066)
    expect(byId.get('west-2322s')?.noteEn).toContain('2,322 s')
    expect(byId.get('west-2322s')?.date).toBe('2026-12-10')
    expect(byId.get('hh70-19835s')?.status).toBe('secondary')
  })

  it('says whose temperature it is whenever a record quotes one', () => {
    for (const record of RECORDS) {
      const quotesTemperature = /度/.test(record.noteZh) || /degree/i.test(record.noteEn)
      if (!quotesTemperature) continue
      expect(/电子|离子|没有说明/.test(record.noteZh), record.id).toBe(true)
    }
  })
})
