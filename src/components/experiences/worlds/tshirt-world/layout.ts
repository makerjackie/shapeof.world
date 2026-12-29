/** Where everything lies: which piece of cloth goes where on the table, and where the table sits on the screen. */
import { chord, clip, CUFF, cutAt, HEM, middle, sleeveCut, type Cut, type Point } from './cloth'
import { BASE, cents, CLIMB, FAIR, GROUPS, PRICE, sum, TOP, type Group } from './model'
import { START, type State } from './state'

export type Shape = 'wide' | 'tall' | 'low'
export const shapeOf = (w: number, h: number): Shape => (w <= 720 && h > w ? 'tall' : w / h < 0.9 ? 'tall' : h <= 510 && w > h ? 'low' : 'wide')

/** Everything that moves. The scene eases from one of these to the next. */
export type Pose = {
  /** Price the large shirt stands for; its area follows. */
  price: number
  /** Euros in the workers' strip, and how many of those were added outside the old hem. */
  strip: number
  extra: number
  /** Euros of new cloth along the bottom hem, for everybody else. */
  band: number
  /** 0 one shirt, 1 cut into pieces. */
  apart: number
  /** The strip lies a little off the sleeve. */
  lift: number
  /** How far the pieces have their own shade, and the strip its red. */
  shade: number
  red: number
}
export type PieceId = Group | 'worker' | 'band'
/** Maps cloth centimetres to table centimetres: turn about the pivot, scale, move. */
export type Place = { scale: number; turn: number; px: number; py: number; x: number; y: number }
export type Piece = { id: PieceId; low: Cut | null; high: Cut | null; place: Place }

export const ROAD = sum(BASE, GROUPS.road), FACTORY = cents(sum(BASE, GROUPS.factory) + BASE.worker)
/** What a living wage adds to the workers' strip, and what the usual percentages then add for everyone else. */
export const MORE = cents(FAIR.worker - BASE.worker), OTHERS = cents(sum(CLIMB) - sum(FAIR))
const NONE: Cut = { x: 1, y: 0, c: -200 }

export function poseOf(s: State): Pose {
  const rest: Pose = { price: PRICE, strip: BASE.worker, extra: 0, band: 0, apart: 0, lift: 0, shade: 0, red: 0 }
  switch (s.at) {
    case 'shirt': return rest
    case 'guess': return s.told ? { ...rest, red: 1, lift: 1 } : { ...rest, strip: s.guess ?? START, red: 1 }
    case 'split': return { ...rest, apart: 1, shade: 1, red: 1 }
    case 'raise': return { ...rest, price: s.price, shade: 1, red: 1 }
    case 'wage': return { ...rest, strip: FAIR.worker, extra: MORE, band: s.climb ? OTHERS : 0, red: 1 }
  }
}

export const transform = (p: Place, [x, y]: Point): Point => {
  const c = Math.cos(p.turn), s = Math.sin(p.turn), u = (x - p.px) * p.scale, v = (y - p.py) * p.scale
  return [c * u - s * v + p.px * p.scale + p.x, s * u + c * v + p.py * p.scale + p.y]
}
export const back = (p: Place, [x, y]: Point): Point => {
  const c = Math.cos(p.turn), s = Math.sin(p.turn), u = x - p.px * p.scale - p.x, v = y - p.py * p.scale - p.y
  return [(c * u + s * v) / p.scale + p.px, (-s * u + c * v) / p.scale + p.py]
}

/** Bottom first. A piece whose two cuts have met is empty and is left out. */
export function piecesOf(p: Pose): Piece[] {
  const scale = Math.sqrt(p.price / PRICE), e = p.apart, inner = Math.max(0, p.strip - p.extra)
  const at = (euros: number) => sleeveCut(Math.min(1, Math.max(0, euros) / p.price))
  const first = at(inner), second = at(Math.max(inner, FACTORY)), third = at(Math.max(inner, FACTORY + ROAD))
  const place = (px: number, py: number, x: number, y: number, turn: number): Place => ({ scale, px, py, x: x * e, y: y * e, turn: turn * e })
  const pieces: Piece[] = []
  if (p.band > 0.004) {
    // Its upper edge is tucked under the old hem, which is not straight.
    const cut = cutAt(p.band / PRICE, 0, 1), tuck = 0.8
    pieces.push({ id: 'band', low: null, high: { ...cut, c: cut.c + tuck }, place: { scale: 1, turn: 0, px: 0, py: 0, x: 0, y: HEM - cut.c } })
  }
  pieces.push({ id: 'shop', low: third, high: null, place: place(10, -2, 7, 0, 0.02) })
  if (inner < FACTORY + ROAD) pieces.push({ id: 'road', low: second, high: third, place: place(-13, 0, -1.5, -1.2, -0.012) })
  if (inner < FACTORY) pieces.push({ id: 'factory', low: first, high: second, place: place(-28, 10, -9.5, 0.4, -0.05) })
  const high = sleeveCut(p.strip / PRICE), old = p.extra ? sleeveCut(inner / PRICE) : high, out = high.c - old.c + p.lift * 2.6
  pieces.push({
    id: 'worker', low: null, high,
    place: { scale: 1, turn: -0.1 * e - 0.05 * p.lift, px: CUFF.x, py: CUFF.y, x: (scale - 1) * CUFF.x - CUFF.nx * out - 13.5 * e, y: (scale - 1) * CUFF.y - CUFF.ny * out - 3.6 * e },
  })
  return pieces
}

export const areaShape = (piece: Piece): Point[] => {
  let shape = clip(piece.high ?? { x: 1, y: 0, c: 200 })
  const low = piece.low ?? NONE
  // What a cut along the sleeve takes from the next piece is too little to move its middle.
  if (piece.low && !piece.low.sleeve) shape = clip({ x: -low.x, y: -low.y, c: -low.c }, shape)
  return shape
}
/** Where a piece has room for its name: its middle, or the sleeve for the one that is a sleeve and a narrow strip. */
export const centreOf = (piece: Piece): Point => transform(piece.place, piece.id === 'factory' ? [-31, 15.6] : middle(areaShape(piece)))
/** Middle of the line the scissors are on. */
export function handleOf(strip: number): { at: Point; from: Point; to: Point } {
  const [a, b] = chord(sleeveCut(strip / PRICE))
  return { at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], from: a, to: b }
}

/** The tape measure the price tag is pulled along: across the table, and at which height the two ends of the scale lie. */
export const TAPE: Record<Shape, { x: number; low: number; high: number }> = {
  wide: { x: 70, low: -30, high: 41 }, low: { x: 71, low: -24, high: 41 }, tall: { x: 48, low: -51, high: -6 },
}
export const heightOf = (price: number, shape: Shape) => TAPE[shape].low + ((price - PRICE) / (TOP - PRICE)) * (TAPE[shape].high - TAPE[shape].low)
export const priceAt = (height: number, shape: Shape) => PRICE + ((height - TAPE[shape].low) / (TAPE[shape].high - TAPE[shape].low)) * (TOP - PRICE)

/** The price tag: where its hole lies on the table, where its string is tied to the shirt, how it is turned, and whether it is there. */
export type Hang = { x: number; y: number; tx: number; ty: number; turn: number; show: number }
export function hangOf(s: State, shape: Shape): Hang {
  const chest = { x: 14.5, y: 17.5, tx: 8.9, ty: 26.4, turn: 6, show: 1 }
  // Small screens keep the tag out of the way of the chalk.
  if (s.at === 'split' || (s.at === 'guess' && shape !== 'wide')) return { ...chest, show: 0 }
  if (s.at === 'raise') { const scale = Math.sqrt(s.price / PRICE); return { x: TAPE[shape].x, y: heightOf(s.price, shape), tx: 25 * scale, ty: -7 * scale, turn: 0, show: 1 } }
  if (s.at === 'wage' && !s.climb) return { ...chest, ...(shape === 'tall' ? { x: -3, y: 12, tx: 1, ty: 25.4, turn: 4 } : {}) }
  return chest
}

type Box = { x0: number; y0: number; x1: number; y1: number }
/** The part of the table, in centimetres, that a step needs to show. */
export function frameOf(s: State, shape: Shape): Box {
  const tall = shape === 'tall', whole = { x0: -44, y0: -38, x1: 44, y1: 38 }
  if (s.at === 'split') return { x0: -61, y0: -38, x1: 50, y1: 38 }
  if (s.at === 'raise') return tall ? { x0: -60, y0: -78, x1: 61, y1: 51 } : { x0: -61, y0: -53, x1: 80, y1: 51 }
  if (s.at === 'wage') return s.climb ? { x0: -48, y0: -42, x1: 44, y1: 38 } : tall ? { x0: -50, y0: -38, x1: 12, y1: 38 } : { ...whole, x0: -50 }
  if (s.at === 'guess' && s.told) {
    // An upright phone moves in on the sleeve, but never so close that the visitor's own chalk line is out of the picture.
    const line = s.guess === null ? -40 : Math.max(...chord(sleeveCut(s.guess / PRICE)).map(([x]) => x))
    return { ...whole, x0: -50, x1: tall ? Math.min(44, Math.max(12, line + 15)) : 44 }
  }
  return whole
}

export type Camera = { k: number; x: number; y: number }
/** Fits that part between the words and the controls. `clear` is the lower edge of the words on an upright phone. */
export function cameraOf(s: State, w: number, h: number, clear: number): Camera {
  const shape = shapeOf(w, h), box = frameOf(s, shape), first = s.at === 'shirt'
  // Words that change while something is being dragged must not push the shirt about.
  const least = s.at === 'raise' || (s.at === 'guess' && !s.told) ? Math.max(212, h * 0.28) : h * 0.2
  const room = shape === 'tall' ? { x0: w * 0.015, x1: w * 0.985, y0: Math.max(clear + 12, least), y1: h - 126 }
    : shape === 'low' ? { x0: w * (first ? 0.46 : 0.37), x1: w * 0.985, y0: 46, y1: h - 52 }
      : { x0: w * (first ? 0.45 : 0.31), x1: w * 0.975, y0: 74, y1: h - 96 }
  const k = Math.min((room.x1 - room.x0) / (box.x1 - box.x0), (room.y1 - room.y0) / (box.y1 - box.y0))
  return { k, x: (room.x0 + room.x1) / 2 - ((box.x0 + box.x1) / 2) * k, y: (room.y0 + room.y1) / 2 + ((box.y0 + box.y1) / 2) * k }
}
export const toScreen = (c: Camera, [x, y]: Point): Point => [c.x + x * c.k, c.y - y * c.k]
export const toTable = (c: Camera, x: number, y: number): Point => [(x - c.x) / c.k, (c.y - y) / c.k]
