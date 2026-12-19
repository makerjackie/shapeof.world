/**
 * Camera shots for the landing, and the cut list the opening loop plays.
 *
 * Every shot except "top" is a camera operator, not a locked-off frame: it has a rest framing
 * (the composition it settles into at touchdown) and, while the stage is still high, it tilts
 * and zooms so the stage stays in the picture. Framing is computed from the simulated positions
 * each frame, so it follows any flight, not a script. Positions and lenses differ from the C0
 * storyboard (section 8.3) where the deck is too small or the sun is in the wrong place:
 * - "top" (desktop 1): beside the interstage top, looking down the body. The fin it sits next to
 *   is kept to a corner; the sun glint cannot sit under the droneship from here (the sun is 7°
 *   up, its mirror point lies near the horizon, far outside a view 50-100° below horizontal).
 * - "legs" (desktop 2): from a short mast at the bow corner (5 m above the deck), zooming from
 *   about 600 mm (the stage 2 km up) to about 35 mm (the last seconds) so the stage stays about
 *   half the frame height.
 * - "deck" (desktop 3): a pan-tilt camera on a mast behind the stern blast wall, 44 m from the
 *   target. It follows the stage down and settles at 20 mm with the horizon low in the frame
 *   (the deck is 91 x 52 m; nothing on it is far enough for a longer lens at touchdown).
 * - "phone" (far): a support boat 2.6 km away, on the side away from the sun so the sun and its
 *   glitter sit behind the droneship. It starts wide (the stage is 40° up) and zooms in as the
 *   stage comes down, ending on a long lens like a phone or a broadcast camera on the boat.
 */

import * as T from 'three'

import { BODY_RADIUS, BOOSTER_LENGTH, STATIONS } from './rocket-geometry'

export type ShotId = 'top' | 'legs' | 'deck' | 'phone'
export type CameraMode = ShotId | 'orbit'

export const SHOT_IDS: ReadonlyArray<ShotId> = ['top', 'legs', 'deck', 'phone']

const DEG = Math.PI / 180

/** Full-frame equivalent focal length to horizontal field of view (36 mm width), degrees. */
export function focalToHfov(mm: number) {
  return (2 * Math.atan(18 / mm)) / DEG
}

/** Vertical field of view for a horizontal one and an aspect ratio, degrees. */
export function hfovToVfov(hfov: number, aspect: number) {
  return (2 * Math.atan(Math.tan((hfov * DEG) / 2) / aspect)) / DEG
}

export type FrameContext = {
  /** Viewport width / height. */
  aspect: number
  /** World positions this frame. */
  nozzle: T.Vector3
  /** Unit vector along the stage from the nozzle exit toward the nose. */
  axis: T.Vector3
  /** Height of the nozzle exit above the deck, m. */
  height: number
  /** How far the feet hang below the nozzle exit, m. */
  footDrop: number
  /** Ship frame (deck centre, +Y up, +Z bow) to world. */
  ship: T.Matrix4
  /** Rocket frame (nozzle exit, +Y along the body, turned by the stage yaw) to world. */
  rocket: T.Matrix4
}

export type CameraFrame = {
  position: T.Vector3
  target: T.Vector3
  up: T.Vector3
  /** Vertical field of view, degrees. */
  vfov: number
  near: number
  /** Onboard-camera lens character (barrel distortion, fringing), 0..1. */
  lens: number
  /** Vibration amplitude, radians. */
  shake: number
  exposure: number
  haze: number
}

export function newCameraFrame(): CameraFrame {
  return { position: new T.Vector3(), target: new T.Vector3(), up: new T.Vector3(0, 1, 0), vfov: 40, near: 0.5, lens: 0, shake: 0, exposure: 1, haze: 1 }
}

// --- The onboard shot ---------------------------------------------------------------------

/** Placement of the onboard camera beside a fin, in the rocket frame. Tunable with ?rltop=deg,standoff,tilt,mm. */
function topParameters() {
  const defaults = { fromFin: 31, standoff: 1.25, tilt: 14, mm: 21 }
  if (typeof window === 'undefined') return defaults
  const raw = new URLSearchParams(window.location.search).get('rltop')
  if (!raw) return defaults
  const [fromFin, standoff, tilt, mm] = raw.split(',').map(Number)
  return {
    fromFin: Number.isFinite(fromFin) ? fromFin : defaults.fromFin,
    standoff: Number.isFinite(standoff) ? standoff : defaults.standoff,
    tilt: Number.isFinite(tilt) ? tilt : defaults.tilt,
    mm: Number.isFinite(mm) ? mm : defaults.mm,
  }
}

const TOP = (() => {
  const p = topParameters()
  // The fin on the sun side, so its lattice throws a shadow on the body below the camera.
  const fin = STATIONS[2]
  const a = fin - p.fromFin * DEG
  const radial = new T.Vector3(Math.cos(a), 0, Math.sin(a))
  const tangent = new T.Vector3(-Math.sin(a), 0, Math.cos(a))
  const position = radial.clone().multiplyScalar(BODY_RADIUS + p.standoff).setY(BOOSTER_LENGTH + 0.15)
  // Look down the body, tipped outboard so the stage runs down one side of the frame.
  // (radial, up, tangent) is right-handed, so a positive turn about the tangent tips -Y outboard.
  const forward = new T.Vector3(0, -1, 0).applyAxisAngle(tangent, p.tilt * DEG)
  const forwardPortrait = new T.Vector3(0, -1, 0).applyAxisAngle(tangent, (p.tilt * 0.55) * DEG)
  return {
    position,
    target: position.clone().addScaledVector(forward, 40),
    up: tangent,
    portraitTarget: position.clone().addScaledVector(forwardPortrait, 40),
    portraitUp: radial.clone().negate(),
    hfov: focalToHfov(p.mm),
    vfovPortrait: 78,
  }
})()

function topFrame(ctx: FrameContext, out: CameraFrame) {
  const portrait = ctx.aspect < 1
  out.position.copy(TOP.position).applyMatrix4(ctx.rocket)
  out.target.copy(portrait ? TOP.portraitTarget : TOP.target).applyMatrix4(ctx.rocket)
  out.up.copy(portrait ? TOP.portraitUp : TOP.up).transformDirection(ctx.rocket)
  out.vfov = portrait ? TOP.vfovPortrait : hfovToVfov(TOP.hfov, ctx.aspect)
  out.near = 0.08
  out.lens = 1
  out.shake = 0.0012
  out.exposure = 1
  out.haze = 1
  return out
}

// --- Operator shots -----------------------------------------------------------------------

type Operator = {
  /** Camera position in the ship frame. */
  position: T.Vector3
  /** Rest framing: look toward this ship-frame point horizontally, horizon at this share of the frame height. */
  restToward: T.Vector3
  horizonAt: number
  restHfov: number
  restVfovPortrait: number
  /** Exposure trim for this camera (1 = scene exposure). */
  exposure: number
  /** Share of the aerial-perspective haze kept (a long lens into the sun reads hazier than the eye). */
  haze: number
  /** Narrowest and widest vertical field of view while following, degrees. */
  minVfov: number
  maxVfov: number
  /** Share of the frame height the stage should fill while it is being followed. */
  fill: number
  /** Keep the deck centre in the frame too (the far shot). */
  includeDeck: boolean
  /** Always follow the stage, never settle (the low-angle tracking shot). */
  alwaysFollow: boolean
  /** The rest lens is the widest this camera goes (the stern camera, close to the stage). */
  restIsWidest: boolean
}

export const OPERATORS: Record<Exclude<ShotId, 'top'>, Operator> = {
  legs: {
    position: new T.Vector3(-20, 5, 43.5),
    restToward: new T.Vector3(0, 0, 0),
    horizonAt: 0.2,
    restHfov: focalToHfov(35),
    restVfovPortrait: 60,
    exposure: 1,
    haze: 1,
    minVfov: 1.6,
    maxVfov: 52,
    fill: 0.52,
    includeDeck: false,
    alwaysFollow: true,
    restIsWidest: false,
  },
  deck: {
    position: new T.Vector3(6, 9.6, -43.6),
    restToward: new T.Vector3(0, 0, 0),
    horizonAt: 0.17,
    restHfov: focalToHfov(16),
    restVfovPortrait: 80,
    exposure: 1,
    haze: 1,
    minVfov: 5,
    maxVfov: 78,
    fill: 0.36,
    includeDeck: false,
    alwaysFollow: false,
    restIsWidest: true,
  },
  phone: {
    // 2.6 km from the deck centre on the bearing 105° (the sun is at 242°, so it stands about 40°
    // left of the droneship and lights the stage from behind and the side), eye 8 m above the sea.
    position: new T.Vector3(2600 * Math.cos(105 * DEG), 4.8, 2600 * Math.sin(105 * DEG)),
    restToward: new T.Vector3(0, 0, 0),
    horizonAt: 0.3,
    restHfov: 5.2,
    restVfovPortrait: 7.5,
    exposure: 0.62,
    haze: 0.5,
    minVfov: 2.6,
    maxVfov: 50,
    fill: 0.34,
    includeDeck: true,
    alwaysFollow: false,
    restIsWidest: false,
  },
}

const scratch = {
  c: new T.Vector3(),
  u: new T.Vector3(),
  f: new T.Vector3(),
  r: new T.Vector3(),
  d: new T.Vector3(),
  p: new T.Vector3(),
  q: new T.Vector3(),
  points: Array.from({ length: 5 }, () => new T.Vector3()),
}

function operatorFrame(op: Operator, ctx: FrameContext, out: CameraFrame) {
  const s = scratch
  const portrait = ctx.aspect < 1
  const camera = s.c.copy(op.position).applyMatrix4(ctx.ship)
  const up = s.u.set(0, 1, 0).transformDirection(ctx.ship)
  // Rest yaw: horizontally toward the rest point.
  const toward = s.p.copy(op.restToward).applyMatrix4(ctx.ship).sub(camera)
  toward.addScaledVector(up, -toward.dot(up)).normalize()
  const forward = s.f.copy(toward)
  const right = s.r.crossVectors(forward, up).normalize()
  const angles = (point: T.Vector3) => {
    const d = s.d.subVectors(point, camera).normalize()
    return { pitch: Math.asin(Math.max(-1, Math.min(1, d.dot(up)))), yaw: Math.atan2(d.dot(right), d.dot(forward)) }
  }
  const restVfov = (portrait ? op.restVfovPortrait : hfovToVfov(op.restHfov, ctx.aspect)) * DEG
  const restPitch = (0.5 - op.horizonAt) * restVfov
  // The stage as seen from here: nose, nozzle, feet and a stretch of the flame below.
  const flame = Math.max(0, Math.min(24, ctx.height - 0.5))
  const [nose, nozzle, feet, plume] = s.points
  nose.copy(ctx.nozzle).addScaledVector(ctx.axis, BOOSTER_LENGTH)
  nozzle.copy(ctx.nozzle)
  feet.copy(ctx.nozzle).addScaledVector(ctx.axis, -ctx.footDrop)
  plume.copy(ctx.nozzle).addScaledVector(ctx.axis, -Math.max(ctx.footDrop, flame))
  const stage = [nose, nozzle, feet, plume].map(angles)
  let top = Math.max(...stage.map((a) => a.pitch))
  let bottom = Math.min(...stage.map((a) => a.pitch))
  let yawMin = Math.min(...stage.map((a) => a.yaw))
  let yawMax = Math.max(...stage.map((a) => a.yaw))
  const span = top - bottom
  // Lens: the stage fills `fill` of the height while followed, never tighter than minVfov.
  let vfov = Math.max(op.minVfov * DEG, span / op.fill)
  if (op.includeDeck) {
    const deck = angles(s.q.set(0, 0, 0).applyMatrix4(ctx.ship))
    top = Math.max(top, deck.pitch)
    bottom = Math.min(bottom, deck.pitch - 0.25 * DEG)
    yawMin = Math.min(yawMin, deck.yaw)
    yawMax = Math.max(yawMax, deck.yaw)
    vfov = Math.max(vfov, (top - bottom) / 0.62)
  }
  const aspectH = (v: number) => 2 * Math.atan(Math.tan(v / 2) * ctx.aspect)
  // Wide enough horizontally for the yaw spread.
  while (aspectH(vfov) < (yawMax - yawMin) * 1.25 && vfov < op.maxVfov * DEG) vfov *= 1.08
  const widest = op.restIsWidest ? restVfov : op.maxVfov * DEG
  vfov = Math.min(widest, Math.max(op.minVfov * DEG, vfov))
  // Pitch: as close to the rest framing as the stage allows.
  const margin = vfov * (op.alwaysFollow ? 0.1 : 0.04)
  const low = top + margin - vfov / 2
  const high = bottom - margin + vfov / 2
  let pitch = op.alwaysFollow ? (top + bottom) / 2 : Math.min(high, Math.max(low, restPitch))
  if (low > high) pitch = (top + bottom) / 2
  pitch = Math.min(88 * DEG, Math.max(-60 * DEG, pitch))
  const yaw = (yawMin + yawMax) / 2
  const dir = s.d
    .copy(forward)
    .multiplyScalar(Math.cos(yaw))
    .addScaledVector(right, Math.sin(yaw))
    .multiplyScalar(Math.cos(pitch))
    .addScaledVector(up, Math.sin(pitch))
  out.position.copy(camera)
  out.target.copy(camera).addScaledVector(dir, 100)
  // Looking steeply up, the world up is nearly along the view: lean the frame's up back toward
  // the camera so the roll stays steady.
  const steep = Math.max(0, (pitch - 55 * DEG) / (35 * DEG))
  out.up.copy(up).addScaledVector(forward, -1.4 * steep).normalize()
  out.vfov = vfov / DEG
  out.near = op === OPERATORS.phone ? 2 : 0.3
  out.lens = 0
  out.shake = op === OPERATORS.phone ? 0.00012 : 0
  out.exposure = op.exposure
  out.haze = op.haze
  return out
}

export function shotFrame(mode: ShotId, ctx: FrameContext, out: CameraFrame): CameraFrame {
  if (mode === 'top') return topFrame(ctx, out)
  return operatorFrame(OPERATORS[mode], ctx, out)
}

// --- The cut list ---------------------------------------------------------------------------

/** One cut of the opening loop, from `from` seconds relative to touchdown. */
export type Cut = { from: number; shot: ShotId }

/**
 * The opening loop as a short film: the stage as a point of fire above the distant droneship,
 * the onboard view as the deck grows, the low tracking shot as the legs open (cut on the legs
 * mark), the stern camera through touchdown (the touchdown mark sits inside it), and the far
 * camera again as the smoke drifts off.
 */
export function cutList(legsLead: number): ReadonlyArray<Cut> {
  return [
    { from: -Infinity, shot: 'phone' },
    { from: -14, shot: 'top' },
    { from: -legsLead, shot: 'legs' },
    { from: -2.4, shot: 'deck' },
    { from: 1.4, shot: 'phone' },
  ]
}

export function shotAt(cuts: ReadonlyArray<Cut>, sinceTouchdown: number): ShotId {
  let shot: ShotId = cuts[0].shot
  for (const cut of cuts) if (sinceTouchdown >= cut.from) shot = cut.shot
  return shot
}
