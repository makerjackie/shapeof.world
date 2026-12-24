/** Where the eye is, and how to find the spot from which the subject fills the free part of the page. */
import * as T from 'three'

export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x))
export const ease = (t: number) => { const x = clamp(t); return x * x * (3 - 2 * x) }
export const RAD = Math.PI / 180
export type Hand = { yaw: number; pitch: number; zoom: number }
export const still = (): Hand => ({ yaw: 0, pitch: 0, zoom: 1 })
/** Left, right, top, bottom in shares of the page. */
export type Room = readonly [number, number, number, number]
export type View = { points: readonly T.Vector3[]; yaw: number; pitch: number; fov: number; room: Room; /** Cover the room instead of fitting into it. */ cover?: boolean; /** How far the hand may turn the picture, in radians: left, right, down, up. */ turn?: Room }
export const corners = (x: number, y: number, at = new T.Vector3(), z = 0) => [-1, 1].flatMap(a => [-1, 1].map(b => new T.Vector3(a * x, b * y, z).add(at)))
export const around = (at: T.Vector3, yaw: number, pitch: number, far: number) => new T.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(far).add(at)
/** Distance and shift that put the points exactly into the room. */
export function frame(v: View, aspect: number) {
  const c = new T.PerspectiveCamera(v.fov, aspect, 0.05, 500), at = v.points.reduce((s, p) => s.add(p), new T.Vector3()).divideScalar(v.points.length), [l, r, t, b] = v.room, p = new T.Vector3(); let far = 6, x = 0, y = 0
  for (let k = 0; k < 16; k++) {
    c.position.copy(around(at, v.yaw * RAD, v.pitch * RAD, far)); c.lookAt(at); c.updateMatrixWorld(); let x0 = 9, x1 = -9, y0 = 9, y1 = -9
    for (const q of v.points) { p.copy(q).project(c); x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y) }
    const a = (x1 - x0) / (2 * (r - l)), d = (y1 - y0) / (2 * (b - t)); far *= mix(1, v.cover ? Math.min(a, d) : Math.max(a, d), 0.8); x = l + r - 1 - (x0 + x1) / 2; y = 1 - t - b - (y0 + y1) / 2
  }
  return { at, far, x, y }
}
