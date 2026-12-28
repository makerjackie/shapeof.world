/**
 * Where things are on the breakfast table, how the page looks at it, and where the spoon goes in each demo.
 *
 * One unit is the radius of the liquid in a cup and y points up, exactly as in the pictures made by
 * art/table.blend.py. The numbers in LAYOUTS have to match that script.
 */
export type Spot = { x: number; y: number }
export type Layout = {
  /** Edges of the baked picture. */
  box: { x0: number; x1: number; y0: number; y1: number }
  /** How much more wood there is above it: the picture mirrored, behind the site's header on short phones. */
  over: number
  coffee: Spot
  honey: Spot
  /** Where the two spoons lie when nobody is stirring, and how far they are turned there. The second waits past the edge of most pages. */
  rest: readonly [Spot & { turn: number }, Spot & { turn: number }]
  /** How far the handle leans over to the right while stirring, clear of the words. */
  lean: number
}

export const LAYOUTS = {
  /** Cups side by side. */
  wide: {
    box: { x0: -5.6, x1: 4.6, y0: -3.1, y1: 3.1 }, over: 0,
    coffee: { x: -1.5, y: 0 }, honey: { x: 1.5, y: 0 },
    rest: [{ x: -0.12, y: 0.98, turn: -0.68 }, { x: 3.7, y: -0.5, turn: 0 }],
    lean: -0.12,
  },
  /** Upright phones: honey below the coffee. */
  tall: {
    box: { x0: -2.9, x1: 2.9, y0: -4.4, y1: 5 }, over: 1.1,
    coffee: { x: -0.42, y: 1.3 }, honey: { x: 0.42, y: -1.3 },
    rest: [{ x: 1.14, y: 1.02, turn: 0 }, { x: 2.5, y: -1, turn: 0 }],
    lean: -0.5,
  },
} as const satisfies Record<string, Layout>

/** Look at both cups, or lean in over the coffee. On upright phones `play` leaves room for two buttons. */
export type Shot = 'both' | 'coffee' | 'play'

/** How fast the liquid loses its speed, per second. Real honey stops sooner still. */
export const COFFEE = 0.3
export const HONEY = 5

export type View = { layout: keyof typeof LAYOUTS; /** px per unit */ scale: number; /** the point of the table at the bottom left of the page */ left: number; bottom: number }

/**
 * Fits what matters into the part of the page that the words and the bar leave free, and never shows
 * the edge of the picture (or, above it, of its mirror image).
 */
export function viewOf(width: number, height: number, shot: Shot): View {
  const w = Math.max(1, width), h = Math.max(1, height)
  const layout = w / h < 0.9 ? 'tall' : 'wide', { box, over, coffee, honey } = LAYOUTS[layout], low = h < 510
  const free = layout === 'tall'
    ? { left: 8, right: w - 8, top: h * (h < 700 ? 0.345 : shot === 'play' ? 0.305 : 0.25), bottom: h - 92 }
    : low
      ? { left: w * 0.33, right: w - 14, top: 52, bottom: h - 46 }
      : { left: w * (shot === 'coffee' ? 0.36 : 0.27), right: w - 26, top: 78, bottom: h - 112 }
  // Cup, rim and a little air; handles may leave the page.
  const reach = layout === 'tall' && shot === 'coffee' ? 1.24 : 1.32
  const cups = shot === 'coffee' ? [coffee] : [coffee, honey]
  const x0 = Math.min(...cups.map(c => c.x)) - reach, x1 = Math.max(...cups.map(c => c.x)) + reach
  const y0 = Math.min(...cups.map(c => c.y)) - reach, y1 = Math.max(...cups.map(c => c.y)) + reach
  const cover = Math.max(w / (box.x1 - box.x0), h / (box.y1 + over - box.y0))
  const scale = Math.max(cover, Math.min((free.right - free.left) / (x1 - x0), (free.bottom - free.top) / (y1 - y0)))
  const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value))
  return {
    layout, scale,
    left: clamp((x0 + x1) / 2 - (free.left + free.right) / 2 / scale, box.x0, box.x1 - w / scale),
    bottom: clamp((y0 + y1) / 2 - (h - (free.top + free.bottom) / 2) / scale, box.y0, box.y1 + over - h / scale),
  }
}

/** Is a point, measured from the middle of a cup, on the liquid? */
export const inCup = ({ x, y }: Spot, margin = 0) => Math.hypot(x, y) <= 1 - margin

export type Stroke = 'stir' | 'push'
export const STROKE_SECONDS: Record<Stroke, number> = { stir: 3.6, push: 0.55 }

const easeInOut = (t: number) => t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2

/**
 * Where the spoon is `t` seconds into a stroke, measured from the middle of the cup, or null once it is out.
 * - stir: two clockwise laps around the cup, starting slow.
 * - push: one straight, quick stroke from left to right.
 */
export function strokeAt(stroke: Stroke, t: number): Spot | null {
  if (t < 0 || t > STROKE_SECONDS[stroke]) return null
  if (stroke === 'stir') {
    // Ease in over the first half lap so the stroke starts gently.
    const travelled = t < 0.6 ? 0.3 * (t / 0.6) ** 2 : 0.3 + (t - 0.6)
    const angle = Math.PI / 2 - (travelled / 1.6) * Math.PI * 2
    return { x: Math.cos(angle) * 0.56, y: Math.sin(angle) * 0.56 }
  }
  return { x: -0.72 + 1.1 * easeInOut(t / STROKE_SECONDS.push), y: -0.04 }
}
