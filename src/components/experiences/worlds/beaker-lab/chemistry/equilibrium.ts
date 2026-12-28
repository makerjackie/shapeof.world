/**
 * Dilute water at 25 °C. Concentrations here are mol/L (numerically mmol/mL).
 * Activities use a 1 M standard state, approximating molarity ≈ molality.
 * Numerical constants and deliberately excluded processes are in SOURCE.md.
 */
export const KSP = 10 ** -8.480
export const KA = 1.754e-5
export const KW = 1e-14
const K1 = 10 ** -6.352
const K2 = 10 ** -10.329
const BETA_CO3 = 10 ** 3.22
const BETA_HCO3 = 10 ** 1.11

/** Davies for each unit of z². Only used for the two equilibrium experiments. */
export function davies(ionicStrength: number) {
  const r = Math.sqrt(ionicStrength)
  return 10 ** (-0.509 * (r / (1 + r) - 0.3 * ionicStrength))
}

/** Solve charge balance in pH at fixed activities, then update ionic strength. */
function equilibrate<T extends { charge: number; ionicStrength: number }>(
  at: (h: number, gamma: number) => T,
) {
  let gamma = 1
  for (let iteration = 0; ; iteration++) {
    let low = 0
    let high = 14
    for (let i = 0; i < 50; i++) {
      const ph = (low + high) / 2
      if (at(10 ** -ph, gamma).charge > 0) low = ph
      else high = ph
    }
    const ph = (low + high) / 2
    const result = at(10 ** -ph, gamma)
    const next = davies(result.ionicStrength)
    if (Math.abs(next - gamma) < 1e-12 || iteration >= 15) return { ...result, ph, gamma }
    gamma = next
  }
}

/**
 * Calcium chloride + sodium carbonate, closed to atmospheric carbon exchange.
 * At each trial pH, express all unpaired carbon as fractions f0, f1 and f2.
 * A Ca/C pair takes one atom from each free pool, just like the solid does.
 * This permits one quadratic per regime even with two soluble ion pairs.
 */
export function calcite(ca: number, carbon: number, salt: number) {
  const spectators = 2 * (ca + carbon + salt)
  return equilibrate((h, gamma) => {
    const H3O = h / gamma
    const OH = KW / (h * gamma)
    const divalent = gamma ** 4
    const w0 = h * h
    const w1 = h * K1 / gamma
    const w2 = K1 * K2 / divalent
    const sum = w0 + w1 + w2
    const f0 = w0 / sum
    const f1 = w1 / sum
    const f2 = w2 / sum

    // Unsaturated branch: bound = beta * (ca-bound) * (carbon-bound).
    // Rationalized roots avoid subtracting two nearly equal large numbers.
    const beta0 = BETA_CO3 * divalent ** 2 * f2
    const beta1 = BETA_HCO3 * divalent * f1
    const invBeta = 1 / (beta0 + beta1)
    const pool = ca + carbon
    const diff2 = (ca - carbon) ** 2
    const pairs = 2 * ca * carbon /
      (pool + invBeta + Math.sqrt(diff2 + 2 * pool * invBeta + invBeta ** 2))
    const limit = KSP / (divalent ** 2 * f2)
    const saturated = (ca - pairs) * (carbon - pairs) > limit

    // With solid present, free Ca × free carbon = limit instead.
    const bound = saturated
      ? 2 * (ca * carbon - limit) / (pool + Math.sqrt(diff2 + 4 * limit))
      : pairs
    const Ca = ca - bound
    const free = carbon - bound
    const CO3 = free * f2
    const HCO3 = free * f1
    const CO2aq = free * f0
    const CaCO3aq = beta0 * Ca * free
    const CaHCO3 = beta1 * Ca * free
    const CaCO3 = saturated ? Math.max(0, bound - CaCO3aq - CaHCO3) : 0
    // The initial counterions cancel with 2(Ca − CO₃); use the reduced form.
    const charge = H3O - OH + 2 * CO2aq + HCO3 + CaHCO3
    const ionicStrength = (spectators + 4 * (Ca + CO3) + HCO3 + CaHCO3 + H3O + OH) / 2
    return { Ca, CO3, HCO3, CO2aq, CaCO3aq, CaHCO3, CaCO3, H3O, OH, charge, ionicStrength }
  })
}

/** Acetic acid + sodium hydroxide. No endpoint singularity or averaging of pH. */
export function acetate(acid: number, base: number, salt: number) {
  return equilibrate((h, gamma) => {
    const H3O = h / gamma
    const OH = KW / (h * gamma)
    const Ac = acid * KA / (KA + h * gamma)
    const charge = H3O + base - OH - Ac
    const ionicStrength = (H3O + OH + base + 2 * salt + Ac) / 2
    return { H3O, OH, HAc: acid - Ac, Ac, charge, ionicStrength }
  })
}

/** Red cabbage water, one colour for every step of pH. The names of the colours are from Flinn Scientific,
 * publication 10963, figure 1. The sRGB values are ours. */
const cabbage: ReadonlyArray<readonly [ph: number, rgb: readonly [number, number, number]]> = [
  [2, [214, 38, 92]], // dark pink
  [3, [222, 62, 128]], // rose
  [4, [186, 84, 178]], // lavender
  [5, [138, 68, 184]], // purple
  [6, [94, 78, 196]], // blue-violet
  [7, [56, 96, 200]], // blue
  [8, [34, 128, 184]], // blue-green
  [9, [28, 146, 148]], // teal
  [10, [42, 158, 98]], // emerald
  [11, [138, 178, 52]], // greenish yellow
  [12, [186, 194, 52]],
]
export function indicator(ph: number) {
  const at = Math.min(12, Math.max(2, Number.isFinite(ph) ? ph : 7))
  const i = Math.min(cabbage.length - 2, Math.floor(at) - 2)
  const [low, a] = cabbage[i], b = cabbage[i + 1][1]
  return '#' + a.map((v, k) => Math.round(v + (b[k] - v) * (at - low)).toString(16).padStart(2, '0')).join('')
}
