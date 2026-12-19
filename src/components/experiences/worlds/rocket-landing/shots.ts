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
  /** Tall screens keep the controls at the bottom: lift the horizon there. */
  horizonAtPortrait?: number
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
    horizonAtPortrait: 0.26,
    restHfov: focalToHfov(16),
    restVfovPortrait: 84,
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
  dirs: Array.from({ length: 5 }, () => new T.Vector3()),
  centre: new T.Vector3(),
}

/**
 * Framing from directions, not pitch and yaw: near the zenith pitch differences collapse, which
 * once zoomed the low shot into a blurred close-up of the soot-black engine bay (a near-black
 * frame). The stage's angular size is the cone around its points; the camera blends from its rest
 * composition to that cone as the stage leaves the rest frame.
 */
function operatorFrame(op: Operator, ctx: FrameContext, out: CameraFrame) {
  const s = scratch
  const portrait = ctx.aspect < 1
  const camera = s.c.copy(op.position).applyMatrix4(ctx.ship)
  const up = s.u.set(0, 1, 0).transformDirection(ctx.ship)
  // Rest framing: horizontally toward the rest point, pitched so the horizon sits at horizonAt.
  const forward = s.f.copy(op.restToward).applyMatrix4(ctx.ship).sub(camera)
  forward.addScaledVector(up, -forward.dot(up)).normalize()
  const right = s.r.crossVectors(forward, up).normalize()
  const restVfov = (portrait ? op.restVfovPortrait : hfovToVfov(op.restHfov, ctx.aspect)) * DEG
  const restPitch = (0.5 - (portrait ? (op.horizonAtPortrait ?? op.horizonAt) : op.horizonAt)) * restVfov
  const restDir = s.p.copy(forward).multiplyScalar(Math.cos(restPitch)).addScaledVector(up, Math.sin(restPitch))
  const restUp = s.q.crossVectors(right, restDir).normalize()
  // The stage as seen from here: nose, nozzle, feet and a stretch of the flame below.
  const flame = Math.max(0, Math.min(24, ctx.height - 0.5))
  const [nose, nozzle, feet, plume, deck] = s.points
  nose.copy(ctx.nozzle).addScaledVector(ctx.axis, BOOSTER_LENGTH)
  nozzle.copy(ctx.nozzle)
  feet.copy(ctx.nozzle).addScaledVector(ctx.axis, -ctx.footDrop)
  plume.copy(ctx.nozzle).addScaledVector(ctx.axis, -Math.max(ctx.footDrop, flame))
  deck.set(0, 0, 0).applyMatrix4(ctx.ship)
  const stage = [nose, nozzle, feet, plume]
  const framed = op.includeDeck ? [...stage, deck] : stage
  const dirs = framed.map((p, i) => s.dirs[i].copy(p).sub(camera).normalize())
  // Follow framing: the smallest cone round the points (Badoiu-Clarkson iterations: step toward
  // the farthest direction), so one far point (the deck) is not outvoted by four close ones.
  const centre = s.centre.set(0, 0, 0)
  dirs.forEach((d) => centre.add(d))
  centre.normalize()
  for (let k = 1; k <= 24; k++) {
    let far = dirs[0]
    let farDot = 2
    for (const d of dirs) {
      const dot = d.dot(centre)
      if (dot < farDot) {
        farDot = dot
        far = d
      }
    }
    centre.lerp(far, 1 / (k + 1)).normalize()
  }
  let half = 0
  for (const d of dirs) half = Math.max(half, Math.acos(Math.min(1, Math.max(-1, d.dot(centre)))))
  const fill = op.includeDeck ? 0.62 : op.fill
  // Vertical field that holds the cone in the narrower of the two frame directions.
  const needHalf = Math.min(1.45, half / fill)
  let followVfov = ctx.aspect >= 1 ? 2 * needHalf : 2 * Math.atan(Math.tan(needHalf) / ctx.aspect)
  // Tall frames need a taller field to hold the same cone across their narrow width.
  const maxVfov = (portrait ? Math.max(op.maxVfov, 84) : op.maxVfov) * DEG
  followVfov = Math.min(maxVfov, Math.max(op.minVfov * DEG, followVfov))
  // How far the stage pokes out of the rest frame (normalised device units, 0 = at the edge).
  const tanV = Math.tan(restVfov / 2)
  const tanH = tanV * ctx.aspect
  let overflow = 0
  for (let i = 0; i < stage.length; i++) {
    const d = dirs[i]
    const z = d.dot(restDir)
    if (z <= 0.05) {
      overflow = 10
      break
    }
    const x = Math.abs(d.dot(right) / z / tanH)
    const y = Math.abs(d.dot(restUp) / z / tanV)
    overflow = Math.max(overflow, Math.max(x, y) - 0.9)
  }
  const w = op.alwaysFollow ? 1 : Math.min(1, Math.max(0, overflow / 0.5)) ** 0.8
  const dir = s.d.copy(restDir).multiplyScalar(1 - w).addScaledVector(centre, w).normalize()
  let vfov = restVfov * (1 - w) + followVfov * w
  if (op.restIsWidest) vfov = Math.min(vfov, restVfov)
  out.position.copy(camera)
  out.target.copy(camera).addScaledVector(dir, 100)
  // Looking steeply up, the world up is nearly along the view: lean the frame's up back toward
  // the camera so the roll stays steady.
  const pitch = Math.asin(Math.min(1, Math.max(-1, dir.dot(up))))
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

/**
 * A development override for close-ups: `?rlcam=x,y,z,tx,ty,tz,vfov` places the camera in the
 * rocket frame (nozzle exit at the origin, +Y up the body) in place of the onboard shot.
 */
const RLCAM = (() => {
  if (typeof window === 'undefined') return null
  const raw = new URLSearchParams(window.location.search).get('rlcam')
  const v = raw?.split(',').map(Number) ?? []
  return v.length === 7 && v.every(Number.isFinite) ? v : null
})()

export function shotFrame(mode: ShotId, ctx: FrameContext, out: CameraFrame): CameraFrame {
  if (mode === 'top' && RLCAM) {
    out.position.set(RLCAM[0], RLCAM[1], RLCAM[2]).applyMatrix4(ctx.rocket)
    out.target.set(RLCAM[3], RLCAM[4], RLCAM[5]).applyMatrix4(ctx.rocket)
    out.up.set(0, 0, 1).transformDirection(ctx.rocket)
    out.vfov = RLCAM[6]
    out.near = 0.05
    out.lens = 0
    out.shake = 0
    out.exposure = 1
    out.haze = 1
    return out
  }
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
