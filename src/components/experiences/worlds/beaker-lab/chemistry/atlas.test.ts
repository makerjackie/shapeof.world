import { describe, expect, it } from 'vitest'
import { reaction, type ReactionId } from './atlas'

// Independent stoichiometric audit. Charge q is tallied alongside each element.
// Solvent unchanged on both sides is omitted, except in the explicit pH model.
type Counts = Record<string, number>
const formulas: Record<string, Counts> = {
  H2O: { H: 2, O: 1 }, H3O: { H: 3, O: 1, q: 1 }, OH: { O: 1, H: 1, q: -1 },
  Na: { Na: 1, q: 1 }, Cl: { Cl: 1, q: -1 }, Cu: { Cu: 1, q: 2 },
  SO4: { S: 1, O: 4, q: -2 }, CuOH2: { Cu: 1, O: 2, H: 2 },
  Fe3: { Fe: 1, q: 3 }, FeOH3: { Fe: 1, O: 3, H: 3 },
  FeMetal: { Fe: 1 }, Fe2: { Fe: 1, q: 2 }, CuMetal: { Cu: 1 },
  CaCO3: { Ca: 1, C: 1, O: 3 }, Ca: { Ca: 1, q: 2 }, CO2: { C: 1, O: 2 },
  MnO2: { Mn: 1, O: 2 }, H2O2: { H: 2, O: 2 }, O2: { O: 2 },
  HCO3: { H: 1, C: 1, O: 3, q: -1 }, Ag: { Ag: 1, q: 1 },
  NO3: { N: 1, O: 3, q: -1 }, AgCl: { Ag: 1, Cl: 1 },
  // Formal input compounds.
  HCl: { H: 1, Cl: 1 }, NaOH: { Na: 1, O: 1, H: 1 },
  CuSO4: { Cu: 1, S: 1, O: 4 }, FeCl3: { Fe: 1, Cl: 3 },
  CaOH2: { Ca: 1, O: 2, H: 2 }, AgNO3: { Ag: 1, N: 1, O: 3 }, NaCl: { Na: 1, Cl: 1 },
}
function input(id: ReactionId, s: number, d: number): Counts {
  const a = 0.01 * s
  const b = 0.01 * d
  switch (id) {
    case 'neutral': return { HCl: a, NaOH: b, H2O: 55.5 * (60 + d) }
    case 'copper': return { CuSO4: a, NaOH: b }
    case 'iron': return { FeCl3: a, NaOH: b }
    case 'plate': return { FeMetal: a, CuSO4: b }
    case 'chalk': return { CaCO3: a, HCl: b, H2O: b } // HCl + H₂O → H₃O⁺ + Cl⁻
    case 'oxygen': return { MnO2: 0.001, H2O2: b }
    case 'lime': return { CaOH2: a, CO2: b }
    case 'silver': return { AgNO3: a, NaCl: b }
  }
}
function tally(species: Counts) {
  const total: Counts = { q: 0 }
  for (const [key, amount] of Object.entries(species)) {
    for (const [atom, count] of Object.entries(formulas[key])) {
      total[atom] = (total[atom] ?? 0) + count * amount
    }
  }
  return total
}

const ids = ['neutral', 'copper', 'iron', 'plate', 'chalk', 'oxygen', 'lime', 'silver'] as const

describe('Reaction atlas · all 600 selectable states', () => {
  it.each(ids)('%s conserves each element and charge and never creates negative inventories', id => {
    for (const stock of [4, 8, 12]) {
      for (let d = 0; d <= 24; d++) {
        const r = reaction(id, d, stock)
        const before = tally(input(id, stock, d))
        const after = tally(r.particles)
        const all = [r.extent, r.solid, r.gas, r.secondary, r.excess, r.left, ...Object.values(r.particles)]
        expect(all.every(n => Number.isFinite(n) && n >= 0)).toBe(true)
        expect(r.id).toBe(id)
        expect(r.doses).toBe(d)
        expect(r.stock).toBe(stock)
        if (id !== 'neutral') expect(r.ph).toBeNull()
        if (r.color) expect(r.color).toMatch(/^#[a-f0-9]{6}$/)
        for (const atom of new Set([...Object.keys(before), ...Object.keys(after)])) {
          expect(after[atom] ?? 0).toBeCloseTo(before[atom] ?? 0, 9)
        }
      }
    }
  })

  it('resolves strong acid, equivalence and excess base using the new total volume', () => {
    for (const s of [4, 8, 12]) {
      const eq = reaction('neutral', s, s)
      expect(eq.ph).toBeCloseTo(7, 12)
      expect(eq.color).toBe('#50cd83')
      expect(reaction('neutral', s - 1, s).color).toBe('#ffd859')
      expect(reaction('neutral', s + 1, s).color).toBe('#378cff')
      for (let d = 0; d <= 24; d++) {
        const r = reaction('neutral', d, s)
        const h = r.particles.H3O / (60 + d)
        const oh = r.particles.OH / (60 + d)
        expect(h - oh).toBeCloseTo((s - d) * 0.01 / (60 + d), 14)
        expect(Math.log10(h * oh)).toBeCloseTo(-14, 12)
        expect(-Math.log10(h)).toBeCloseTo(r.ph!, 12)
      }
    }
    expect(reaction('neutral', 0, 8).ph).toBeCloseTo(2.87506, 5)
  })

  it('tracks the 2:1 and 3:1 hydroxide requirements, including a stock too large to exhaust', () => {
    expect(reaction('copper', 12, 8).solid).toBeCloseTo(0.06, 12)
    expect(reaction('iron', 12, 8).solid).toBeCloseTo(0.04, 12)
    expect(reaction('copper', 18, 8).excess).toBeCloseTo(0.02, 12)
    expect(reaction('iron', 24, 8).left).toBe(0)
    expect(reaction('iron', 24, 12).left).toBeCloseTo(0.04, 12)
    expect(reaction('iron', 24, 4).excess).toBeCloseTo(0.12, 12)
  })

  it('keeps deposited copper separate from unreacted metal and silver chloride', () => {
    const p = reaction('plate', 10, 8)
    expect(p.particles.FeMetal).toBe(0)
    expect(p.particles.CuMetal).toBeCloseTo(0.08, 12)
    expect(p.particles.Fe2).toBeCloseTo(0.08, 12)
    expect(p.particles.Cu).toBeCloseTo(0.02, 12)
    const silver = reaction('silver', 10, 8)
    expect(silver.particles.AgCl).toBeCloseTo(0.08, 12)
    expect(silver.particles.Cl).toBeCloseTo(0.02, 12)
    expect(silver.particles.Ag).toBe(0)
  })

  it('distinguishes finite carbonate from a catalyst', () => {
    expect(reaction('chalk', 12, 4).gas).toBeCloseTo(0.04, 12)
    expect(reaction('chalk', 12, 8).gas).toBeCloseTo(0.06, 12)
    for (const s of [4, 8, 12]) {
      expect(reaction('oxygen', 12, s).gas).toBeCloseTo(0.06, 12)
      expect(reaction('oxygen', 24, s).gas).toBeCloseTo(0.12, 12)
      expect(reaction('oxygen', 24, s).particles.MnO2).toBe(reaction('oxygen', 0, s).particles.MnO2)
    }
  })

  it('forms and then consumes calcite and accounts for CO₂ beyond both stages', () => {
    const amounts = [0, 4, 5, 8, 12, 13, 16, 24].map(d => reaction('lime', d, 8).solid)
    expect(amounts).toEqual([0, 0.04, 0.05, 0.08, 0.04, 0.03, 0, 0])
    const a = reaction('lime', 20, 8)
    expect(a.secondary).toBeCloseTo(0.08, 12)
    expect(a.particles.Ca).toBeCloseTo(0.08, 12)
    expect(a.particles.HCO3).toBeCloseTo(0.16, 12)
    expect(a.excess).toBeCloseTo(0.04, 12)
    expect(a.gas).toBe(0)
  })

  it('normalizes corrupt share parameters and reconstructs the same inventory on replay', () => {
    expect(reaction('silver', -5, NaN)).toEqual(reaction('silver', 0, 8))
    expect(reaction('silver', Infinity, -99)).toEqual(reaction('silver', 0, 8))
    expect(reaction('copper', 50, 4)).toEqual(reaction('copper', 24, 4))
    expect(reaction('lime', 15.7, 8)).toEqual(reaction('lime', 16, 8))
    const a = reaction('lime', 12, 8)
    a.particles.Ca = -1
    expect(reaction('lime', 12, 8).particles.Ca).toBe(0.04)
  })
})
