/**
 * A serializable chemical snapshot. Input and product amounts are in mmol,
 * volumes in mL, masses in mg, time in simulation seconds. No renderer clock,
 * stirring, random numbers or sampled particles enter the equilibrium solver.
 */
import { acetate, calcite, indicator, KSP } from './chemistry/equilibrium.ts'
import { audit, CALCITE_MASS, CO2_MASS, inventory, type Amounts, type Inputs } from './chemistry/ledger.ts'
export type { Species } from './chemistry/ledger.ts'

export type Experiment = 'snow' | 'gas' | 'ph' | 'blank'
export type Reagent = keyof Inputs | 'water'
type Additions = Readonly<Record<Reagent, number>>
export const CAPACITY_ML = 100
export const START_ML = 60
export const FEED_MOLAR = 0.030
export const START_MOLAR = 0.004
export const GAS_TIME_SECONDS = 4
const EPS_ML = 1e-9

const first: Record<Experiment, keyof Inputs> = {
  snow: 'calcium', gas: 'bicarbonate', ph: 'acid', blank: 'salt',
}
const supported: Record<Experiment, readonly Reagent[]> = {
  snow: ['calcium', 'carbonate'],
  gas: ['acid', 'bicarbonate'],
  ph: ['acid', 'base'],
  blank: [],
}

/** Compatibility only. A full cup and an unmodelled combination are distinct. */
export function canAdd(s: Sample, reagent: Reagent) {
  return reagent === 'water' || reagent === 'salt' || supported[s.experiment].includes(reagent)
}

interface Recipe {
  readonly experiment: Experiment
  readonly initialMl: number
  readonly strength: number
  readonly added: Additions
  readonly time: number
  readonly transferMl: number
  readonly escaped: number
}

/** Recompute speciation only when material changes, never per animation frame. */
function prepare(recipe: Recipe) {
  const { experiment, initialMl, strength, added } = recipe
  const addedMl = Object.values(added).reduce((a, b) => a + b, 0)
  const volume = Math.min(CAPACITY_ML, initialMl + addedMl)
  const inputs: Inputs = {
    calcium: added.calcium * FEED_MOLAR,
    carbonate: added.carbonate * FEED_MOLAR,
    bicarbonate: added.bicarbonate * FEED_MOLAR,
    acid: added.acid * FEED_MOLAR,
    base: added.base * FEED_MOLAR,
    salt: added.salt * FEED_MOLAR,
  }
  inputs[first[experiment]] += initialMl * START_MOLAR * strength
  const initialMg = 1000 * initialMl
  const addedMg = 1000 * addedMl
  const massTotalMg = initialMg + addedMg
  const { elements, water } = inventory(inputs, massTotalMg)
  const { calcium, carbonate, bicarbonate, acid, base, salt } = inputs
  const n: Amounts = {
    Ca: 0, CO3: 0, HCO3: 0, CaCO3: 0, CaCO3aq: 0, CaHCO3: 0,
    Na: elements.Na, Cl: elements.Cl, CO2aq: 0, CO2escaped: 0,
    HAc: 0, Ac: 0, H3O: 0, OH: 0, H2O: 0,
  }
  let ph: number | null = null
  let generated = 0
  let ionicStrength: number | null = null
  let saturation: number | null = null
  if (volume > 0 && experiment === 'snow') {
    const eq = calcite(calcium / volume, carbonate / volume, salt / volume)
    // Equilibrated water only. Davies raises gamma to z² for each of the two free ions.
    saturation = eq.Ca * eq.CO3 * eq.gamma ** 8 / KSP
    for (const key of ['Ca', 'CO3', 'HCO3', 'CaCO3', 'CaCO3aq', 'CaHCO3', 'CO2aq', 'H3O', 'OH'] as const) {
      n[key] = eq[key] * volume
    }
    ionicStrength = eq.ionicStrength
  } else if (volume > 0 && experiment === 'ph') {
    const eq = acetate(acid / volume, base / volume, salt / volume)
    for (const key of ['HAc', 'Ac', 'H3O', 'OH'] as const) n[key] = eq[key] * volume
    ph = eq.ph
    ionicStrength = eq.ionicStrength
  } else if (experiment === 'gas') {
    // Open-cup stoichiometric endpoint, with a separate transport clock below.
    generated = Math.min(acid, bicarbonate)
    n.Ac = generated
    n.HAc = acid - generated
    n.HCO3 = bicarbonate - generated
    n.CO2aq = generated
  }
  // H3O+ includes a solvent molecule. Each carbonate converted to CO2
  // releases one oxygen into the solvent. NaOH contributes one more oxygen.
  n.H2O = water + base + n.CO2aq - n.H3O - n.OH
  // Keep even a raw serialized snapshot phase-correct. Gas that left before
  // dilution or splitting remains outside and does not produce water twice.
  const escaped = Math.min(recipe.escaped, generated)
  n.CO2aq -= escaped
  n.CO2escaped = escaped
  const composition = {
    ...inputs, elements, initialMg, addedMg, massTotalMg, species: n,
    generated, ph, color: ph === null ? null : indicator(ph), ionicStrength, saturation,
  }
  // New volume and composition supersede any previous snapshot values.
  return { ...recipe, escaped, volume, composition } as const
}

export type Sample = ReturnType<typeof prepare>

function start(experiment: Experiment, initialMl: number, strength: number): Sample {
  return prepare({
    experiment, initialMl, strength, transferMl: 0, time: 0, escaped: 0,
    added: { calcium: 0, carbonate: 0, acid: 0, bicarbonate: 0, base: 0, water: 0, salt: 0 },
  })
}

export function createSample(experiment: Experiment, strength = 1): Sample {
  return start(experiment, START_ML, Number.isFinite(strength) ? Math.min(2, Math.max(0, strength)) : 1)
}

export function emptySample(experiment: Experiment): Sample {
  return start(experiment, 0, 0)
}

/** An invalid, unmodelled or overflowing dose is refused in full. */
export function add(sample: Sample, reagent: Reagent, ml: number): Sample {
  if (!canAdd(sample, reagent) || !Number.isFinite(ml) || ml <= 0) return sample
  const free = CAPACITY_ML - sample.volume
  if (free <= 0 || ml > free + EPS_ML) return sample
  const added = { ...sample.added, [reagent]: sample.added[reagent] + Math.min(ml, free) }
  return prepare({ ...sample, added })
}

/** Exponential residence is illustrative. Advance preserves all reaction yields. */
export function advance(sample: Sample, seconds: number): Sample {
  const time = sample.time + seconds
  if (!Number.isFinite(time) || time <= sample.time) return sample
  const { generated, species } = sample.composition
  if (generated <= sample.escaped) return { ...sample, time }
  const released = (generated - sample.escaped) * -Math.expm1(-seconds / GAS_TIME_SECONDS)
  const escaped = Math.min(generated, sample.escaped + released)
  const composition = {
    ...sample.composition,
    species: { ...species, CO2aq: generated - escaped, CO2escaped: escaped },
  }
  return { ...sample, time, escaped, composition }
}

/**
 * Uniform split, including solids. Earlier inputs and off-gas are attributed
 * pro rata for accounting. Only material still in the cup physically moves.
 */
export function split(sample: Sample): [Sample, Sample] {
  const added = { ...sample.added }
  for (const key of Object.keys(added) as Reagent[]) added[key] /= 2
  const half = prepare({
    ...sample, added, initialMl: sample.initialMl / 2, escaped: sample.escaped / 2,
    transferMl: sample.volume / 2,
  })
  return [{ ...half, transferMl: -half.transferMl }, half]
}

/** One source for the view, the mass scale and the atomic balance. */
export function inspect(sample: Sample) {
  const { time, volume, escaped, added, transferMl } = sample
  const { species, elements, ...totals } = sample.composition
  const gas = totals.generated - escaped
  const { Ca, CO3, Na, Cl, HCO3, H3O, OH, CaCO3 } = species
  const escapedMg = escaped * CO2_MASS
  return {
    ...totals, time, volume, added: { ...added }, transferMl, species: { ...species },
    solid: CaCO3, solidMg: CaCO3 * CALCITE_MASS, gas, escaped, escapedMg,
    massInCupMg: totals.massTotalMg - escapedMg,
    ions: { Ca, CO3, Na, Cl, C: HCO3, H: H3O, OH },
    ...audit(species, elements),
  }
}

export type Analysis = ReturnType<typeof inspect>
