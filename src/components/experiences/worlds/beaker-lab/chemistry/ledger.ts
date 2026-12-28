/** Counts in mmol, masses in mg. Abridged 2024 atomic weights (CIAAW). */
const H = 1.008, C = 12.011, O = 15.999, Na = 22.990, Cl = 35.45, Ca = 40.078
export const CO2_MASS = C + 2 * O
export const CALCITE_MASS = Ca + C + 3 * O
const WATER_MASS = 2 * H + O

export type Inputs = {
  calcium: number
  carbonate: number
  bicarbonate: number
  acid: number
  base: number
  salt: number
}

export type Species = 'Ca' | 'CO3' | 'HCO3' | 'CaCO3' | 'CaCO3aq' | 'CaHCO3'
  | 'Na' | 'Cl' | 'CO2aq' | 'CO2escaped' | 'HAc' | 'Ac' | 'H3O' | 'OH' | 'H2O'
export type Amounts = Record<Species, number>

/** Account for the carrier water in every solution, not just plain water. */
export function inventory(input: Inputs, massMg: number) {
  const { calcium, carbonate, bicarbonate, acid, base, salt } = input
  const elements = {
    Ca: calcium,
    Cl: 2 * calcium + salt,
    Na: 2 * carbonate + bicarbonate + base + salt,
    C: carbonate + bicarbonate + 2 * acid,
    H: bicarbonate + 4 * acid + base,
    O: 3 * (carbonate + bicarbonate) + 2 * acid + base,
  }
  const dryMg = elements.Ca * Ca + elements.Cl * Cl + elements.Na * Na
    + elements.C * C + elements.H * H + elements.O * O
  const water = (massMg - dryMg) / WATER_MASS
  elements.H += 2 * water
  elements.O += water
  return { elements, water }
}

/** Independent tally of atoms in the final species, including escaped carbon. */
export function audit(n: Amounts, input: ReturnType<typeof inventory>['elements']) {
  const bound = n.CaCO3 + n.CaCO3aq + n.CaHCO3
  const carbonate = bound + n.CO3 + n.HCO3
  const carbonInCup = carbonate + n.CO2aq + 2 * (n.HAc + n.Ac)
  const carbonTotal = carbonInCup + n.CO2escaped
  const oxygen = 3 * carbonate + 2 * (n.CO2aq + n.CO2escaped + n.HAc + n.Ac)
    + n.H3O + n.OH + n.H2O
  const hydrogen = n.HCO3 + n.CaHCO3 + 4 * n.HAc + 3 * n.Ac + 3 * n.H3O + n.OH + 2 * n.H2O
  const charge = 2 * (n.Ca - n.CO3) + n.Na - n.Cl + n.CaHCO3 - n.HCO3 - n.Ac + n.H3O - n.OH
  const error = Math.max(
    Math.abs(n.Ca + bound - input.Ca), Math.abs(n.Na - input.Na), Math.abs(n.Cl - input.Cl),
    Math.abs(carbonTotal - input.C), Math.abs(oxygen - input.O), Math.abs(hydrogen - input.H),
  )
  return { charge, error, carbonInCup, carbonTotal }
}
