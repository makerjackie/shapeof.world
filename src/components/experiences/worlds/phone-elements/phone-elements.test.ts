import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import english from '~/i18n/experience-en-overrides/phone-elements.json'
import entry from '~/data/worlds/catalog/chem-materials/phone-elements'
import { ball, GRAM, HEAPS, inCell, MEASURED, ORE, oreKg, PHONE, ROCK, rockAll, rockFor } from './numbers'
import * as words from './words'

const heap = (id: string) => HEAPS.find(h => h.id === id)!
const page = JSON.stringify(words)

describe('phone elements', () => {
  it('adds up to the phone that was measured', () => {
    expect(PHONE.metal + PHONE.glass + PHONE.plastic).toBe(PHONE.whole)
    // Everything on the slab weighs less than the phone: the oxygen, the liquid and the glue of the battery are left out.
    const all = HEAPS.reduce((sum, h) => sum + h.grams, 0); expect(all).toBeGreaterThan(130); expect(all).toBeLessThan(PHONE.whole)
    expect(inCell.cobalt).toBeCloseTo(9.58, 1); expect(inCell.lithium).toBeCloseTo(1.13, 1)
  })
  it('counts the rock behind one phone', () => {
    expect(MEASURED.palladium).toBe(0.0004)
    expect(rockAll).toBeCloseTo(40.680383, 5)
    expect(rockAll.toFixed(1)).toBe('40.7')
    expect(rockFor('gold')).toBeCloseTo(19.2, 1); expect(rockFor('gold') / rockAll).toBeGreaterThan(0.45); expect(rockFor('gold') / rockAll).toBeLessThan(0.5)
    expect(oreKg.reduce((a, b) => a + b, 0)).toBeCloseTo(rockAll, 9); for (const id of Object.keys(ROCK) as (keyof typeof ROCK)[]) if (id !== 'gold') expect(rockFor(id)).toBeLessThan(rockFor('gold'))
    // The stones in the picture were made from the same weights.
    const drawn = JSON.parse(readFileSync(join(import.meta.dirname, 'tools/rock-kg.json'), 'utf8')) as Record<string, number>
    expect(ORE).toHaveLength(6)
    const names = ['Au', 'Co', 'Cu', 'Li', 'Sn', 'Ag', 'rest']
    names.forEach((name, i) => expect(drawn[name]).toBeCloseTo(oreKg[i], 3))
  })
  it('packs the calculated mass into each group of stones', () => {
    const { names, count } = JSON.parse(readFileSync(join(import.meta.dirname, 'art/rocks.json'), 'utf8')) as { names: string[]; count: number }
    const packed = readFileSync(join(import.meta.dirname, 'art/rocks.bin'))
    expect(names).toEqual(['Au', 'Co', 'Cu', 'Li', 'Sn', 'Ag', 'rest'])
    const kg = names.map(() => 0)
    for (let i = 0; i < count; i++) {
      // tools/rocks.py stores the radius of an equal-volume sphere in decimetres.
      const radius = packed.readUInt16LE(2 * (14 * count + i)) / 65535
      const group = packed.readUInt16LE(2 * (15 * count + i))
      kg[group] += 2.7 * (4 / 3) * Math.PI * radius ** 3
    }
    kg.forEach((mass, i) => expect(mass).toBeCloseTo(oreKg[i], 2))
    expect(kg.reduce((sum, mass) => sum + mass, 0)).toBeCloseTo(rockAll, 2)
  })
  it('draws the gold as a grain under a millimetre', () => {
    const across = ball(heap('gold').grams, heap('gold').dense) * 10; expect(across).toBeCloseTo(0.85, 1); expect(across).toBeLessThan(1)
    expect(ball(8, 1)).toBeCloseTo(2.4814, 3)
  })
  it('backs up the numbers in the text', () => {
    expect(Math.round(1000 / GRAM.inOre / 10) * 10).toBe(GRAM.ore); expect(Math.round(1 / MEASURED.gold)).toBe(GRAM.phones); expect(Math.round(GRAM.inPhones / GRAM.inOre)).toBe(17)
    for (const bit of ['330 公斤', '159 部', '17 倍', '6.3 毫克', '0.7 毫克', '大约 22 克', '169 克', '40 公斤']) expect(page).toContain(bit)
    expect(heap('indium').grams * 1000).toBeCloseTo(5.5)
    expect(words.pulls.in.much).toBe('屏幕约 0.7 毫克')
    // A tonne of phones without batteries holds as much gold as the study says.
    expect(MEASURED.gold * 1e6 / (PHONE.whole - PHONE.battery)).toBeGreaterThan(50); expect(MEASURED.gold * 1e6 / (PHONE.whole - PHONE.battery)).toBeLessThan(53)
    for (const text of [entry.payoff, entry.translations.en.payoff]) { expect(text).toMatch(/169/); expect(text).toMatch(/6\.3/); expect(text).toMatch(/17/) }
  })
  it('has English for every line', () => {
    const lines: string[] = [], dig = (v: unknown) => { if (typeof v === 'string') lines.push(v); else if (v && typeof v === 'object') Object.values(v).forEach(dig) }; dig(words)
    const source = readFileSync(join(import.meta.dirname, 'PhoneElements.tsx'), 'utf8'); for (const [, line] of source.matchAll(/tx\('([^']+)'\)/g)) lines.push(line)
    const known = new Set(Object.keys(english)); expect(lines.filter(l => /[\u4e00-\u9fff]/.test(l) && !known.has(l))).toEqual([])
  })
})
