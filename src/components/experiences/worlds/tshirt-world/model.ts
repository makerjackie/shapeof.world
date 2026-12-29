/**
 * Who gets what when one T-shirt is sold, from a single source: Fair Wear Foundation, "Climbing the Ladder
 * to Living Wages" (August 2012), pages 16 to 21. One T-shirt of Fairtrade cotton, made in Tirupur, India,
 * during a 2011 pilot and sold for 29 euros. See SOURCE.md.
 */
export const PARTS = ['worker', 'fabric', 'overhead', 'margin', 'transport', 'agent', 'brand', 'shop'] as const
export type Part = (typeof PARTS)[number]
export type Bill = Record<Part, number>

/** As it was sold. */
export const BASE: Bill = { worker: 0.18, fabric: 3.4, overhead: 0.27, margin: 1.15, transport: 2.19, agent: 1.2, brand: 3.61, shop: 17 }
/** Workers paid the Asia Floor Wage of 2011, everyone else keeps the same amount in euros. */
export const FAIR: Bill = { ...BASE, worker: 0.45 }
/** The same rise, but factory, agent, brand and shop keep their usual percentages. */
export const CLIMB: Bill = { ...FAIR, margin: 1.24, agent: 1.26, brand: 3.85, shop: 17.91 }

/** Monthly pay in the pilot factory (the most common wage) and the Asia Floor Wage for India in 2011, in rupees. */
export const PAY = { now: 3302, enough: 7967 }

/** Beside the workers' strip the shirt falls into three large pieces: what stays with the shop, what is added on the way, and the rest of what the factory is paid. */
export const GROUPS = {
  shop: ['shop'],
  road: ['brand', 'transport', 'agent'],
  factory: ['fabric', 'margin', 'overhead'],
} as const satisfies Record<string, readonly Part[]>
export type Group = keyof typeof GROUPS

export const cents = (value: number) => Math.round(value * 100) / 100
export const sum = (bill: Bill, parts: readonly Part[] = PARTS) => cents(parts.reduce((total, part) => total + bill[part], 0))
export const PRICE = sum(BASE)
/** How far the price tag goes in the experiment. */
export const TOP = 60

/** An assumption, not a finding: only the price on the tag changes, so every extra euro stays with the shop. */
export const raise = (price: number): Bill => ({ ...BASE, shop: cents(BASE.shop + price - PRICE) })

export const euro = (value: number) => `€${value.toFixed(2)}`
