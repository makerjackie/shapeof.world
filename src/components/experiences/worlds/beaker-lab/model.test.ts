import { describe, expect, it } from 'vitest'
import {
  add, advance, canAdd, CAPACITY_ML, createSample, emptySample, inspect, split,
  type Analysis, type Sample, type Species,
} from './model'
import { indicator } from './chemistry/equilibrium'

const experiments = ['snow', 'gas', 'ph', 'blank'] as const
const reagents = ['calcium', 'carbonate', 'bicarbonate', 'acid', 'base', 'salt', 'water'] as const
const dose = (ml: number, factor = 1) => add(createSample('snow', factor), 'carbonate', ml)
const titrate = (ml: number) => inspect(add(createSample('ph'), 'base', ml))
const react = (ml: number) => add(createSample('gas'), 'acid', ml)

/** A separate formula-weight check includes solvent, aqueous complexes and off-gas. */
const mgPerMmol: Record<Species, number> = {
  Ca: 40.078, CO3: 60.008, Na: 22.990, Cl: 35.45, HCO3: 61.016,
  CaCO3: 100.086, CaCO3aq: 100.086, CaHCO3: 101.094,
  CO2aq: 44.009, CO2escaped: 44.009, HAc: 60.052, Ac: 59.044,
  H3O: 19.023, OH: 17.007, H2O: 18.015,
}

function check(a: Analysis) {
  expect(a.error).toBeLessThan(1e-9)
  expect(Math.abs(a.charge)).toBeLessThan(1e-10)
  expect(Object.values(a.species).every(n => Number.isFinite(n) && n >= 0)).toBe(true)
  const weighed = (Object.keys(a.species) as Species[])
    .reduce((mg, k) => mg + mgPerMmol[k] * a.species[k], 0)
  expect(weighed).toBeCloseTo(a.initialMg + a.addedMg, 7)
  expect(a.massInCupMg + a.escapedMg).toBeCloseTo(weighed, 7)
  expect(a.carbonInCup + a.escaped).toBeCloseTo(a.carbonTotal, 11)
  expect(a.carbonTotal).toBeCloseTo(a.carbonate + a.bicarbonate + 2 * a.acid, 11)
  expect(a.solid).toBeLessThanOrEqual(Math.min(a.calcium, a.carbonate) + 1e-12)
  expect(a.gas + a.escaped).toBeCloseTo(a.generated, 12)
  expect(a.volume).toBeLessThanOrEqual(CAPACITY_ML)
}

function gamma1(a: Analysis) {
  // Reconstruct ionic strength directly from the recorded species, not the solver.
  const s = a.species
  const i = (4 * (s.Ca + s.CO3) + s.Na + s.Cl + s.HCO3 + s.CaHCO3 + s.OH + s.H3O + s.Ac)
    / (2 * a.volume)
  expect(i).toBeCloseTo(a.ionicStrength!, 12)
  expect(i).toBeLessThan(0.1)
  return 10 ** (-0.509 * (Math.sqrt(i) / (1 + Math.sqrt(i)) - 0.3 * i))
}

describe('Calcium carbonate at 25 °C', () => {
  it('starts clear and leaves spectators, free ions and dissolved pairs after one drop', () => {
    const initial = inspect(dose(0))
    expect(initial.solid).toBe(0)
    expect(initial.ions.Ca).toBeCloseTo(0.24, 12)
    expect(initial.ions.Cl).toBeCloseTo(0.48, 12)
    expect(initial.ions.Na).toBe(0)
    const a = inspect(dose(1))
    expect(a.volume).toBe(61)
    expect(a.ions.Cl).toBeCloseTo(0.48, 12)
    expect(a.ions.Na).toBeCloseTo(0.06, 12)
    expect(a.ions.Ca).toBeGreaterThan(0.20)
    expect(a.ions.CO3).toBeGreaterThan(0)
    expect(a.solid).toBeGreaterThan(0.027)
    expect(a.solid).toBeLessThan(0.030)
    expect(a.solidMg).toBeCloseTo(100.086 * a.solid, 12)
    expect(a.species.CaCO3aq).toBeGreaterThan(0)
    expect(a.species.CaHCO3).toBeGreaterThan(0)
    expect(a.gas).toBe(0) // carbonic equilibrium is not the effervescence demo
    check(a)
  })

  it('reports water saturation from free activities and closes both element budgets', () => {
    const tiny = dose(.05), second = add(tiny, 'carbonate', .05)
    expect(inspect(tiny).saturation!).toBeGreaterThan(0)
    expect(inspect(tiny).saturation!).toBeLessThan(1)
    expect(inspect(tiny).solid).toBe(0)
    expect(inspect(second).saturation!).toBeCloseTo(1, 9)
    expect(inspect(second).solidMg).toBeCloseTo(.14095, 4)
    for (const cup of [tiny, second, dose(1), dose(8), dose(12), dose(40), add(second, 'water', 38)]) {
      const a = inspect(cup), s = a.species
      const ratio = s.Ca * s.CO3 * gamma1(a) ** 8 / (a.volume ** 2 * 10 ** -8.480)
      expect(a.saturation).toBeCloseTo(ratio, 9)
      const pairs = s.CaCO3aq + s.CaHCO3
      expect(a.calcium - a.solid).toBeCloseTo(s.Ca + pairs, 11)
      expect(a.carbonate - a.solid).toBeCloseTo(s.CO3 + s.HCO3 + s.CO2aq + pairs, 11)
    }
    expect(inspect(createSample('snow')).saturation).toBe(0)
    for (const mode of ['gas', 'ph', 'blank'] as const)
      expect(inspect(createSample(mode)).saturation).toBeNull()
  })

  it('reproduces Ksp, both carbonate equilibria, ion pairs and Kw independently', () => {
    for (const ml of [1, 4, 8, 10, 24, 40]) {
      const a = inspect(dose(ml))
      const s = a.species
      const v = a.volume
      const g = gamma1(a)
      const ca = g ** 4 * s.Ca / v
      const co3 = g ** 4 * s.CO3 / v
      const hco3 = g * s.HCO3 / v
      const h = g * s.H3O / v
      expect(a.solid).toBeGreaterThan(0)
      expect(Math.log10(ca * co3)).toBeCloseTo(-8.480, 8)
      expect(Math.log10(h * co3 / hco3)).toBeCloseTo(-10.329, 8)
      expect(Math.log10(h * hco3 / (s.CO2aq / v))).toBeCloseTo(-6.352, 8)
      expect(Math.log10((s.CaCO3aq / v) / (ca * co3))).toBeCloseTo(3.22, 8)
      expect(Math.log10((g * s.CaHCO3 / v) / (ca * hco3))).toBeCloseTo(1.11, 8)
      expect(Math.log10(h * g * s.OH / v)).toBeCloseTo(-14, 8)
      check(a)
    }
  })

  it('stays unsaturated at very low concentration and can redissolve on dilution', () => {
    const dilute = inspect(dose(1, 0.00001))
    expect(dilute.calcium).toBeGreaterThan(0)
    expect(dilute.ions.CO3).toBeGreaterThan(0)
    expect(dilute.ions.Ca * dilute.ions.CO3 / dilute.volume ** 2).toBeLessThan(10 ** -8.48)
    expect(dilute.solid).toBe(0)
    const eq = dose(8)
    const watered = inspect(add(eq, 'water', 30))
    expect(watered.solid).toBeLessThan(inspect(eq).solid)
    expect(watered.calcium).toBe(inspect(eq).calcium)
    expect(watered.carbonate).toBe(inspect(eq).carbonate)
    check(dilute)
    check(watered)
  })

  it('approaches a limiting yield, then responds to more of the depleted reagent', () => {
    const a = inspect(dose(16))
    const b = inspect(dose(24))
    const c = inspect(add(dose(24), 'calcium', 2))
    expect(a.solid).toBeGreaterThan(0.238)
    expect(b.solid).toBeLessThan(0.24)
    expect(Math.abs(b.solid - a.solid)).toBeLessThan(0.001)
    expect(c.solid - b.solid).toBeGreaterThan(0.055)
    expect(inspect(dose(16, 0.5)).solid).toBeCloseTo(0.12, 2)
    expect(inspect(dose(16, 2)).solid).toBeGreaterThan(0.46)
    expect(inspect(advance(dose(16), 900)).solid).toBe(a.solid)
  })
})

describe('Carbon and mass across an open boundary', () => {
  it('accounts for new acetic carbon, carrier water and the carbon from bicarbonate', () => {
    const a = inspect(react(1))
    expect(a.generated).toBeCloseTo(0.030, 12)
    expect(a.escaped).toBe(0)
    expect(a.species.HCO3).toBeCloseTo(0.210, 12)
    expect(a.species.Ac).toBeCloseTo(0.030, 12)
    expect(a.carbonTotal).toBeCloseTo(0.300, 12)
    expect(a.initialMg).toBe(60_000)
    expect(a.addedMg).toBe(1000)
    expect(a.massInCupMg).toBe(61_000)
    const b = inspect(advance(react(1), 4))
    expect(b.gas).toBeCloseTo(0.03 / Math.E, 12)
    expect(b.escapedMg).toBeCloseTo(44.009 * 0.03 * (1 - 1 / Math.E), 11)
    expect(b.massInCupMg).toBeLessThan(a.massInCupMg)
    expect(b.massTotalMg).toBe(a.massTotalMg)
    const late = inspect(advance(react(1), 500))
    expect(late.massInCupMg).toBeCloseTo(60_998.67973, 8)
    expect(late.carbonInCup).toBeCloseTo(0.270, 12)
    for (const result of [a, b, late]) check(result)
  })

  it('does not re-emit old gas, even with further acid, water or many frame advances', () => {
    const endpoint = advance(react(8), 400)
    const surplus = add(add(endpoint, 'acid', 2), 'water', 10)
    expect(inspect(surplus).gas).toBe(0)
    expect(inspect(surplus).generated).toBeCloseTo(0.24, 12)
    const more = add(surplus, 'bicarbonate', 1)
    expect(inspect(more).gas).toBeCloseTo(0.03, 12)
    let fine = more
    for (let i = 0; i < 480; i++) fine = advance(fine, 1 / 60)
    const coarse = advance(more, 8)
    expect(inspect(fine).gas).toBeCloseTo(inspect(coarse).gas, 12)
    expect(inspect(fine).time).toBeCloseTo(inspect(coarse).time, 9)
    check(inspect(fine))
  })
})

describe('Acid, indicator and water', () => {
  it('solves the weak-acid and water equilibria before, at and after equivalence', () => {
    for (const ml of [0, 1, 4, 6, 7.99, 8, 8.01, 9, 40]) {
      const a = titrate(ml)
      const g = gamma1(a)
      const h = 10 ** -a.ph!
      const s = a.species
      expect(Math.log10(s.H3O * g / a.volume)).toBeCloseTo(-a.ph!, 9)
      expect(Math.log10(h * s.OH * g / a.volume)).toBeCloseTo(-14, 9)
      expect(h * g * s.Ac / s.HAc).toBeCloseTo(1.754e-5, 10)
      check(a)
    }
    expect(titrate(0).ph).toBeCloseTo(3.59, 1)
    expect(titrate(4).ph).toBeCloseTo(4.75, 1)
    expect(titrate(8).ph).toBeGreaterThan(8)
    expect(titrate(9).ph).toBeGreaterThan(10)
  })

  it('dilutes toward neutrality, never averages input pH, and keeps the indicator qualitative', () => {
    const acid = add(createSample('ph'), 'water', 40)
    expect(inspect(acid).ph).toBeGreaterThan(titrate(0).ph!)
    expect(inspect(acid).ph).toBeLessThan(4)
    const basic = add(createSample('ph'), 'base', 9)
    expect(inspect(add(basic, 'water', 20)).ph).toBeLessThan(inspect(basic).ph!)
    expect(inspect(add(emptySample('ph'), 'water', 20)).ph).toBeCloseTo(7, 10)
    // Red cabbage: pink in acid, violet in between, blue near neutral, green in base.
    const rgb = (ph: number) => [1, 3, 5].map(i => parseInt(indicator(ph).slice(i, i + 2), 16))
    const [pink, violet, blue, green] = [2.6, 5, 7, 10].map(rgb)
    expect(pink[0]).toBeGreaterThan(1.3 * Math.max(pink[1], pink[2]))
    expect(violet[1]).toBeLessThan(Math.min(violet[0], violet[2]))
    expect(blue[2]).toBeGreaterThan(Math.max(blue[0], blue[1]))
    expect(green[1]).toBeGreaterThan(Math.max(green[0], green[2]))
    expect(titrate(0).color).not.toBe(titrate(6).color)
    expect(titrate(8).color).not.toBe(titrate(16).color)
    // Past the ends of the chart the colour no longer tells one pH from another.
    expect(indicator(12.4)).toBe(indicator(13.5))
    expect(indicator(.5)).toBe(indicator(2))
  })

  it('dilutes a clear salt solution without creating or losing ions', () => {
    const s = createSample('blank')
    const a = inspect(add(s, 'water', 40))
    expect(a.ions).toEqual(inspect(s).ions)
    expect(a.ions.Na / a.volume).toBeCloseTo(0.0024, 12)
    expect(a.ions.Cl).toBe(a.ions.Na)
    expect(a.ph).toBeNull()
    expect(a.color).toBeNull()
    expect(a.solid + a.generated).toBe(0)
    check(a)
  })
})

describe('Snapshots, boundaries and replay', () => {
  it('rejects unmodelled combinations and oversized doses without partial changes', () => {
    const s = createSample('snow')
    expect(canAdd(s, 'acid')).toBe(false)
    expect(add(s, 'acid', 1)).toBe(s)
    expect(canAdd(s, 'water')).toBe(true)
    expect(add(s, 'water', 40.0001)).toBe(s)
    const full = add(s, 'water', 40)
    expect(full.volume).toBe(CAPACITY_ML)
    expect(canAdd(full, 'carbonate')).toBe(true)
    expect(add(full, 'carbonate', 1)).toBe(full)
    for (const bad of [NaN, -Infinity, Infinity, -1, 0]) {
      expect(add(s, 'carbonate', bad)).toBe(s)
      expect(advance(s, bad)).toBe(s)
    }
    for (const e of experiments) {
      const empty = emptySample(e)
      expect(inspect(empty).ph).toBeNull()
      expect(inspect(empty).volume).toBe(0)
      check(inspect(empty))
      check(inspect(add(empty, 'water', 0.01)))
    }
  })

  it('agrees for one dose or many, within floating-point tolerances', () => {
    let s = createSample('snow')
    for (let i = 0; i < 800; i++) s = add(s, 'carbonate', 0.01)
    const one = inspect(dose(8))
    const many = inspect(s)
    for (const k of Object.keys(one.species) as Species[]) {
      expect(many.species[k]).toBeCloseTo(one.species[k], 8)
    }
    for (let i = 0; i < 320; i++) s = add(s, 'water', 0.1)
    expect(s.volume).toBeCloseTo(CAPACITY_ML, 9)
    expect(add(s, 'salt', 0.1)).toBe(s)
    check(inspect(s))
  })

  it('splits all phases and attributes prior input and off-gas exactly once', () => {
    for (const sample of [dose(8), advance(react(3), 1.25), add(createSample('ph'), 'base', 5), createSample('blank')]) {
      const [left, right] = split(sample)
      const [a, b, original] = [left, right, sample].map(inspect)
      expect(a.transferMl).toBe(-original.volume / 2)
      expect(b.transferMl).toBe(original.volume / 2)
      for (const k of Object.keys(original.species) as Species[]) {
        expect(a.species[k] + b.species[k]).toBeCloseTo(original.species[k], 10)
      }
      for (const k of ['volume', 'initialMg', 'addedMg', 'massInCupMg', 'escapedMg', 'solid', 'gas'] as const) {
        expect(a[k] + b[k]).toBeCloseTo(original[k], 10)
      }
      for (const r of reagents) expect(a.added[r] + b.added[r]).toBeCloseTo(original.added[r], 11)
      expect(a.ph).toBe(original.ph)
      expect(a.time).toBe(original.time)
      const changed = add(left, 'water', 1)
      expect(changed.volume).toBe(right.volume + 1)
      expect(inspect(right)).toEqual(b)
      check(a)
      check(b)
      check(inspect(changed))
    }
  })

  it('restores products, clock and escaped inventory when reusing an earlier snapshot', () => {
    for (const [e, r] of [['snow', 'carbonate'], ['gas', 'acid']] as const) {
      const start = createSample(e)
      const saved = JSON.stringify(start)
      const replay = (s: Sample) => advance(add(advance(add(s, r, 1), 3), r, 2), 1.25)
      const after = replay(start)
      expect(inspect(after).solid + inspect(after).escaped).toBeGreaterThan(0)
      expect(JSON.stringify(start)).toBe(saved)
      expect(inspect(start).solid + inspect(start).escaped + inspect(start).gas).toBe(0)
      expect(replay(JSON.parse(saved))).toEqual(after)
      check(inspect(after))
    }
  })

  it('conserves charge, every element and total mass across seeded free play', () => {
    let seed = 11817
    const rand = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      return seed / 4294967296
    }
    for (const e of experiments) {
      for (const strength of [0.5, 1, 2]) {
        let s = createSample(e, strength)
        for (let k = 1; k <= 60; k++) {
          const r = reagents[Math.floor(rand() * reagents.length)]
          if (k === 27 || k === 47) s = split(s)[k % 2]
          s = advance(add(s, r, 3 * rand()), rand() * 7)
          check(inspect(s))
        }
      }
    }
  })
})

describe('Reference readings and phase boundaries', () => {
  it('matches the rounded readings published with the model', () => {
    const rows = [
      // Standard doses, mg of solid, mmol generated CO₂, pH.
      [0, 0, 0, 3.59160],
      [1, 2.83246, 0.030, 3.99539],
      [4, 11.78205, 0.120, 4.74380],
      [6, 17.68984, 0.180, 5.21236],
      [8, 23.02066, 0.240, 8.12497],
      [9, 23.78934, 0.240, 10.60891],
      [12, 23.93417, 0.240, 11.18900],
      [16, 23.95187, 0.240, 11.46289],
    ]
    for (const [ml, solidMg, co2, ph] of rows) {
      expect(inspect(dose(ml)).solidMg).toBeCloseTo(solidMg, 5)
      expect(inspect(react(ml)).generated).toBeCloseTo(co2, 10)
      expect(titrate(ml).ph).toBeCloseTo(ph, 5)
    }
  })

  it('crosses the saturation boundary continuously instead of switching on a fixed yield', () => {
    let low = 0
    let high = 0.25
    for (let i = 0; i < 24; i++) {
      const middle = (low + high) / 2
      if (inspect(dose(middle)).solid > 0) high = middle
      else low = middle
    }
    const before = inspect(dose(low))
    const after = inspect(dose(high))
    const ionProduct = (a: Analysis) => gamma1(a) ** 8 * a.ions.Ca * a.ions.CO3 / a.volume ** 2
    expect(before.carbonate).toBeGreaterThan(0)
    expect(before.solid).toBe(0)
    expect(ionProduct(before)).toBeLessThanOrEqual(10 ** -8.480 * (1 + 1e-9))
    expect(Math.log10(ionProduct(after))).toBeCloseTo(-8.480, 8)
    expect(after.solid).toBeGreaterThan(0)
    expect(after.solid).toBeLessThan(1e-8)
    check(before)
    check(after)
  })

  it('fully redissolves a small solid inventory after sufficient dilution', () => {
    const tiny = add(add(emptySample('snow'), 'calcium', 0.25), 'carbonate', 0.25)
    const original = inspect(tiny)
    const diluted = inspect(add(tiny, 'water', 99.5))
    expect(original.solid).toBeGreaterThan(0.007)
    expect(diluted.solid).toBe(0)
    expect(diluted.ions.Ca).toBeGreaterThan(original.ions.Ca)
    expect(diluted.calcium).toBe(original.calcium)
    expect(diluted.carbonTotal).toBeCloseTo(original.carbonTotal, 12)
    check(original)
    check(diluted)
  })

  it('persists current dissolved and escaped CO₂ in every serialized sample', () => {
    const first = advance(react(5), 1.75)
    const saved = JSON.stringify(first)
    const second = add(first, 'acid', 2)
    const [a, b] = split(advance(second, 2.5))
    const [c, d] = split(b)
    for (const s of [first, second, a, b, c, d, add(d, 'water', 4), advance(c, 40)]) {
      const copied: Sample = JSON.parse(JSON.stringify(s))
      const reading = inspect(copied)
      expect(copied.composition.species.CO2aq).toBe(reading.gas)
      expect(copied.composition.species.CO2escaped).toBe(reading.escaped)
      expect(reading.species).toEqual(copied.composition.species)
      check(reading)
    }
    expect(JSON.stringify(first)).toBe(saved)
    const accounted = [a, c, d].map(inspect).reduce((x, y) => x + y.massTotalMg, 0)
    expect(accounted).toBeCloseTo(67_000, 8)
    expect(inspect(second).escaped).toBe(inspect(first).escaped)
  })

  it('responds to restoring acid and recalculates equilibria in either dosing order', () => {
    const acid = add(add(createSample('ph'), 'base', 9), 'acid', 5)
    const reverse = add(add(createSample('ph'), 'acid', 5), 'base', 9)
    expect(inspect(acid)).toEqual(inspect(reverse))
    expect(inspect(acid).ph).toBeLessThan(6)
    expect(inspect(acid).color).not.toBe(titrate(9).color)
    const strong = inspect(dose(12, 2))
    const weak = inspect(dose(12, 0.5))
    expect(strong.solid).toBeGreaterThan(2.9 * weak.solid)
    expect(strong.ions.Ca).toBeGreaterThan(weak.ions.Ca)
    expect(strong.ions.CO3).toBeLessThan(weak.ions.CO3)
    check(strong)
    check(weak)
  })
})
