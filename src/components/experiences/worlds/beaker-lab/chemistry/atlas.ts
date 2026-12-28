/**
 * Eight isolated teaching presets. Counts are dimensionless, every amount is
 * in mmol. Apart from the strong-acid pH calculation, these are stoichiometric
 * ceilings. See SOURCE.md for assumptions and sources.
 */
export type ReactionId = 'neutral' | 'copper' | 'iron' | 'plate' | 'chalk' | 'oxygen' | 'lime' | 'silver'

export interface Reaction {
  id: ReactionId
  doses: number
  stock: number
  extent: number
  solid: number
  gas: number
  ph: number | null
  color: string | null
  left: number
  excess: number
  secondary: number
  particles: Record<string, number>
}

const unit = 0.01
const catalyst = 0.001 // unchanged nominal MnO₂ inventory, independent of dose count
const kw = 1e-14

/** Qualitative sRGB blend. The display is not a spectrophotometer. */
function blend(a: number, b: number, fraction: number) {
  const t = Math.max(0, Math.min(1, fraction))
  const rgb = [16, 8, 0].map(shift => {
    const from = (a >>> shift) & 255
    const to = (b >>> shift) & 255
    return Math.round(from + (to - from) * t).toString(16).padStart(2, '0')
  })
  return '#' + rgb.join('')
}

function btb(ph: number) {
  return ph <= 7
    ? blend(0xffd859, 0x50cd83, ph - 6)
    : blend(0x50cd83, 0x378cff, (ph - 7) / 0.6)
}

export function reaction(id: ReactionId, doses: number, stock = 8): Reaction {
  const s = stock === 4 || stock === 12 ? stock : 8
  const d = Number.isFinite(doses) ? Math.max(0, Math.min(24, Math.round(doses))) : 0
  // Resolve limiting quantities in dose units first. This keeps exact
  // equivalence points exact, especially 3 OH⁻ per Fe³⁺.
  const ratio = id === 'iron' ? 3 : id === 'copper' || id === 'chalk' ? 2 : 1
  const x = Math.min(s * ratio, d) / ratio * unit
  const left = Math.max(0, s * ratio - d) / ratio * unit
  const excess = Math.max(0, d - s * ratio) * unit
  const initial = s * unit
  const added = d * unit
  const common = {
    id, doses: d, stock: s, extent: x, left, excess, secondary: 0,
    solid: 0, gas: 0, ph: null, color: null,
  }
  switch (id) {
    case 'neutral': {
      // HCl / NaOH, 25 °C. Solve [H₃O⁺] − [OH⁻] = delta and [H₃O⁺][OH⁻] = Kw.
      // Solve for the larger term and recover the smaller without cancellation.
      const volume = 60 + d
      const delta = (s - d) * unit / volume
      const major = (Math.abs(delta) + Math.sqrt(delta * delta + 4 * kw)) / 2
      const h = delta >= 0 ? major : kw / major
      const ph = -Math.log10(h)
      const H3O = h * volume
      const OH = kw / h * volume
      const H2O = 55.5 * volume + added - H3O - OH
      return {
        ...common, ph, color: btb(ph),
        particles: { H3O, OH, Na: added, Cl: initial, H2O },
      }
    }
    case 'copper':
      return {
        ...common, solid: x, color: left ? blend(0xd5f3fc, 0x43a3ea, left / initial) : null,
        particles: { Cu: left, SO4: initial, Na: added, OH: excess, CuOH2: x },
      }
    case 'iron':
      return {
        ...common, solid: x, color: left ? blend(0xfff1c2, 0xf2ae3a, left / initial) : null,
        particles: { Fe3: left, Cl: 3 * initial, Na: added, OH: excess, FeOH3: x },
      }
    case 'plate':
      return {
        ...common, solid: x, color: added ? blend(0x8dd7ad, 0x43a3ea, excess / added) : null,
        particles: { FeMetal: left, Cu: excess, SO4: added, Fe2: x, CuMetal: x },
      }
    case 'chalk':
      return {
        ...common, gas: x,
        // Explicit H₃O⁺ includes the water that solvated each incoming proton.
        particles: { CaCO3: left, H3O: excess, Cl: added, Ca: x, CO2: x, H2O: 3 * x },
      }
    case 'oxygen':
      return {
        ...common, extent: added / 2, left: catalyst, excess: 0, gas: added / 2,
        particles: { MnO2: catalyst, H2O2: 0, O2: added / 2, H2O: added },
      }
    case 'lime': {
      // First precipitate, then dissolve that precipitate as bicarbonate.
      const secondary = Math.min(s, Math.max(0, d - s)) * unit
      const solid = Math.max(0, Math.min(d, 2 * s - d)) * unit
      const free = Math.max(0, d - 2 * s) * unit
      return {
        ...common, solid, secondary, excess: free,
        particles: { Ca: left + secondary, OH: 2 * left, CO2: free, CaCO3: solid, HCO3: 2 * secondary, H2O: solid },
      }
    }
    case 'silver':
      return {
        ...common, solid: x,
        particles: { Ag: left, NO3: initial, Na: added, Cl: excess, AgCl: x },
      }
  }
}
