/** Every number the page shows, and where it comes from. SOURCE.md has the links. */

/** Average of the two best-selling 2024 models, in grams (BGR/DERA Commodity TopNews 77). */
export const PHONE = { whole: 169, metal: 109, glass: 35, plastic: 25, battery: 46.8 } as const
/** Grams outside the battery. Use Table 2 for palladium and whole-phone indium. See SOURCES.md. */
export const MEASURED = { aluminium: 22.4, copper: 10.7, iron: 8.1, zinc: 2.9, nickel: 2.1, chromium: 1.1, silicon: 0.9, tin: 0.6, magnesium: 0.6, rare: 0.517, silver: 0.05, gallium: 0.027, germanium: 0.018, gold: 0.0063, indium: 0.0055, tantalum: 0.004, palladium: 0.0004 } as const
/** Shares of an ordinary lithium cobalt oxide cell (Duan 2022, quoted by Frontiers in Microbiology 2023); LiCoO2 is 34% of the weight. */
export const CELL = { oxide: 0.34, graphite: 0.16, copper: 0.07, aluminium: 0.20 } as const
const ATOM = { lithium: 6.94, cobalt: 58.933, oxygen: 15.999 }, UNIT = ATOM.lithium + ATOM.cobalt + 2 * ATOM.oxygen
export const inCell = { cobalt: PHONE.battery * CELL.oxide * ATOM.cobalt / UNIT, lithium: PHONE.battery * CELL.oxide * ATOM.lithium / UNIT, graphite: PHONE.battery * CELL.graphite, copper: PHONE.battery * CELL.copper, aluminium: PHONE.battery * CELL.aluminium }

export type Stuff = 'glass' | 'aluminium' | 'plastic' | 'copper' | 'cobalt' | 'iron' | 'graphite' | 'zinc' | 'nickel' | 'lithium' | 'chromium' | 'silicon' | 'tin' | 'magnesium' | 'rare' | 'silver' | 'gallium' | 'germanium' | 'indium' | 'tantalum' | 'palladium' | 'gold'
/** What lies on the slab: grams in the whole phone, and grams in a cubic centimetre. Largest first; gold comes last because the story ends there. */
export const HEAPS: readonly { id: Stuff; grams: number; dense: number }[] = [
  { id: 'glass', grams: PHONE.glass, dense: 2.45 }, { id: 'aluminium', grams: MEASURED.aluminium + inCell.aluminium, dense: 2.70 }, { id: 'plastic', grams: PHONE.plastic, dense: 1.2 }, { id: 'copper', grams: MEASURED.copper + inCell.copper, dense: 8.96 },
  { id: 'cobalt', grams: inCell.cobalt, dense: 8.9 }, { id: 'iron', grams: MEASURED.iron, dense: 7.87 }, { id: 'graphite', grams: inCell.graphite, dense: 2.2 }, { id: 'zinc', grams: MEASURED.zinc, dense: 7.14 }, { id: 'nickel', grams: MEASURED.nickel, dense: 8.9 }, { id: 'lithium', grams: inCell.lithium, dense: 0.534 },
  { id: 'chromium', grams: MEASURED.chromium, dense: 7.19 }, { id: 'silicon', grams: MEASURED.silicon, dense: 2.33 }, { id: 'tin', grams: MEASURED.tin, dense: 7.31 }, { id: 'magnesium', grams: MEASURED.magnesium, dense: 1.74 }, { id: 'rare', grams: MEASURED.rare, dense: 7.0 },
  { id: 'silver', grams: MEASURED.silver, dense: 10.5 }, { id: 'gallium', grams: MEASURED.gallium, dense: 5.91 }, { id: 'germanium', grams: MEASURED.germanium, dense: 5.32 }, { id: 'indium', grams: MEASURED.indium, dense: 7.31 }, { id: 'tantalum', grams: MEASURED.tantalum, dense: 16.7 }, { id: 'palladium', grams: MEASURED.palladium, dense: 12.0 }, { id: 'gold', grams: MEASURED.gold, dense: 19.3 },
]
/** Centimetres across, if the metal were one ball. */
export const ball = (grams: number, dense: number) => 2 * (3 * grams / dense / 4 / Math.PI) ** (1 / 3)

/** Kilograms of rock moved for a kilogram of metal: ore and the bare rock over it, world average 2018 (Nassar and others 2022, table S4). */
export const ROCK = { gold: 3046349, palladium: 688473, silver: 22378, gallium: 15604, tantalum: 8946, tin: 2231, lithium: 1634, cobalt: 859, copper: 513, nickel: 250, zinc: 71, chromium: 18, magnesium: 10, iron: 9, aluminium: 7, silicon: 3 } as const
/** Kilograms of rock behind each metal of one phone. */
export const rockFor = (id: keyof typeof ROCK) => HEAPS.find(h => h.id === id)!.grams / 1000 * ROCK[id]
export const rockAll = (Object.keys(ROCK) as (keyof typeof ROCK)[]).reduce((sum, id) => sum + rockFor(id), 0)
/** The heaps of the last act, in the order of tools/rock-kg.json. */
export const ORE = ['gold', 'cobalt', 'copper', 'lithium', 'tin', 'silver'] as const
export const oreKg = [...ORE.map(rockFor), rockAll - ORE.reduce((sum, id) => sum + rockFor(id), 0)]

/** One gram of gold: grams of gold in a tonne of average ore, and in a tonne of old phones without batteries. */
export const GRAM = { inOre: 3, inPhones: 52, ore: 330, phones: 159 } as const
