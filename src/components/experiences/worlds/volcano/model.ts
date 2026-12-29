/** The numbers behind the picture. Sources are in SOURCE.md. Pressure in MPa, depth in kilometres, water in per cent of the weight. */
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a: number, b: number, t: number) => a + (b - a) * t, ease = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }

/** Air at sea level. */
export const AIR = 0.1013
/** Rock and melt weigh about 2.5 tonnes a cubic metre: every kilometre down adds this much. */
export const PER_KM = 24.5
export const pressureAt = (km: number) => AIR + PER_KM * Math.max(0, km)
export const depthOf = (pressure: number) => Math.max(0, (pressure - AIR) / PER_KM)

/** The melt of the two close views: 850 °C, 5 per cent water. */
export const MELT = { water: 5, heat: 1123 } as const
/** How much water melt can hold (Liu, Zhang and Behrens 2005). */
export const holds = (pressure: number, heat: number = MELT.heat) => { const p = Math.max(0, pressure), r = Math.sqrt(p), c = p * r; return (354.94 * r + 9.623 * p - 1.5223 * c) / heat + 0.0012439 * c }
/** Litres of steam for each litre of melt, once the water that no longer fits has come out. */
export const steam = (pressure: number, water: number = MELT.water, heat: number = MELT.heat) => (Math.max(0, water - holds(pressure, heat)) / 100) * ((2.45 * 8.314 * heat) / 18.02) / Math.max(AIR, pressure)
/** Share of the space taken by bubbles, 0 to 1. */
export const gasShare = (pressure: number, water: number = MELT.water) => { const g = steam(pressure, water); return g / (1 + g) }
/** Below this pressure the first bubble appears. */
export function firstBubble(water: number = MELT.water) { let a = AIR, b = 400; for (let k = 0; k < 50; k++) { const m = (a + b) / 2; if (holds(m) < water) a = m; else b = m } return (a + b) / 2 }
/** Foam this full tends to tear, if it is too stiff to flow out of the way. */
export const TEARS = 0.75
/** Where standing melt would reach that point, in kilometres. */
export const TEAR_DEPTH = (() => { let a = 0, b = 8; for (let k = 0; k < 50; k++) { const m = (a + b) / 2; if (gasShare(pressureAt(m)) > TEARS) a = m; else b = m } return a })()
export const BUBBLE_DEPTH = depthOf(firstBubble())

/** The lid: 0 is pressed down hard, 1 is gone. */
export const lidPressure = (lift: number) => AIR + 200 * (1 - clamp(lift)) ** 3

/** Stiffness of granite-like melt in Pa s, as a power of ten (Hess and Dingwell 1996). */
export const stiffness = (heat: number, water: number) => { const w = Math.log(water); return -3.545 + 0.833 * w + (9601 - 2368 * w) / (heat - (195.7 + 32.25 * w)) }

/** From thin to thick, 0 to 1: silica in per cent, °C, and stiffness as a power of ten. */
export type Kind = { silica: number; heat: number; power: number }
export const kindOf = (thick: number): Kind => { const t = clamp(thick); return { silica: 50 + 25 * t, heat: 1200 - 350 * t, power: 1.5 + 6.5 * t } }
/** Seconds a bubble one centimetre wide needs to climb one metre. */
export const climb = (power: number) => 10 ** power / 0.204
/** Water at room temperature is a thousandth of a Pa s. */
export const timesWater = (power: number) => 10 ** (power + 3)

/** Height of a column in kilometres above the vent, for cubic metres of melt each second (Mastin and others 2009). */
export const columnHeight = (rate: number) => 2 * rate ** 0.241
export const rateFor = (km: number) => (km / 2) ** (1 / 0.241)

export type EruptionId = 'kilauea' | 'helens' | 'pinatubo' | 'tambora' | 'tonga'
/** Top in kilometres; rock is in cubic kilometres, counted without the holes; loose is the pile as it lies. */
export type Eruption = { id: EruptionId; year: number; top: number; rock?: number; loose?: number; fountain?: true }
export const ERUPTIONS: Eruption[] = [
  { id: 'kilauea', year: 1959, top: 0.58, rock: 0.05, fountain: true },
  { id: 'helens', year: 1980, top: 24, rock: 0.25 },
  { id: 'pinatubo', year: 1991, top: 40, rock: 4.5 },
  { id: 'tambora', year: 1815, top: 43, rock: 41 },
  { id: 'tonga', year: 2022, top: 57, loose: 6.3 },
]
export const ERUPTION_IDS = ERUPTIONS.map(e => e.id)
export const eruption = (id: EruptionId) => ERUPTIONS.find(e => e.id === id)!
/** Side of the cube one could build from it. */
export const cubeSide = (e: Eruption) => Math.cbrt(e.rock ?? e.loose ?? 0)
export const EVEREST = 8.849, AIRLINER = 11

/** What goes on under the lid. Lengths are those of the picture: the pipe is 2 wide. */
export type Under = {
  /** Underside of the lid, its speed, and how it leans. */
  lid: number; speed: number; lean: number
  /** Share of gas right under the lid. */
  gas: number
  /** Seconds in which the foam has been too full; seconds since it tore, or -1. */
  strain: number; torn: number
  /** Where the foam is tearing now. */
  front: number
  /** How far foam, pieces and large bubbles have gone up; the pieces at the pace at which they come loose. */
  shift: number; flung: number; rise: number
  /** Large bubbles on their way out, and how much gas has got away. */
  big: number; spent: number
}
export const LID = { low: 0.36, high: 1.02, away: 6 } as const
export const under = (): Under => ({ lid: LID.low, speed: 0, lean: 0, gas: 0, strain: 0, torn: -1, front: 9, shift: 0, flung: 0, rise: 0, big: 0, spent: 0 })
/** One step of it. Thick melt holds its bubbles until it tears; from thin melt they climb out. */
export function stepUnder(u: Under, want: { lift: number; thin: boolean }, dt: number): Under {
  const n = { ...u }, near = (v: number, to: number, rate: number) => mix(v, to, 1 - Math.exp(-dt * rate)), pressure = lidPressure(want.lift), full = gasShare(pressure)
  if (n.torn >= 0) {
    // Torn: the lid is off, the front eats its way down and then stays, fed from below.
    if (want.lift < 0.35) { n.front = n.front + dt * 7; n.gas = near(n.gas, full, 5); n.lid = near(n.lid, LID.low, 4); n.speed = 0; n.lean = near(n.lean, 0, 5); if (n.front > 3.4) return { ...under(), shift: n.shift, gas: n.gas, lid: n.lid }; n.flung -= dt * 6; return n }
    n.torn += dt; n.speed = Math.min(26, n.speed + dt * 34); n.lid = Math.min(60, n.lid + n.speed * dt); n.lean += dt * 0.9; n.gas = near(n.gas, 0.8, 6); n.front = Math.max(-0.75, n.front - dt * (0.6 + 1.5 * Math.min(1, n.torn))); const go = Math.min(1, n.torn / 0.7); n.flung += dt * 1.9 * go + u.front - n.front; n.shift += dt * 1.9 * go; return n
  }
  const goal = mix(LID.low, LID.high, clamp(want.lift))
  if (want.thin) {
    // Bubbles of thin melt leave as fast as they come, so it never gets full.
    const open = ease(0.38, 0.62, want.lift); n.spent = open > 0.4 ? Math.min(1, n.spent + dt * 0.07 * open) : near(n.spent, 0, 0.8); n.gas = near(n.gas, Math.min(full, 0.27) * (1 - 0.55 * n.spent), 5); n.big = near(n.big, ease(0.25, 0.62, full) * (1 - 0.6 * n.spent), 3); n.lid = near(n.lid, goal + 1.1 * ease(0.6, 1, want.lift), 9); n.lean = near(n.lean, 0, 6); n.rise += dt * (0.5 + 1.2 * n.big); n.shift += dt * (0.08 + 0.5 * n.big); n.strain = 0; return n
  }
  n.big = near(n.big, 0, 4); n.spent = 0; const before = n.gas; n.gas = near(n.gas, full, full > n.gas ? 5.5 : 8); n.shift += Math.max(-0.2, n.gas - before) * 1.6 + dt * 0.02
  const strain = ease(0.5, TEARS, n.gas), shake = strain * 0.016; n.lid = near(n.lid, goal, 14) + (Math.random() - 0.5) * shake; n.lean = near(n.lean, (Math.random() - 0.5) * 0.14 * strain, 12)
  n.strain = n.gas > TEARS - 0.03 ? n.strain + dt : 0; if (n.strain > 0.35) { n.torn = 0; n.front = n.lid; n.speed = 3; n.lean = 0.05 }
  return n
}
/** Gas share and tearing at a height of the picture. */
export function underAt(u: Under, y: number, lift: number, thin: boolean): { gas: number; torn: number } {
  if (u.torn >= 0) return { gas: mix(0.78, 0.6, ease(u.front, u.front - 3.4, y)), torn: ease(u.front - 0.1, u.front + 1.5, y) }
  // Deeper melt is pressed a little harder. The step is drawn larger than it is, so that it can be seen.
  const p = lidPressure(lift), down = Math.max(0, u.lid - y), here = gasShare(p + down * (3 + p * 0.05)), top = gasShare(p); return { gas: top > 0.001 ? u.gas * clamp(here / top) * (thin ? mix(1, 0.75, ease(0, 2, down)) : 1) : u.gas, torn: 0 }
}

/** The pipe from the crater down, as the dive shows it. */
export const DEEP = 8
export function pipeAt(km: number): { gas: number; torn: number; crystals: number } {
  return { gas: Math.min(0.8, gasShare(pressureAt(km))), torn: km > TEAR_DEPTH ? 0 : ease(TEAR_DEPTH + 0.01, TEAR_DEPTH * 0.35, km), crystals: 0.8 * ease(6.9, 7.7, km) }
}
