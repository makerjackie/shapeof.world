/**
 * Camera shots for the landing, and the cut list the opening loop plays.
 *
 * Every shot except "top" is a camera operator, not a locked-off frame: it has a rest framing
 * (the composition it settles into near touchdown) and, while the stage is still high, it tilts
 * and zooms so the stage stays in the picture. Framing is computed from the simulated positions
 * each frame, so it follows any flight, not a script.
 *
 * The bottom UI_BAND of the frame belongs to the timeline and the readouts: every shot composes
 * its subject in the band above it, using a vertical lens shift (the optical axis sits above the
 * frame centre, like a shift lens), so the touchdown never happens under the controls and the
 * verticals of a level camera stay vertical.
 *
 * Positions and lenses differ from the C0 storyboard (section 8.3) where the deck is too small
 * or the sun is in the wrong place:
 * - "top" (desktop 1): beside the interstage top, looking down the body. The fin it sits next to
 *   is kept to a corner; the sun glint cannot sit under the droneship from here (the sun is low,
 *   its mirror point lies near the horizon, far outside a view 50-100° below horizontal).
 * - "legs" (the opening frame): a remote camera at the deck edge by the bow, 1.6 m above the
 *   deck and about 49 m from the target, the sun about 58° to the left (just outside the frame,
 *   so the upper body takes a warm side light and the fire lights the base). It follows the
 *   stage down from a long lens and settles, level, on a 15-16 mm view with the deck line about a
 *   third of the way up the frame. On a wide screen the top of the stage is cut off near
 *   touchdown: nothing on the deck is far enough away to hold 47 m of stage above a deck line at
 *   a third of the frame height (that needs a 120° lens from 50 m).
 * - "deck": a pan-tilt camera on a mast behind the stern blast wall, 44 m from the target. It
 *   follows the stage down and settles, level, on a wide view with the deck in the upper part.
 * - "phone" (far): a support boat 2.6 km away, on the side away from the sun so the sun and its
 *   glitter sit behind the droneship. It holds the stage on a long lens while it is high and
 *   widens as it comes down, ending like a broadcast camera on the boat.
 */

import * as T from 'three'

import { BODY_RADIUS, BOOSTER_LENGTH, STATIONS } from './rocket-geometry'

export type ShotId = 'top' | 'legs' | 'deck' | 'phone'
export type CameraMode = ShotId | 'orbit'

export const SHOT_IDS: ReadonlyArray<ShotId> = ['top', 'legs', 'deck', 'phone']

const DEG = Math.PI / 180

/** Share of the frame height, at the bottom, kept free for the timeline and readouts. */
export const UI_BAND = 0.3

/**
 * The opening frame: seconds before touchdown (the nozzle about 10 m above the deck, the fire
 * already spreading over it) and its shot. The posters are this frame.
 */
export const OPENING = { beforeTouchdown: -1.1, shot: 'legs' as ShotId }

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
  /** Vertical field of view of the whole frame, degrees. */
  vfov: number
  near: number
  /** Onboard-camera lens character (barrel distortion, fringing), 0..1. */
  lens: number
  /** Vibration amplitude, radians. */
  shake: number
  exposure: number
  haze: number
  /** Vertical lens shift: where the optical axis (the look direction) sits, in NDC y (-1..1). */
  shift: number
}

export function newCameraFrame(): CameraFrame {
  return {
    position: new T.Vector3(),
    target: new T.Vector3(),
    up: new T.Vector3(0, 1, 0),
    vfov: 40,
    near: 0.5,
    lens: 0,
    shake: 0,
    exposure: 1,
    haze: 1,
    shift: 0,
  }
}

/** Apply a frame's lens shift to a camera after its projection was updated. */
export function applyLensShift(camera: T.PerspectiveCamera, shift: number) {
  const e = camera.projectionMatrix.elements
  if (Math.abs(e[9] + shift) < 1e-7) return
  e[9] = -shift
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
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
  const forwardPortrait = new T.Vector3(0, -1, 0).applyAxisAngle(tangent, p.tilt * 0.55 * DEG)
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
  out.shift = 0
  return out
}

// --- Operator shots -----------------------------------------------------------------------

type Operator = {
  /** Camera position in the ship frame. */
  position: T.Vector3
  /** Rest framing: look horizontally toward this ship-frame point. */
  restToward: T.Vector3
  /** Rest framing: where the horizon sits in the composition band (0 its bottom, 1 its top). */
  horizonAt: number
  horizonAtPortrait?: number
  /** Rest framing: the camera tips up this far (degrees); the lens shift does the rest. */
  restPitch: number
  restPitchPortrait?: number
  /** Rest lens: horizontal field (wide screens) and vertical field (tall screens), degrees. */
  restHfov: number
  restVfovPortrait: number
  /** Exposure trim for this camera (1 = scene exposure). */
  exposure: number
  /** Share of the aerial-perspective haze kept (a long lens into the sun reads hazier than the eye). */
  haze: number
  /** Narrowest and widest vertical field of the composition band while following, degrees. */
  minVfov: number
  maxVfov: number
  /** Share of the band height the stage should fill while it is being followed. */
  fill: number
  /** Keep the deck centre in the frame too while following. */
  includeDeck: boolean
  /** Always follow the stage, never settle. */
  alwaysFollow: boolean
  /** The rest lens is the widest this camera goes (close to the stage). */
  restIsWidest: boolean
  /** Settle once the stage below its middle is in the rest frame ('middle'), or just its base. */
  anchor: 'middle' | 'base'
  /** How much of the flame below the nozzle the follow framing keeps in the picture, m. */
  flameInFrame: number
  near: number
  shake: number
}

/** `?rlhero=x,y,z,hfov,horizonAt,pitch` overrides the low camera's rest framing (development). */
function heroOverride() {
  if (typeof window === 'undefined') return null
  const v = new URLSearchParams(window.location.search).get('rlhero')?.split(',').map(Number) ?? []
  return v.length === 6 && v.every(Number.isFinite) ? v : null
}
const HERO = heroOverride()

export const OPERATORS: Record<Exclude<ShotId, 'top'>, Operator> = {
  legs: {
    position: HERO ? new T.Vector3(HERO[0], HERO[1], HERO[2]) : new T.Vector3(-24.5, 1.6, 42.5),
    // Aimed a little left of the target: the stage sits right of centre, the low sun just off the
    // left edge, the thruster housing on the right out of the frame.
    restToward: new T.Vector3(-3.5, 0, -6),
    horizonAt: HERO ? HERO[4] : 0.08,
    horizonAtPortrait: 0.07,
    restPitch: HERO ? HERO[5] : 14,
    restPitchPortrait: 9,
    restHfov: HERO ? HERO[3] : 90,
    restVfovPortrait: 84,
    exposure: 1,
    haze: 1,
    minVfov: 1.2,
    maxVfov: 60,
    fill: 0.6,
    includeDeck: false,
    alwaysFollow: false,
    restIsWidest: true,
    anchor: 'middle',
    flameInFrame: 8,
    near: 0.3,
    shake: 0,
  },
  deck: {
    // On the blast wall's walkway (in front of its rail), 35 m from the target.
    position: new T.Vector3(6, 7.4, -34.3),
    restToward: new T.Vector3(0, 0, 0),
    horizonAt: 0.27,
    horizonAtPortrait: 0.3,
    restPitch: 0,
    restHfov: 100,
    restVfovPortrait: 96,
    exposure: 1,
    haze: 1,
    minVfov: 4,
    maxVfov: 64,
    fill: 0.42,
    includeDeck: false,
    alwaysFollow: false,
    restIsWidest: true,
    anchor: 'base',
    flameInFrame: 24,
    near: 0.3,
    shake: 0,
  },
  phone: {
    // 2.6 km from the deck centre on the bearing 105° (the sun is at about 242°, so it stands
    // about 40° left of the droneship and lights the stage from behind and the side), eye about
    // 8 m above the sea.
    position: new T.Vector3(2600 * Math.cos(105 * DEG), 4.8, 2600 * Math.sin(105 * DEG)),
    restToward: new T.Vector3(0, 0, 0),
    horizonAt: 0.14,
    restPitch: 0,
    restHfov: 6.2,
    restVfovPortrait: 9,
    exposure: 0.8,
    haze: 0.38,
    minVfov: 1.6,
    maxVfov: 30,
    fill: 0.42,
    includeDeck: false,
    alwaysFollow: false,
    restIsWidest: false,
    anchor: 'middle',
    flameInFrame: 24,
    near: 2,
    shake: 0.00012,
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
  camRight: new T.Vector3(),
  camUp: new T.Vector3(),
  dir: new T.Vector3(),
  points: Array.from({ length: 6 }, () => new T.Vector3()),
  dirs: Array.from({ length: 6 }, () => new T.Vector3()),
  centre: new T.Vector3(),
}

/**
 * Framing from directions, not pitch and yaw: near the zenith pitch differences collapse, which
 * once zoomed the low shot into a blurred close-up of the soot-black engine bay (a near-black
 * frame). The stage's angular size is the cone around its points; the camera blends from its rest
 * composition to that cone as the stage leaves the rest frame. Everything is composed in the band
 * above the UI and turned into the whole frame with a lens shift at the end.
 */
function operatorFrame(op: Operator, ctx: FrameContext, out: CameraFrame) {
  const s = scratch
  const portrait = ctx.aspect < 1
  const band = 1 - UI_BAND
  // The composition band is as wide as the frame and `band` as tall.
  const bandAspect = ctx.aspect / band
  const camera = s.c.copy(op.position).applyMatrix4(ctx.ship)
  const up = s.u.set(0, 1, 0).transformDirection(ctx.ship)
  // Rest framing: level, toward the rest point; the horizon placed by the lens shift.
  const forward = s.f.copy(op.restToward).applyMatrix4(ctx.ship).sub(camera)
  forward.addScaledVector(up, -forward.dot(up)).normalize()
  const right = s.r.crossVectors(forward, up).normalize()
  const restVfovFull = portrait ? op.restVfovPortrait * DEG : hfovToVfov(op.restHfov, ctx.aspect) * DEG
  const restTanBand = Math.tan(restVfovFull / 2) * band
  const horizon = portrait ? (op.horizonAtPortrait ?? op.horizonAt) : op.horizonAt
  // Tipped up by the rest pitch; the lens shift puts the horizon (pitch below the axis) in place.
  const pitchRest = (portrait ? (op.restPitchPortrait ?? op.restPitch) : op.restPitch) * DEG
  const restShift = UI_BAND + band * (2 * horizon - 1) + Math.tan(pitchRest) / Math.tan(restVfovFull / 2)
  const restDir = s.p.copy(forward).multiplyScalar(Math.cos(pitchRest)).addScaledVector(up, Math.sin(pitchRest))
  const restUp = s.q.copy(forward).multiplyScalar(-Math.sin(pitchRest)).addScaledVector(up, Math.cos(pitchRest))
  // The stage as seen from here: nose, middle, nozzle, feet and a stretch of the flame below.
  const flame = Math.max(0, Math.min(op.flameInFrame, ctx.height - 0.5))
  const [nose, middle, nozzle, feet, plume, deck] = s.points
  nose.copy(ctx.nozzle).addScaledVector(ctx.axis, BOOSTER_LENGTH)
  middle.copy(ctx.nozzle).addScaledVector(ctx.axis, BOOSTER_LENGTH / 2)
  nozzle.copy(ctx.nozzle)
  feet.copy(ctx.nozzle).addScaledVector(ctx.axis, -ctx.footDrop)
  plume.copy(ctx.nozzle).addScaledVector(ctx.axis, -Math.max(ctx.footDrop, flame))
  deck.set(0, 0, 0).applyMatrix4(ctx.ship)
  const stage = [nose, middle, nozzle, feet, plume]
  const framed = op.includeDeck ? [...stage, deck] : stage
  const dirs = framed.map((p, i) => s.dirs[i].copy(p).sub(camera).normalize())
  // Follow framing: the smallest cone round the points (Badoiu-Clarkson iterations: step toward
  // the farthest direction), so one far point is not outvoted by close ones.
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
  // Band field that holds the cone in the narrower of the band's two directions.
  const needHalf = Math.min(1.45, half / op.fill)
  let followVfovBand = bandAspect >= 1 ? 2 * needHalf : 2 * Math.atan(Math.tan(needHalf) / bandAspect)
  const maxVfov = (portrait ? Math.max(op.maxVfov, 84) : op.maxVfov) * DEG
  followVfovBand = Math.min(maxVfov, Math.max(op.minVfov * DEG, followVfovBand))
  // How far the stage below its middle (and the jet: what touches down) pokes out of the rest
  // band (normalised units, 0 = at its edge). The upper half may be cut off at rest: close to the
  // deck nothing holds 47 m of stage above a deck line a third of the way up a wide frame.
  const tanH = Math.tan(restVfovFull / 2) * ctx.aspect
  let overflow = 0
  for (let i = op.anchor === 'base' ? 2 : 1; i < stage.length; i++) {
    const d = dirs[i]
    const z = d.dot(restDir)
    if (z <= 0.05) {
      overflow = 10
      break
    }
    const x = Math.abs(d.dot(right) / z / tanH)
    // Height in the band: the band centre sits at (UI_BAND - restShift) above the axis in NDC.
    const yNdc = d.dot(restUp) / z / Math.tan(restVfovFull / 2) + restShift
    const yBand = Math.abs((yNdc - UI_BAND) / band)
    overflow = Math.max(overflow, Math.max(x, yBand) - 0.92)
  }
  const w = op.alwaysFollow ? 1 : Math.min(1, Math.max(0, overflow / 0.5)) ** 0.8
  // The rest look direction and the follow cone centre, as band-centre directions: the rest
  // optical axis is level and the band centre is above it by the shift difference.
  const restCentreTan = (UI_BAND - restShift) * Math.tan(restVfovFull / 2)
  const restCentre = s.d.copy(restDir).addScaledVector(restUp, restCentreTan).normalize()
  const lookCentre = restCentre.multiplyScalar(1 - w).addScaledVector(centre, w).normalize()
  const restVfovBand = 2 * Math.atan(restTanBand)
  let vfovBand = restVfovBand * (1 - w) + followVfovBand * w
  if (op.restIsWidest) vfovBand = Math.min(vfovBand, restVfovBand)
  const tanFull = Math.tan(vfovBand / 2) / band
  // Back from the band centre to the optical axis: at rest the axis is level (shift restShift),
  // following it points at the band centre (shift UI_BAND).
  const shift = restShift * (1 - w) + UI_BAND * w
  const axisDown = (UI_BAND - shift) * tanFull
  // Rotate the band-centre direction down by atan(axisDown) about the camera's right axis.
  const camRight = s.camRight.crossVectors(lookCentre, up)
  if (camRight.lengthSq() < 1e-8) camRight.copy(right)
  camRight.normalize()
  const camUp = s.camUp.crossVectors(camRight, lookCentre).normalize()
  const dir = s.dir.copy(lookCentre).addScaledVector(camUp, -axisDown).normalize()
  out.position.copy(camera)
  out.target.copy(camera).addScaledVector(dir, 100)
  // Looking steeply up, the world up is nearly along the view: lean the frame's up back toward
  // the camera so the roll stays steady.
  const pitch = Math.asin(Math.min(1, Math.max(-1, dir.dot(up))))
  const steep = Math.max(0, (pitch - 55 * DEG) / (35 * DEG))
  out.up.copy(up).addScaledVector(forward, -1.4 * steep).normalize()
  out.vfov = (2 * Math.atan(tanFull)) / DEG
  out.shift = shift
  out.near = op.near
  out.lens = 0
  out.shake = op.shake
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
    out.shift = 0
    return out
  }
  if (mode === 'top') return topFrame(ctx, out)
  return operatorFrame(OPERATORS[mode], ctx, out)
}

// --- The cut list ---------------------------------------------------------------------------

/** One cut of the opening loop, from `from` seconds relative to touchdown. */
export type Cut = { from: number; shot: ShotId }

/**
 * The opening loop as a short film, with the stage in the picture all the way down: the far
 * boat's long lens on the burning stage high above the sea, the onboard view as the deck grows,
 * then the deck-edge camera from the moment the legs open, following the stage down until it
 * settles on the fire spreading over the deck (the opening frame), and the stern camera as the
 * smoke rolls off.
 */
export function cutList(legsLead: number): ReadonlyArray<Cut> {
  return [
    { from: -Infinity, shot: 'phone' },
    { from: -12.5, shot: 'top' },
    { from: -legsLead, shot: 'legs' },
    { from: 1.6, shot: 'deck' },
  ]
}

export function shotAt(cuts: ReadonlyArray<Cut>, sinceTouchdown: number): ShotId {
  let shot: ShotId = cuts[0].shot
  for (const cut of cuts) if (sinceTouchdown >= cut.from) shot = cut.shot
  return shot
}
