/** Where a planet rests on the grass and where the eye stops to look at it: on a one-cent coin, on top of a post. No drawing here. Metres. */
import { BODIES, clamp, mix, shrunk, type PlanetId } from './model'

/** Height of the top of the posts above the soil. */
export const BEAD = .052
/** A United States cent: 19.05 mm across, 1.52 mm thick. */
export const COIN = { r: .01905 / 2, thick: .00152 }
export const radiusOfPlanet = (id: PlanetId) => shrunk(BODIES[id].wide)
/** Jupiter is wider than the coin and stands beside it; everything smaller lies on top. */
export const onCoin = (id: PlanetId) => radiusOfPlanet(id) < COIN.r * .6
/** Middles of the planet and of the coin, measured from the spot on the line the light takes. */
export function restOf(id: PlanetId) {
  const r = radiusOfPlanet(id)
  return onCoin(id) ? { r, x: 0, y: BEAD + COIN.thick + r, coinX: -.0026, coinZ: -.0022, post: .0142 } : { r, x: 0, y: BEAD + r, coinX: -.0238, coinZ: .0035, post: .0205 }
}
/** Millimetres, as said beside it. */
export const sayMillimetres = (id: PlanetId) => { const mm = shrunk(2 * BODIES[id].mean) * 1000; return mm < 10 ? mm.toFixed(1) : String(Math.round(mm)) }

export type View = { width: number; height: number; tall: boolean }
export type Pose = { eye: [number, number, number]; yaw: number; pitch: number; fov: number; away: number }
/** Places in the picture, as parts of its width and height: the ball far behind, and the coin in front. */
const PLACES = { wide: { ball: [.735, .285], coin: [.60, .655], span: .40, fov: 44 }, low: { ball: [.80, .30], coin: [.66, .62], span: .34, fov: 44 }, tall: { ball: [.70, .425], coin: [.5, .625], span: .78, fov: 58 } } as const
const placesFor = (v: View) => v.tall ? PLACES.tall : v.height < 520 ? PLACES.low : PLACES.wide
export const lensFor = (v: View): number => placesFor(v).fov
/** Pixels for something as wide as it is far away. */
export const focal = (v: View, fov = lensFor(v)) => v.height / 2 / Math.tan(fov * Math.PI / 360)
/** `back` runs from 0, up against the planet, to 1, where it is seen on its coin. Turning goes round the coin, which stays where it is. */
export function poseFor(id: PlanetId, z: number, v: View, back: number, turn = { yaw: 0, pitch: 0 }): Pose {
  const at = placesFor(v), rest = restOf(id), f = focal(v), small = onCoin(id), span = small ? COIN.r * 2 : COIN.r + rest.r - rest.coinX
  const wide = span * f / Math.min(at.span * (small ? 1 : 1.22) * v.width, v.height * .74), near = Math.min(rest.r * 8.5, wide * .72), away = near * (wide / near) ** back
  const middle = small ? [rest.coinX, BEAD + COIN.thick, rest.coinZ] : [(rest.coinX - COIN.r + rest.r) / 2, BEAD + rest.r * .7, 0], aim = [mix(rest.x, middle[0], back), mix(rest.y, middle[1], back), z + mix(0, middle[2], back)]
  const yaw = Math.atan((at.ball[0] - .5) * v.width / f) + clamp(turn.yaw, -.4, .4), pitch = -Math.atan((.5 - at.ball[1]) * v.height / f) - clamp(turn.pitch, -.05, .5)
  // The ray through the coin's place in the picture, turned with the camera.
  let x = (at.coin[0] - .5) * v.width / f, y = -(at.coin[1] - .5) * v.height / f, w = -1; const l = Math.hypot(x, y, w); x /= l; y /= l; w /= l
  const y2 = y * Math.cos(pitch) - w * Math.sin(pitch), w2 = y * Math.sin(pitch) + w * Math.cos(pitch), x3 = x * Math.cos(yaw) + w2 * Math.sin(yaw), w3 = -x * Math.sin(yaw) + w2 * Math.cos(yaw)
  return { eye: [aim[0] - x3 * away, aim[1] - y2 * away, aim[2] - w3 * away], yaw, pitch, fov: at.fov, away }
}
/** Where a point falls in the picture, in pixels from its top left corner, and how many pixels a metre is there. */
export function seenAt(p: Pose, v: View, [x, y, z]: readonly [number, number, number]) {
  const f = focal(v, p.fov), a = x - p.eye[0], b = y - p.eye[1], c = z - p.eye[2], x1 = a * Math.cos(p.yaw) - c * Math.sin(p.yaw), c1 = a * Math.sin(p.yaw) + c * Math.cos(p.yaw), y1 = b * Math.cos(p.pitch) + c1 * Math.sin(p.pitch), z1 = -b * Math.sin(p.pitch) + c1 * Math.cos(p.pitch)
  return { x: v.width / 2 + x1 / -z1 * f, y: v.height / 2 - y1 / -z1 * f, scale: f / -z1 }
}
