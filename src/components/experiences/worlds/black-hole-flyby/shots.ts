/** Whole camera set-ups: the eye near the hole, the ship near the eye. Any two can be joined by a flight. */
import { clamp, ease, mix, viewFrom, type Pose } from './camera'
import type { Inside } from './cabin'
import type { GasView } from './engine'
import type { Framing } from './journey'
import type { Stand } from './ship'
import { after, apply, axes, back, between, cross, dot, flip, spin, sum, unit, type Turn, type V3 } from './turns'

/** `room`: set while the eye is on board, looking out of the window. */
export type Shot = { view: GasView; craft: Stand | null; room: Inside | null }

const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
/** The camera is told how wide the picture has to be, so a phone held upright sees the same thing. */
export const across = (degrees: number, aspect: number, tallest = 88) => Math.min(tallest, 2 * Math.atan(Math.tan(degrees * Math.PI / 360) / aspect) * 180 / Math.PI)

/** Blur of the 2019 picture: a beam of 20 millionths of an arc second against a black hole 7.6 wide. */
const SMEAR = 1.117
export function photoPose(at: number, aspect: number): Pose {
  const swing = ease(.36, 1, at), upright = aspect < .9
  const wide = upright ? across(44, aspect) : 40, close = upright ? across(49, aspect, 113) : 47
  return { R: 34, el: mix(73, 7.2, swing), az: mix(-22, 20, swing), yaw: 0, pitch: 0, roll: mix(80, upright ? -14 : -3.5, swing), fov: mix(close, wide, swing), exposure: 1 }
}
export const photoLook = (at: number): Partial<GasView> => { const blur = 1 - smooth(.02, .4, at); return { smear: SMEAR * blur, photo: smooth(0, .75, blur), photoExposure: 1.7, stars: 1 - smooth(.1, .8, blur) } }

export function ringPose(spot: 'near' | 'far', aspect: number): Pose {
  if (spot === 'far') return photoPose(1, aspect)
  // Turning a phone should change the framing, not the observer's position
  // or the angle between the two images of the selected disc location.
  const eye = { R: 11.81, el: 7.88, az: 11 }
  return aspect < .9
    ? { ...eye, yaw: -3, pitch: 5, roll: -3, fov: across(38, aspect, 70), exposure: .66 }
    : { ...eye, yaw: -9.5, pitch: 5.7, roll: -3.2, fov: 37.5, exposure: .62 }
}

export function frameRing(spot: 'near' | 'far', width: number, height: number) {
  const aspect = width / height, pose = ringPose(spot, aspect)
  const shift: [number, number] = aspect < .9 ? [0, spot === 'far' ? -.1 : -.02] : [0, .04]
  if (height <= 510 && width > height) {
    if (spot === 'near') {
      // The old close-up put the tip of the arc under the sharing tools.
      pose.fov = 45
      shift[0] = .1
      shift[1] = -.03
    } else {
      pose.fov *= 1.3
      shift[0] = .37
      shift[1] = .18
    }
  } else if (spot === 'near' && aspect < .9) {
    // Allow for the card above the arc on short phones. The default ray
    // appears about 12° above the optical axis before applying this shift.
    pose.fov = Math.max(pose.fov, clamp(79 - (height - 560) / 11, 42, 80))
    const tip = Math.tan(12 * Math.PI / 180) / Math.tan(pose.fov * Math.PI / 360)
    shift[1] = Math.min(shift[1], 1 - 2 * Math.min(.5, 308 / height) - tip)
  }
  return { pose, shift }
}

/** How far the camera is stopped down, by distance: close in, the gas is thousands of times brighter. */
const STOPS = [[1.1, .008], [1.3, .016], [1.6, .028], [3, .03], [5, .07], [8, .19], [13, .56], [20, .85], [30, 1]]
export function exposureAt(r: number) {
  const i = STOPS.findIndex(([at]) => at >= r)
  if (i <= 0) return STOPS[i ? STOPS.length - 1 : 0][1]
  const [a, low] = STOPS[i - 1], [b, high] = STOPS[i]
  return Math.exp(mix(Math.log(low), Math.log(high), Math.log(r / a) / Math.log(b / a)))
}

/** The first picture: the ship on its way, the hole beyond it. */
export function firstShot(aspect: number, time: number, room: number, off?: Framing, low = false): Shot {
  // On a 360 by 640 phone the words end halfway down, so the hole sits lower and a little farther off.
  const upright = aspect < .9, short = aspect > .52 && aspect < .64, sway = Math.sin(time * .21), bob = Math.sin(time * .29 + 1)
  // On a 16:10 screen the disc should taper into the sky before reaching
  // the right edge. Keep the ship large enough to read on squarer screens.
  const wide = low ? 52 : clamp(across(84, aspect), 52, 64)
  const pose: Pose = upright
    ? { R: 31, el: 5, az: 20, yaw: 0, pitch: 1.5, roll: -10, fov: across(short ? 37 : 33, aspect), exposure: 1.3 }
    : { R: 31, el: 5 + bob * .12, az: 20 + sway * .5, yaw: -12, pitch: -3.5, roll: -3.5, fov: wide, exposure: 1.3 }
  if (off) {
    pose.az += off.az
    pose.el = clamp(pose.el + off.el, -76, 77)
    pose.fov = clamp(pose.fov / off.zoom, upright ? 45 : 30, upright ? 108 : 84)
  }
  const view = viewFrom(pose, { shift: [room, short ? -.06 : upright ? .07 : .02], ship: 1 }), ahead = unit([view.f[0], view.f[1], 0]), right = cross(ahead, [0, 0, 1])
  const nose = unit(sum([-.8, right], [.05, [0, 0, 1]], [.6, ahead])), up = unit(sum([-.12, right], [1, [0, 0, 1]], [-.33 + .03 * sway, ahead]))
  // Leave the title and the rail clear even when the visitor pinches in.
  const away = (upright ? 183 : low ? 146 : 129 * Math.sqrt(52 / wide)) * Math.sqrt(off?.zoom ?? 1)
  const x = upright ? .035 : (low ? .16 : aspect < 1.35 ? .05 : -.065) + .008 * sway
  const y = upright ? -.405 : (low ? -.325 : -.385) + .01 * bob
  return { view, craft: stand(view, aspect, { nose, up, engine: 1 }, x, y, away), room: null }
}

/**
 * The porthole panorama ends at 92° either side and 52° above and below.
 * Turn in its local frame, even when the ship faces the pole of the sky.
 * Keep the entire frustum (including the two far corners) inside the bake.
 */
export function throughWindow(view: GasView, aspect: number, off: Pick<Framing, 'pitch' | 'yaw'>) {
  const deg = Math.PI / 180
  const tanY = view.tanY * (1 + Math.abs(view.shift[1]))
  const halfY = Math.atan(tanY) / deg
  const vertical = Math.max(0, Math.min(26, 48 - halfY))
  off.pitch = clamp(off.pitch, -vertical, vertical)
  const pitch = off.pitch * deg
  const depth = Math.cos(pitch) - Math.sin(Math.abs(pitch)) * tanY
  const halfX = Math.atan2(view.tanY * aspect * (1 + Math.abs(view.shift[0])), depth) / deg
  const horizontal = Math.max(0, Math.min(44, 85 - halfX))
  off.yaw = clamp(off.yaw, -horizontal, horizontal)
  const yaw = off.yaw * deg
  const forward = sum([Math.cos(yaw), view.f], [Math.sin(yaw), view.r])
  return {
    ...view,
    r: sum([Math.cos(yaw), view.r], [-Math.sin(yaw), view.f]),
    u: sum([Math.cos(pitch), view.u], [-Math.sin(pitch), forward]),
    f: sum([Math.sin(pitch), view.u], [Math.cos(pitch), forward]),
  }
}

type Lie = { nose: V3; up: V3; engine: number }
const frame = ({ nose, up }: { nose: V3; up: V3 }) => { const y = unit(sum([1, up], [-dot(up, nose), nose])); return { x: cross(y, nose), y, z: nose } }
/** Puts the ship at a spot on the screen (-1..1), so many metres away. */
export function stand(view: GasView, aspect: number, lie: Lie, x: number, y: number, away: number): Stand {
  const px = (x - view.shift[0]) * view.tanY * aspect, py = (y - view.shift[1]) * view.tanY, l = away / Math.hypot(px, py, 1)
  const at = sum([l, view.f], [l * px, view.r], [l * py, view.u]), own = frame(lie)
  return { ...lie, eye: [-dot(at, own.x), -dot(at, own.y), -dot(at, own.z)] }
}

/** How the gaze is turned against looking straight at the hole. */
const facing = (p: V3) => { const f = unit(flip(p)), r = unit(cross(f, [0, 0, 1])); return axes(r, cross(r, f), flip(f)) }
const gazeOf = ({ r, u, f }: GasView) => axes(r, u, flip(f)), paneOf = ({ window: { x, y, z } }: Inside) => axes(x, y, flip(z))

function route(a: V3, b: V3, t: number): V3 {
  const la = Math.hypot(...a), lb = Math.hypot(...b), da = unit(a), db = unit(b), angle = Math.acos(clamp(dot(da, db), -1, 1)), l = Math.exp(mix(Math.log(la), Math.log(lb), t))
  let axis = cross(da, db)
  if (Math.hypot(...axis) < 1e-6) axis = cross(da, Math.abs(da[2]) < .9 ? [0, 0, 1] : [1, 0, 0])
  const d = spin(da, unit(axis), angle * t)
  return [d[0] * l, d[1] * l, d[2] * l]
}
const between3 = (a: V3, b: V3, t: number): V3 => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]
/** The middle of the ship as the camera has it: right, up and ahead. */
const seenFrom = (view: GasView, craft: Stand): V3 => { const { x, y, z } = frame(craft), way = sum([-craft.eye[0], x], [-craft.eye[1], y], [-craft.eye[2], z]); return [dot(way, view.r), dot(way, view.u), dot(way, view.f)] }
/** Horizontal position of the engines in this frame, in stereo pan units. */
export function enginePan({ view, craft, room }: Shot, aspect: number) {
  if (!craft || room) return 0
  const [x, , z] = seenFrom(view, craft)
  const across = x - 33 * dot(craft.nose, view.r), ahead = z - 33 * dot(craft.nose, view.f)
  return clamp(across / (Math.max(1, ahead) * view.tanY * aspect) + view.shift[0], -1, 1)
}
const turnOf = (lie: Lie): Turn => { const { x, y, z } = frame(lie); return axes(x, y, z) }

/** A point on the flight from one set-up to another; t runs from 0 to 1. */
export function fly(from: Shot, to: Shot, t: number): Shot {
  // Discard the old room and hull at the endpoints. Otherwise a new move
  // started on the very last frame could see a cabin where there is none.
  if (t <= 0) return from
  if (t >= 1) return to
  if (!from.room !== !to.room) return board(from, to, t)
  const a = from.view, b = to.view, e = ease(0, 1, t), p = route(a.p, b.p, e)
  const swing = (one: Turn, two: Turn) => after(facing(p), between(after(back(facing(a.p)), one), after(back(facing(b.p)), two), e)), q = swing(gazeOf(a), gazeOf(b))
  const number = (key: 'smear' | 'photo' | 'photoExposure' | 'tint' | 'colourShift' | 'stars' | 'fade' | 'gas') => mix(a[key], b[key], e)
  const view: GasView = {
    p, r: apply(q, [1, 0, 0]), u: apply(q, [0, 1, 0]), f: apply(q, [0, 0, -1]),
    tanY: Math.exp(mix(Math.log(a.tanY), Math.log(b.tanY), e)), exposure: Math.exp(mix(Math.log(a.exposure), Math.log(b.exposure), e)),
    shift: [mix(a.shift[0], b.shift[0], e), mix(a.shift[1], b.shift[1], e)], beta: between3(a.beta, b.beta, e), mass: mix(Math.sqrt(a.mass), Math.sqrt(b.mass), e) ** 2,
    smear: number('smear'), photo: number('photo'), photoExposure: number('photoExposure'), tint: number('tint'), colourShift: number('colourShift'), stars: number('stars'), fade: number('fade'), gas: number('gas'),
    cloud: 0, ship: from.craft && to.craft ? mix(a.ship, b.ship, e) : from.craft ? a.ship * (1 - smooth(.05, .5, t)) : b.ship * smooth(.45, .95, t),
  }
  let craft = to.craft ?? from.craft
  if (from.craft && to.craft) {
    const turn = between(turnOf(from.craft), turnOf(to.craft), e)
    // the ship crosses the picture evenly, so it is never lost on the way
    const at = route(seenFrom(a, from.craft), seenFrom(b, to.craft), e), way = sum([at[0], view.r], [at[1], view.u], [at[2], view.f]), nose = apply(turn, [0, 0, 1]), up = apply(turn, [0, 1, 0]), x = apply(turn, [1, 0, 0])
    craft = { nose, up, engine: mix(from.craft.engine, to.craft.engine, e), eye: [-dot(way, x), -dot(way, up), -dot(way, nose)] }
  }
  let room = to.room
  if (from.room && to.room) {
    const turn = swing(paneOf(from.room), paneOf(to.room))
    room = { sway: [mix(from.room.sway[0], to.room.sway[0], e), mix(from.room.sway[1], to.room.sway[1], e)], push: mix(from.room.push, to.room.push, e), window: { x: apply(turn, [1, 0, 0]), y: apply(turn, [0, 1, 0]), z: apply(turn, [0, 0, -1]) } }
  }
  return { view, craft, room }
}

/** On board or off again: up to the hull, a dark moment inside the wall, then forward through the room to the window. */
function board(from: Shot, to: Shot, t: number): Shot {
  const inner = to.room ? to : from, outer = to.room ? from : to, s = to.room ? t : 1 - t, room = inner.room!
  // A second camera press during a cut must not hold the dark frame until
  // the next crossing. Finish the short dip already in progress, then open.
  if (from.view.fade < .999) {
    const dip = .19 * from.view.fade
    if (t < dip) return { ...from, view: { ...from.view, fade: from.view.fade * (1 - smooth(0, dip, t)) } }
    return { ...to, view: { ...to.view, fade: to.view.fade * smooth(dip, dip + .54, t) } }
  }
  if (!outer.craft) {
    // The camera can cut from the window to a scientific view. Fade the
    // cabin over the same sky instead of summoning a ship in the foreground.
    const shot = fly(outer, { ...inner, room: null }, s)
    return { ...shot, room }
  }
  // A brief passage behind the hull hides the change of scale. Both halves
  // touch black at the very same instant, without a long black pause.
  if (s >= .46) return {
    ...inner,
    view: { ...inner.view, fade: inner.view.fade * smooth(.46, .63, s) },
    room: { ...room, push: mix(.68, room.push, ease(.46, 1, s)) },
  }
  const shot = fly(outer, { ...inner, room: null }, s * 1.65)
  return { ...shot, view: { ...shot.view, fade: outer.view.fade * (1 - smooth(.27, .46, s)) } }
}
