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
 * - "legs": a remote camera on the bow-port corner mast, 1.6 m above the deck and about 48 m
 *   from the target, on the side away from the sun: the low sun stands just left of the stage
 *   (about 5° off its axis), so the stage, its legs and the steam are lit from behind and the wet
 *   deck between carries the glare and the fire. It follows the stage down from a long lens and
 *   settles, level, on a 100° view (about 15 mm) that holds the whole stage at touchdown with the
 *   deck line about a third of the way up the frame.
 * - "deck": a pan-tilt camera on a mast behind the stern blast wall, 44 m from the target, the
 *   sun behind it: the front-lit view of the soot and the leg shadows. It follows the stage down
 *   and settles, level, on a wide view; the move from following to resting takes about 1.5 s.
 * - "phone" (far): a support boat 2.6 km away on the side away from the sun, the sun about 3°
 *   beside the droneship over its glitter path. It holds the stage on a long lens while it is
 *   high and widens as it comes down, ending on the stage, the droneship and the sun together.
 * Film-only shots (the opening loop uses them; the controls show the nearest public camera):
 * - "chase": a camera drone flying down beside the stage on the side away from the sun, level
 *   with its lower half, the sun beside the stage over the sea (示意: no drone flies at a
 *   landing). It sinks a little slower than the stage and swings toward the sun, so the stage
 *   drops through the frame. The opening frame and the posters are this shot.
 * - "hero": a remote camera low on the deck, 30 m from the target on the same bearing as the
 *   "legs" mast, held still: the burning stage comes down into the frame over the sheet of fire,
 *   the sun just left of it, the lit steam rising round it.
 * - "foot": right after touchdown, low beside one foot pad, looking up the leg to the stage with
 *   the steam rolling past.
 * - "wide": a high aerial view from the side of the sun: the stage standing on the droneship, the
 *   smoke drifting off downwind, the sun's glitter on the sea; it pulls back slowly to the end of
 *   the loop, where the film fades out and starts again.
 */

import * as T from 'three'

import { BODY_RADIUS, BOOSTER_LENGTH, legFoot, STATIONS } from './rocket-geometry'

export type ShotId = 'top' | 'legs' | 'deck' | 'phone'
export type CameraMode = ShotId | 'orbit'
/** Shots of the opening film: the public cameras and two the film alone uses. */
export type FilmShot = ShotId | 'chase' | 'hero' | 'foot' | 'wide'

export const SHOT_IDS: ReadonlyArray<ShotId> = ['top', 'legs', 'deck', 'phone']

/** The public camera the controls show while a film shot plays. */
export function publicShot(shot: FilmShot): ShotId {
  if (shot === 'chase' || shot === 'wide') return 'phone'
  if (shot === 'hero' || shot === 'foot') return 'legs'
  return shot
}

const DEG = Math.PI / 180

/** Share of the frame height, at the bottom, kept free for the timeline and readouts. */
export const UI_BAND = 0.3

/**
 * The opening frame and the start of the opening film: seconds before touchdown (the stage about
 * 700 m up, 125 m/s, one engine burning) and its shot. The posters are this frame. In the landing
 * loop with the automatic cuts, playback wraps from the end of the loop back to here, so the film
 * is 15 s long and never returns to the empty sky of the first seconds of the burn.
 */
export const OPENING = { beforeTouchdown: -11, shot: 'chase' as FilmShot }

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
  /** Descent speed, m/s (0 when standing). */
  descent: number
  /** Ship frame (deck centre, +Y up, +Z bow) to world. */
  ship: T.Matrix4
  /** Rocket frame (nozzle exit, +Y along the body, turned by the stage yaw) to world. */
  rocket: T.Matrix4
  /** Unit vector toward the sun, world. */
  sun: T.Vector3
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
  /**
   * Colour grade of this shot: warmth (+ toward amber, - toward blue), so the cuts of the film
   * share one palette (the deck cameras' blue sky and warm light).
   */
  warm: number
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
    warm: 0,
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

/** Placement of the onboard camera beside a fin, in the rocket frame. Tunable with ?rltop=deg,standoff,tilt,mm,roll. */
function topParameters() {
  // Between two fins, rolled so the body runs along the bottom of a wide frame and the two
  // nearest grid fins stand at its left and right edges (the way the real interstage cameras
  // show them), clear of the page's buttons in the top corners.
  const defaults = { fromFin: 45, standoff: 1.1, tilt: 6, mm: 17, roll: 90 }
  if (typeof window === 'undefined') return defaults
  const raw = new URLSearchParams(window.location.search).get('rltop')
  if (!raw) return defaults
  const [fromFin, standoff, tilt, mm, roll] = raw.split(',').map(Number)
  return {
    fromFin: Number.isFinite(fromFin) ? fromFin : defaults.fromFin,
    standoff: Number.isFinite(standoff) ? standoff : defaults.standoff,
    tilt: Number.isFinite(tilt) ? tilt : defaults.tilt,
    mm: Number.isFinite(mm) ? mm : defaults.mm,
    roll: Number.isFinite(roll) ? roll : defaults.roll,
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
  // Roll about the view: 0 keeps the circumference up the frame (the body down one side), 90
  // puts the outboard direction up (the body along the bottom, the fins left and right).
  const up = tangent.clone().applyAxisAngle(forward, -p.roll * DEG)
  return {
    position,
    target: position.clone().addScaledVector(forward, 40),
    up,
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
  // Stopped down a little: the sunlit paint beside the lens filled the frame's highlights and the
  // black interstage in the low sun read as a tan tube.
  out.exposure = 0.78
  out.haze = 1
  out.shift = 0
  out.warm = 0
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
  /** Colour grade: warmth (see CameraFrame.warm). */
  warm?: number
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
  /** Longest the move from following to resting may take, s (a slower move, no whip pan). */
  settle?: number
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
/** `?rlfar=bearing,distance,haze,exposure,hfov,horizonAt` overrides the far camera (development). */
const FAR = (() => {
  if (typeof window === 'undefined') return null
  const v = new URLSearchParams(window.location.search).get('rlfar')?.split(',').map(Number) ?? []
  return v.length === 6 && v.every(Number.isFinite) ? v : null
})()

/**
 * The film's touchdown camera: low on the deck (1.6 m), 30 m from the target on the bearing of
 * the "legs" mast, so the low sun stands just left of the stage. A wide lens tipped up: the
 * sheet of fire spreads across the lower third, the stage rises out of the top of the frame at
 * touchdown (the photographs from the deck crop it the same way). Held still.
 */
export const HERO_OPERATOR: Operator = {
  position: HERO ? new T.Vector3(HERO[0], HERO[1], HERO[2]) : new T.Vector3(9.8, 1.6, 28.4),
  restToward: new T.Vector3(-1.2, 0, -2.6),
  horizonAt: HERO ? HERO[4] : 0.1,
  horizonAtPortrait: 0.08,
  restPitch: HERO ? HERO[5] : 15,
  restPitchPortrait: 14,
  restHfov: HERO ? HERO[3] : 98,
  restVfovPortrait: 92,
  exposure: 0.92,
  haze: 1,
  minVfov: 1.2,
  maxVfov: 60,
  fill: 0.6,
  includeDeck: false,
  alwaysFollow: false,
  restIsWidest: true,
  anchor: 'base',
  flameInFrame: 8,
  near: 0.2,
  shake: 0.0004,
}

export const OPERATORS: Record<Exclude<ShotId, 'top'>, Operator> = {
  legs: {
    // On the bow-port corner mast, 4 m up, on the side away from the sun: high enough that the
    // target ring and the wet plates between read, low enough to look up at the stage.
    position: new T.Vector3(15.6, 4, 45),
    // Aimed a little left of the target: the stage sits just right of centre, the sun left of it.
    restToward: new T.Vector3(-2, 0, -4),
    horizonAt: 0.12,
    horizonAtPortrait: 0.07,
    restPitch: 12,
    restPitchPortrait: 9,
    restHfov: 108,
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
    settle: 1.5,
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
    flameInFrame: 14,
    near: 0.3,
    shake: 0,
    settle: 1.5,
  },
  phone: {
    // A support boat 2.6 km away on the bearing 66°, the eye about 8 m above the sea: the sun
    // (bearing 242°) stands about 4° left of the droneship, at the edge of the long lens, its
    // glitter path on the water beside the ship. Stopped down for the glare; little haze (the
    // long lens into a low sun otherwise turned the frame into a flat peach mist).
    // Bearing 100°: the sun (bearing 242°) stands about 38° left of the droneship, outside the long
    // lens (at 4°, beside the ship, it washed the frame into a flat peach sky with a white blob
    // of glare); the stage and the ship are lit from the side.
    position: FAR ? new T.Vector3(FAR[1] * Math.cos(FAR[0] * DEG), 4.8, FAR[1] * Math.sin(FAR[0] * DEG)) : new T.Vector3(2600 * Math.cos(100 * DEG), 4.8, 2600 * Math.sin(100 * DEG)),
    restToward: new T.Vector3(0, 0, 0),
    horizonAt: FAR ? FAR[5] : 0.14,
    restPitch: 0,
    restHfov: FAR ? FAR[4] : 9,
    restVfovPortrait: 12,
    exposure: FAR ? FAR[3] : 0.72,
    haze: FAR ? FAR[2] : 0.18,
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
function operatorFrame(op: Operator, ctx: FrameContext, out: CameraFrame, lockRest = false) {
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
  // Settling: the overflow measure falls off over `settle` seconds of descent at the current
  // speed, so the tilt from following to resting is a slow ease, not a whip.
  const soften = op.settle ? Math.min(1.3, Math.max(0.5, op.settle * ctx.descent * 0.03)) : 0.5
  const eased = Math.min(1, Math.max(0, overflow / soften))
  const w = lockRest ? 0 : op.alwaysFollow ? 1 : (eased * eased * (3 - 2 * eased)) ** 0.8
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
  // Looking up into the deep blue above the low sun, the legs camera warms toward the deck
  // cameras' palette as it tilts up.
  out.warm = (op.warm ?? 0) + 0.07 * Math.max(0, Math.min(1, (pitch - 20 * DEG) / (40 * DEG)))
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

// --- The chase drone (film only) ------------------------------------------------------------

/** `?rlchase=distance,eye,aim,sunOffset,vfov,sink,swing` tunes the chase drone (development). */
const CHASE = (() => {
  const base = { distance: 150, eye: 6, aim: 17, sunOffset: 13, vfov: 36, sink: 0.07, swing: 7 }
  if (typeof window === 'undefined') return base
  const v = (new URLSearchParams(window.location.search).get('rlchase') ?? '').split(',').map(Number)
  ;(Object.keys(base) as Array<keyof typeof base>).forEach((key, i) => {
    if (Number.isFinite(v[i]) && v[i] !== 0) base[key] = v[i]
  })
  return base
})()

/**
 * The posters are the opening frame at 16:10 (and 1170 x 2532 on phones), shown with `object-fit:
 * cover` until the live picture replaces them. So that the hand-off does not zoom, the opening lens
 * holds the poster's horizontal field on screens wider than the poster (cover crops its top and
 * bottom there) and its vertical field on narrower ones, up to 16:9 (and 0.62 on a phone); wider
 * still, it keeps the 16:9 field.
 */
export const POSTER_ASPECT = { landscape: 1.6, portrait: 1170 / 2532 }

export function coverVfov(vfov: number, posterAspect: number, aspect: number, widest: number) {
  if (aspect <= posterAspect) return vfov
  const hfov = (2 * Math.atan(Math.tan((vfov * DEG) / 2) * posterAspect)) / DEG
  return hfovToVfov(hfov, Math.min(aspect, widest))
}

/**
 * The chase drone: level with the lower half of the stage, on the side away from the sun, so the
 * low sun stands beside the stage over its glitter path and the stage and its flame are seen
 * against them. It drifts a few degrees round and closes in as the stage comes down, the way a
 * flown shot does. A tall screen comes closer, with the sun nearer the stage.
 */
function chaseFrame(ctx: FrameContext, out: CameraFrame) {
  const s = scratch
  const portrait = ctx.aspect < 1
  const up = s.u.set(0, 1, 0).transformDirection(ctx.ship)
  const low = Math.min(1, Math.max(0, (1500 - ctx.height) / 1200))
  // How far the stage has come down since the opening frame (about 690 m up): the drone sinks
  // more slowly, so the stage drops through the frame, and swings round toward the sun.
  const fallen = Math.max(0, 690 - ctx.height)
  const away = s.f.copy(ctx.sun).addScaledVector(up, -ctx.sun.dot(up))
  if (away.lengthSq() < 1e-8) away.set(1, 0, 0)
  away.normalize().negate()
  const offset = (portrait ? CHASE.sunOffset * 0.55 : CHASE.sunOffset) + 4 * low - CHASE.swing * Math.min(1, fallen / 420)
  away.applyAxisAngle(up, -offset * DEG)
  const distance = CHASE.distance * (1 - 0.16 * low) * (portrait ? 0.82 : 1) * (1 - 0.12 * Math.min(1, fallen / 420))
  out.position.copy(ctx.nozzle).addScaledVector(away, distance).addScaledVector(up, CHASE.eye + CHASE.sink * fallen)
  out.target.copy(ctx.nozzle).addScaledVector(up, (portrait ? CHASE.aim - 3 : CHASE.aim) + 0.02 * fallen)
  out.up.copy(up)
  out.vfov = portrait
    ? coverVfov(60, POSTER_ASPECT.portrait, ctx.aspect, 0.62)
    : coverVfov(CHASE.vfov, POSTER_ASPECT.landscape, ctx.aspect, 16 / 9)
  out.near = 1
  out.lens = 0
  out.shake = 0.00025
  out.exposure = 0.92
  out.haze = 1
  out.shift = 0
  // A touch cooler than the warm pink of the open sky toward the sun.
  out.warm = -0.03
  return out
}

// --- Touchdown aftermath (film only) --------------------------------------------------------

/** `?rlfoot=out,side,eye,aimUp,hfov` tunes the foot close-up (development). */
const FOOT = (() => {
  const base = { out: 4.2, side: -2.6, eye: 0.7, aimUp: 3.5, hfov: 96 }
  if (typeof window === 'undefined') return base
  const v = (new URLSearchParams(window.location.search).get('rlfoot') ?? '').split(',').map(Number)
  ;(Object.keys(base) as Array<keyof typeof base>).forEach((key, i) => {
    if (Number.isFinite(v[i]) && v[i] !== 0) base[key] = v[i]
  })
  return base
})()

/**
 * Low beside the foot pad on the side away from the sun, looking up the leg at the stage: the pad
 * pressed on the deck in the foreground, the engines and the soot behind, the steam rolling by.
 */
function footFrame(ctx: FrameContext, out: CameraFrame) {
  const s = scratch
  const portrait = ctx.aspect < 1
  const up = s.u.set(0, 1, 0).transformDirection(ctx.ship)
  const awaySun = s.f.copy(ctx.sun).addScaledVector(up, -ctx.sun.dot(up)).normalize().negate()
  const foot = legFoot(1)
  let best = -2
  const pick = s.p
  const outward = s.q
  for (const angle of STATIONS) {
    const p = s.d.set(Math.cos(angle) * foot.radial, foot.axial, Math.sin(angle) * foot.radial).applyMatrix4(ctx.rocket)
    const dir = s.r.copy(p).sub(ctx.nozzle)
    dir.addScaledVector(up, -dir.dot(up)).normalize()
    // The foot most nearly on the camera's side, turned 35° from straight away from the sun.
    const score = dir.dot(s.c.copy(awaySun).applyAxisAngle(up, 35 * DEG))
    if (score > best) {
      best = score
      pick.copy(p)
      outward.copy(dir)
    }
  }
  const side = s.r.crossVectors(outward, up).normalize()
  out.position.copy(pick).addScaledVector(outward, FOOT.out).addScaledVector(side, FOOT.side).addScaledVector(up, FOOT.eye)
  out.target.copy(ctx.nozzle).addScaledVector(up, portrait ? FOOT.aimUp + 3 : FOOT.aimUp)
  out.up.copy(up)
  out.vfov = portrait ? 96 : hfovToVfov(FOOT.hfov, ctx.aspect)
  out.near = 0.15
  out.lens = 0
  out.shake = 0
  out.exposure = 0.95
  out.haze = 1
  out.shift = 0
  out.warm = 0
  return out
}

/** `?rlwide=bearing,distance,height,hfov,pull` tunes the closing aerial (development). */
const WIDE = (() => {
  const base = { bearing: 20, distance: 190, height: 48, hfov: 50, pull: 0.06 }
  if (typeof window === 'undefined') return base
  const v = (new URLSearchParams(window.location.search).get('rlwide') ?? '').split(',').map(Number)
  ;(Object.keys(base) as Array<keyof typeof base>).forEach((key, i) => {
    if (Number.isFinite(v[i]) && v[i] !== 0) base[key] = v[i]
  })
  return base
})()

/**
 * The closing aerial: high on the side of the sun (bearing measured from straight away from the
 * sun), looking down at the droneship with the stage standing on it, the smoke drifting off, the
 * low sun's glitter on the sea. It pulls back and rises slowly over the last seconds.
 */
function wideFrame(ctx: FrameContext, sinceTouchdown: number, out: CameraFrame) {
  const s = scratch
  const portrait = ctx.aspect < 1
  const up = s.u.set(0, 1, 0).transformDirection(ctx.ship)
  const deck = s.d.set(0, 0, 0).applyMatrix4(ctx.ship)
  const awaySun = s.f.copy(ctx.sun).addScaledVector(up, -ctx.sun.dot(up)).normalize().negate()
  awaySun.applyAxisAngle(up, WIDE.bearing * DEG)
  const pull = 1 + WIDE.pull * Math.max(0, sinceTouchdown - 2)
  out.position.copy(deck).addScaledVector(awaySun, WIDE.distance * pull).addScaledVector(up, WIDE.height * pull)
  out.target.copy(deck).addScaledVector(up, portrait ? 22 : 14)
  out.up.copy(up)
  out.vfov = portrait ? 62 : hfovToVfov(WIDE.hfov, ctx.aspect)
  out.near = 1
  out.lens = 0
  out.shake = 0
  out.exposure = 0.95
  out.haze = 1
  out.shift = 0
  out.warm = 0
  return out
}

export function shotFrame(mode: FilmShot, ctx: FrameContext, out: CameraFrame, sinceTouchdown = 0): CameraFrame {
  if (mode === 'top' && RLCAM) {
    out.position.set(RLCAM[0], RLCAM[1], RLCAM[2]).applyMatrix4(ctx.rocket)
    out.target.set(RLCAM[3], RLCAM[4], RLCAM[5]).applyMatrix4(ctx.rocket)
    // Looking down the body: +Z of the rocket frame up the picture; from the side, the body axis.
    const steepDown = Math.abs(RLCAM[4] - RLCAM[1]) > 1.5 * Math.hypot(RLCAM[3] - RLCAM[0], RLCAM[5] - RLCAM[2])
    out.up.set(0, steepDown ? 0 : 1, steepDown ? 1 : 0).transformDirection(ctx.rocket)
    out.vfov = RLCAM[6]
    out.near = 0.05
    out.lens = 0
    out.shake = 0
    out.exposure = 1
    out.haze = 1
    out.shift = 0
    out.warm = 0
    return out
  }
  if (mode === 'top') return topFrame(ctx, out)
  if (mode === 'chase') return chaseFrame(ctx, out)
  if (mode === 'hero') return operatorFrame(HERO_OPERATOR, ctx, out, true)
  if (mode === 'foot') return footFrame(ctx, out)
  if (mode === 'wide') return wideFrame(ctx, sinceTouchdown, out)
  return operatorFrame(OPERATORS[mode], ctx, out)
}

// --- The cut list ---------------------------------------------------------------------------

/** One cut of the opening loop, from `from` seconds relative to touchdown. */
export type Cut = { from: number; shot: FilmShot }

/**
 * The opening loop as a 15 s film that builds to the touchdown and ends on the stage standing:
 * - from the opening (11 s out, 700 m up) the chase drone beside the stage, the sun and its
 *   glitter path behind it, the stage dropping through the frame;
 * - 0.6 s before the legs start to open, the deck-edge camera looking up as they swing out;
 * - with the legs locked (3.4 s out) the stern camera, front-lit: the jet coming down onto the
 *   target ring and spreading into fire;
 * - from 1.4 s out the low deck camera, backlit and held still: the stage coming down into the
 *   frame over the sheet of fire and the lit steam, the sun beside it, the touchdown;
 * - 0.7 s after touchdown, low beside a foot pad, the steam rolling past;
 * - from 2.3 s the high aerial: the stage standing on the droneship, the smoke drifting off; the
 *   film fades out at the end of the loop and fades in again on the opening frame.
 * Before the opening (only when the viewer scrubs back there) the chase drone holds the stage.
 */
export function cutList(legsLead: number): ReadonlyArray<Cut> {
  return [
    { from: -Infinity, shot: 'chase' },
    { from: -legsLead - 0.6, shot: 'legs' },
    { from: -3.4, shot: 'deck' },
    { from: -1.4, shot: 'hero' },
    { from: 0.7, shot: 'foot' },
    { from: 2.3, shot: 'wide' },
  ]
}

export function shotAt(cuts: ReadonlyArray<Cut>, sinceTouchdown: number): FilmShot {
  let shot: FilmShot = cuts[0].shot
  for (const cut of cuts) if (sinceTouchdown >= cut.from) shot = cut.shot
  return shot
}
