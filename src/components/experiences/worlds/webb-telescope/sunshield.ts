import { clamp, ease, lerp, SHIELD, type Flight, type Point, type Side } from './model'

/** Coordinates of the corners and pivots are fitted to the flight configuration
 * photographs. The two pallets carry the stack with them, before the covers
 * roll away. From then on the corner lines control width and tension. */
export const PIVOT = 1.72
export const palletEnd = (end: Side) => end === 1 ? 10.25 : SHIELD.length - 10.25
export const arm = .32
export const trayLength = (end: Side) => palletEnd(end) - (PIVOT + arm)
export const flapLength = 2.2
export const boomStart = 1.925
export const boomEnd = SHIELD.width / 2 + .11
export const halfPack = .69
export const cornerX = .64

// External sleeve dimensions are fitted, not flight drawings. At full
// extension there is still an overlap inside the preceding sleeve. When
// retracted, the collars remain outside it and the hub is kept clear.
export const boomStages = 6, boomY = -.036
const stagger = .038, travel = (boomEnd - boomStart) / boomStages
const socket = boomStart - .069 - boomStages * stagger
export const cassette = { start: .627, end: socket, radius: .127 }
export const sleeveLength = stagger + travel + .062
export function sleeve(i: number, reach: number) {
  const tip = socket + (i + 1) * stagger + Math.min(reach - boomStart, (i + 1) * travel)
  return { start: tip - sleeveLength, end: tip, radius: .112 - i*.013 }
}

export function pallet(end: Side, f: Flight) {
  const open = end > 0 ? f.forward : f.aft
  const tilt = Math.PI / 2 * (1 - open)
  // Both parallel crank arms turn about crosswise axes.
  const crank = tilt * .545
  const root = PIVOT + Math.cos(crank) * arm
  const y = -.144 + Math.sin(crank) * arm
  return { end, open, root, y, tilt, sin: Math.sin(tilt), cos: Math.cos(tilt), length: trayLength(end) }
}
export type Pallet = ReturnType<typeof pallet>

/** Mounts on a pallet are measured up from the bed and along its long axis. */
export function onTray(p: Pallet, x: number, height: number, along: number): Point {
  return [x, p.y + p.cos * height + p.sin * along, p.end * (p.root - p.sin * height + p.cos * along)]
}

// The covers are released on day 5. Each side completes the roll-up as
// part of its day-6 command, before its own mid-boom starts to translate.
const clear = .046
const command = (side: Side, f: Flight) => side > 0 ? f.portBoom : f.starboardBoom

export function wound(end: Side, side: Side, f: Flight) {
  const released = end < 0 ? ease(0,.75,f.covers) : ease(.26,1,f.covers)
  return .78*released + .22*ease(0,clear,command(side,f))
}

function extension(side: Side, f: Flight) {
  const drive = command(side,f)
  return clamp((drive-clear)/(1-clear)) * ease(clear,.094,drive)
}

export function boom(side: Side, f: Flight) {
  return side * lerp(boomStart, boomEnd, extension(side, f))
}

/** For one layer and quadrant. Pull both sides of a layer at six corners.
 * Free the five films as a single pleated stack, then tension from the hot side.
 * Each opened gap also lifts every sheet still waiting for its turn. */
export function fabric(side: Side, p: Pallet, layer: number, f: Flight) {
  const spread = extension(side, f)
  const tight = f.tight[layer]
  const raised = f.tight.slice(0, layer).reduce((sum, u) => sum + u, 0)
  const half = SHIELD.width / 2 - .17 + (.17-layer*.041)*tight
  const tip = lerp(halfPack, cornerX - .018 * layer * tight, spread)
  const reach = p.length - .235 + (.235-.055*layer)*tight
  return { side, p, layer, tight, raised, spread, half, tip, reach }
}

export type Fabric = ReturnType<typeof fabric>
export const across = 44, along = 48

// Only in the section view, give the thin stack and then each opened
// gap extra room. Translate each sheet; never scale its own wrinkles.
export function cutawayHeight(y:number,layer:number,raised:number,amount:number) {
  return y + amount*(layer*.065 + raised*.587)
}

/**
 * Row shared across the sheet. v goes from mid-boom to front/rear pallet tip.
 * Inner radius leaves a central aperture for the extending tower.
 */
export function foldRow(m: Fabric, v: number) {
  const { p, spread } = m
  const s = (p.root + m.reach) * v
  const shaft = s - p.root
  const catenary = Math.sin(v * Math.PI)
  const packed = lerp(boomStart-.23,halfPack,ease(0,1.18,s))
  const maxX = lerp(packed, lerp(m.half, m.tip, v) - .43 * catenary, spread)
  const minX = Math.max(0, .594 - s * .31 - Math.max(0, s-.41)*.94)
  // A rounded fold around the root. All layers share a centre of
  // curvature. A sharp kink here would fold the top film through the bed.
  const radius = .65, span = radius * Math.tan(p.tilt/2)
  const bend = span ? p.tilt * clamp((shaft/span + 1) / 2) : 0
  const sin = Math.sin(bend), cos = Math.cos(bend)
  const z = p.end * (shaft <= -span ? s : shaft >= span ? p.root + shaft * p.cos
    : p.root - span + radius*sin)
  const y = shaft <= -span ? lerp(-.14, p.y, ease(.34,p.root-span,s))
    : shaft >= span ? p.y + shaft * p.sin : p.y + radius*(1-cos)
  return { m, v, s, maxX, minX, y, z, sin, cos, catenary }
}

// The fold pattern belongs to the sheet (u,v), not the pallet pose.
// All twenty quadrants can reuse one small grid of these coefficients.
export function creases(u: number, v: number) {
  const wave = Math.sin(v*Math.PI)
  const pleat = .046 * (1 - Math.abs(2*((u*11)%1) - 1))
  const ripple = Math.sin(47*v + 6*u)*Math.sin(24*u + 2*v)
  return {
    folded: pleat + .023*ripple*wave,
    drawn: .0042*Math.sin(13*u + v*3)*Math.min(1,u*9)*wave + .034*Math.sin(u*Math.PI) - pleat - .021*ripple*wave*Math.min(1,u*9),
    rim: (.006*Math.sin(9*u + 3*v)*Math.sin(11*v) - .078) * (wave*u)**2,
  }
}

/** u runs from the keel to the outside edge. The same displacement is used
 * on neighbouring folds while stacked to keep all five skins in order. */
export function filmPoint(row: ReturnType<typeof foldRow>, u: number, out: Point = [0, 0, 0], fold = creases(u,row.v)): Point {
  const { m, v, maxX, minX, y, z, sin, cos } = row
  const { side, layer, raised, spread, tight, p } = m
  const x = lerp(minX, maxX, u)
  const lateral = x / (SHIELD.width / 2)
  const portion = raised ? Math.min(1,v*v + lateral*lateral) ** .725 : 0
  const spacing = lerp(SHIELD.centreGap, SHIELD.rimGap, portion)
  const relaxed = fold.folded + ease(0,.69,spread)*fold.drawn
  const skin = .285 + layer*.017 + raised*(spacing-.017)
    + .027*(1-tight) + (1-.988*tight)*relaxed + spread*fold.rim
  out[0] = side * x
  out[1] = y + skin * cos
  out[2] = z - p.end * skin * sin
  return out
}
