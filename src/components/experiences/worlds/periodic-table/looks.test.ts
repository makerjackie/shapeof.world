import { describe, expect, it } from 'vitest'
import { elements, sameFamily } from './element-model'
import { celsiusAt, ember, factsOf, isLit, kinOf, measures, phase, placeOf, prints, readTemperature, ROOM, shades, short, valueOf } from './looks'
import { elementPhotos } from './photo-data'

const by = (symbol: string) => elements.find(e => e.symbol === symbol)!
const at = (celsius: number, state: string) => elements.filter(e => phase(e.symbol, celsius) === state).map(e => e.symbol)

describe('heating the whole cabinet', () => {
  it('starts with two liquids and eleven gases at room temperature', () => {
    expect(at(ROOM, 'liquid')).toEqual(['Br', 'Hg'])
    expect(at(ROOM, 'gas')).toEqual(['H', 'He', 'N', 'O', 'F', 'Ne', 'Cl', 'Ar', 'Kr', 'Xe', 'Rn'])
  })
  it('melts gallium in the hand and leaves tungsten as the last solid metal', () => {
    expect(phase('Ga', 29)).toBe('solid')
    expect(phase('Ga', 35)).toBe('liquid')
    expect(at(3300, 'solid')).toEqual(['C', 'W'])
    expect(at(3850, 'solid')).toEqual([])
  })
  it('lets carbon and arsenic skip the liquid', () => {
    for (const symbol of ['C', 'As']) for (let c = -260; c < 5700; c += 20) expect(phase(symbol, c)).not.toBe('liquid')
  })
  it('makes no claim where nothing has been measured', () => {
    expect(phase('Og', 20)).toBe('unknown')
    expect(phase('Rf', 5000)).toBe('unknown')
    expect(phase('Md', ROOM)).toBe('unknown')
    // Californium has a measured melting point but no boiling point.
    expect(phase('Cf', 800)).toBe('solid')
    expect(phase('Cf', 2000)).toBe('unknown')
  })
  it('never cools an element back while the slider goes up', () => {
    const order = { solid: 0, liquid: 1, gas: 2, unknown: 3 }
    for (const e of elements) {
      let last = 0
      for (let i = 0; i <= 200; i++) {
        const now = order[phase(e.symbol, celsiusAt(i / 200))]
        expect(now, e.symbol).toBeGreaterThanOrEqual(last)
        last = now
      }
    }
  })
  it('covers liquid helium to boiling rhenium, and reads back the same place', () => {
    expect(celsiusAt(0)).toBeLessThan(-268.9)
    expect(celsiusAt(1)).toBeGreaterThan(5596)
    for (const c of [-200, ROOM, 1000, 3422]) expect(celsiusAt(placeOf(c))).toBeCloseTo(c, 6)
    expect(readTemperature(1238)).toBe(1240)
    expect(readTemperature(29.76)).toBe(30)
  })
  it('gives a colour at every temperature', () => {
    for (const c of [-273, 0, 480, 700, 1500, 9000]) expect(ember(c)).toMatch(/^rgb\(\d+ \d+ \d+\)$/)
  })
})

describe('families and measures', () => {
  it('has a line for all 118 and keeps hydrogen apart from the metals below it', () => {
    for (const e of elements) { const note = kinOf(e); expect(note.zh && note.en && note.name.zh && note.name.en, e.symbol).toBeTruthy() }
    const lit = (of: string) => elements.filter(e => isLit(e, 'family', sameFamily, by(of))).map(e => e.symbol)
    expect(lit('H')).toEqual(['H'])
    expect(lit('Na')).toEqual(['Li', 'Na', 'K', 'Rb', 'Cs', 'Fr'])
    expect(lit('Ne')).toEqual(['He', 'Ne', 'Ar', 'Kr', 'Xe', 'Rn', 'Og'])
    expect(lit('U')).toHaveLength(15)
  })
  it('matches what each note says about the extremes', () => {
    const top = (id: typeof measures[number]['id']) => elements.filter(e => valueOf(e, id) !== null)
      .sort((a, b) => valueOf(b, id)! - valueOf(a, id)!).slice(0, 2).map(e => e.symbol)
    expect(top('density')).toEqual(['Os', 'Ir'])
    expect(top('electronegativity')[0]).toBe('F')
    expect(top('ionization')[0]).toBe('He')
    expect(top('boil')).toEqual(['Re', 'W'])
    expect(top('melt')).toContain('W')
  })
  it('opens each view on a piece from its darkest corner, never on an empty case', () => {
    for (const { id, first } of measures) {
      expect(elementPhotos[first].kind, id).not.toBe('diagram')
      expect(shades(id).get(first), id).toBeGreaterThan(.75)
    }
  })
  it('gives one figure per element wherever it is shown', () => {
    expect([factsOf('Cu')!.density, valueOf(by('Cu'), 'density')]).toEqual([8.96, 8.96])
    expect([factsOf('Bi')!.density, valueOf(by('Bi'), 'density')]).toEqual([9.79, 9.79])
    expect(factsOf('Os')!.density).toBe(22.57)
  })
  it('shades from 0 to 1 and prints short numbers', () => {
    for (const { id } of measures) for (const shade of shades(id).values()) { expect(shade).toBeGreaterThanOrEqual(0); expect(shade).toBeLessThanOrEqual(1) }
    expect([3421.85, 22.57, 3.44, .0001785].map(short)).toEqual(['3422', '22.6', '3.44', '0.00018'])
  })
  it('hangs prints only for real elements', () => {
    for (const symbol of prints) expect(by(symbol), symbol).toBeDefined()
  })
})
