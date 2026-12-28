/**
 * Where the desk, the paper and the camera are. Lengths are in decimetres. The paper runs along X: it leaves the
 * platen at x = 0 and lies on the desk towards -X; Y goes across it and Z up from the desk.
 *
 * `plate/desk.py` renders the two pictures of the desk with these same numbers, so ink drawn here lands on that paper.
 */
import { Matrix4, Quaternion, Vector3 } from 'three'

/** `wide` looks at the desk from the side, so time runs from left to right. `tall` is the typist's own view, for phones. */
export type Kind = 'wide' | 'tall'

const FAR = 20, TILT = 16 * Math.PI / 180
export const PLATES = {
  wide: { target: new Vector3(-4.7, .45, 0), away: new Vector3(0, -Math.sin(TILT), Math.cos(TILT)), up: new Vector3(0, 1, 0), across: 15.6, high: 8.4 },
  tall: { target: new Vector3(-2.6, 0, 0), away: new Vector3(Math.sin(TILT), 0, Math.cos(TILT)), up: new Vector3(-1, 0, 0), across: 6.6, high: 11.4 },
} as const

/** Half the width of the paper, where it begins to climb to the typewriter, and how high the platen stands. */
export const HALF = 1.45, RISE = 2.6, TOP = 1.17
/** On a phone the finished part winds itself up this far from the platen. */
export const ROLL = 3.55
/** The newest line shows just before the bail that holds the paper down. */
export const HEAD = -.27
/** Half the width of the ink: 20 units of x, the widest the weather swings. On a phone the days need room beside it. */
export const REACH = { wide: 1.08, tall: .92 } as const

export function lift(x: number) {
  const s = Math.min(1, Math.max(0, (x + RISE) / RISE))
  return .02 + (TOP - .02) * s * s * (3 - 2 * s)
}

/** A camera, said in screen terms: where the point it looks at appears, and how many pixels a slope of one covers. */
export type Pose = { target: Vector3; turn: Quaternion; far: number; focal: number; cx: number; cy: number }

const turnOf = (away: Vector3, up: Vector3) => {
  const back = away.clone().normalize(), right = up.clone().cross(back).normalize()
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(right, back.clone().cross(right), back))
}

/** The page the picture is drawn for, in CSS pixels. */
export type Page = { width: number; height: number }

export function kindOf({ width, height }: Page): Kind { return width <= 720 && height > width || width / height < .9 ? 'tall' : 'wide' }

const seen = new Vector3(), undo = new Quaternion()
/** Where a point of the scene appears on the page, in CSS pixels. */
export function project(pose: Pose, x: number, y: number, z: number): [number, number] {
  seen.set(x, y, z).sub(pose.target).applyQuaternion(undo.copy(pose.turn).invert())
  const depth = pose.far - seen.z
  return [pose.cx + pose.focal * seen.x / depth, pose.cy - pose.focal * seen.y / depth]
}

/** The desk fills the page, with the paper clear of the words above it and the bar below. Returns the scale too, in pixels per decimetre. */
export function deskPose(page: Page): Pose & { kind: Kind; scale: number } {
  const kind = kindOf(page), { width, height } = page, plate = PLATES[kind]
  const low = height <= 510, upright = kind === 'tall'
  // On a phone the platen lies just above the slip of paper, and the far end of the strip under the words.
  const foot = Math.min(height * .8, height - 182), roll = height * (height < 700 ? .345 : .29)
  const scale = upright ? Math.max((foot - roll) / ROLL, width / plate.across, height / plate.high) : Math.max(height * (low ? .15 : .142), width / (low ? 14.2 : 12.4))
  const pose: Pose = { target: plate.target, turn: turnOf(plate.away, plate.up), far: FAR, focal: scale * FAR, cx: 0, cy: 0 }
  if (!upright) {
    pose.cx = width - 1.2 * scale - project(pose, 0, 0, TOP)[0]
    pose.cy = height * (low ? .605 : .58) - project(pose, -5, 0, 0)[1]
  } else {
    pose.cx = width / 2
    pose.cy = foot - project(pose, 0, 0, TOP)[1]
  }
  // Never past the edge of the picture.
  const half = plate.across * scale / 2, tall = plate.high * scale / 2
  pose.cx = Math.min(half, Math.max(width - half, pose.cx))
  pose.cy = Math.min(tall, Math.max(height - tall, pose.cy))
  return { ...pose, kind, scale }
}

/** How much paper lies before the typewriter, from the first day in view to the newest. */
export function paperLength(page: Page, pose: Pose & { kind: Kind }) {
  if (pose.kind === 'tall') return ROLL - .33 + HEAD
  const edge = Math.max(16, page.width * .024)
  let long = 4
  while (long < 11 && project(pose, HEAD - long - .1, 0, 0)[0] > edge) long += .1
  return long
}

/** The butterfly stands where the middle of the strip was, half its height above the paper. */
export const WINGS = { wide: new Vector3(-4.7, 0, 1.42), tall: new Vector3(-2.3, 0, 1.42) } as const
export const WINGS_FAR = 11
/** Where it is looked at from: the side that shows both wings open. */
export const YAW = -.85, PITCH = .36

/** Looking along the paper: x keeps its place from side to side, and what was time is now depth. */
export function wingsPose(page: Page, yaw: number, pitch: number, zoom: number): Pose {
  const { width, height } = page, kind = kindOf(page), low = height <= 510
  const room = kind === 'tall' ? { x: .5, y: .545, w: .94, h: .46 } : low ? { x: .66, y: .47, w: .56, h: .74 } : { x: .635, y: .475, w: .62, h: .74 }
  const size = REACH[kind] / REACH.wide, scale = Math.min(room.w * width / (3.4 * size), room.h * height / (2.8 * size)) * zoom
  // Never so low that the far edge of the sheet comes into view.
  pitch = Math.max(pitch, Math.atan(room.y * height / (scale * WINGS_FAR)) + .07)
  const away = new Vector3(Math.cos(pitch) * Math.cos(yaw), Math.cos(pitch) * Math.sin(yaw), Math.sin(pitch))
  return { target: WINGS[kind], turn: turnOf(away, new Vector3(0, 0, 1)), far: WINGS_FAR, focal: scale * WINGS_FAR, cx: room.x * width, cy: room.y * height }
}

export function between(a: Pose, b: Pose, k: number, out: Pose) {
  out.target.lerpVectors(a.target, b.target, k); out.turn.slerpQuaternions(a.turn, b.turn, k)
  out.far = a.far + (b.far - a.far) * k; out.focal = Math.exp(Math.log(a.focal) + (Math.log(b.focal) - Math.log(a.focal)) * k)
  out.cx = a.cx + (b.cx - a.cx) * k; out.cy = a.cy + (b.cy - a.cy) * k
  return out
}
