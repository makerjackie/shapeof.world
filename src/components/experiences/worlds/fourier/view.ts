/** Where the eye is above the table, and how to find the spot from which the subject fills the free part of the page. The sheet lies in x and y; z points up to the lamp. */
import * as T from 'three'

export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x))
export const ease = (t: number) => { const x = clamp(t); return x * x * (3 - 2 * x) }
export const RAD = Math.PI / 180
export type Hand = { yaw: number; tilt: number; zoom: number }
export const still = (): Hand => ({ yaw: 0, tilt: 0, zoom: 1 })
/** Left, right, top, bottom in shares of the page. */
export type Room = readonly [number, number, number, number]
/** The box to show (x0, x1, y0, y1), the turn and the tilt away from straight above in degrees. */
export type View = { box: Room; yaw: number; tilt: number; fov: number; room: Room }
export function place(c: T.PerspectiveCamera, at: T.Vector3, yaw: number, tilt: number, far: number) {
  c.position.set(at.x + far * Math.sin(tilt) * Math.sin(yaw), at.y - far * Math.sin(tilt) * Math.cos(yaw), at.z + far * Math.cos(tilt)); c.up.set(-Math.sin(yaw), Math.cos(yaw), 0.001); c.lookAt(at); c.updateMatrixWorld()
}
/** Distance and shift that put the box exactly into the room. */
export function frame(v: View, aspect: number) {
  const c = new T.PerspectiveCamera(v.fov, aspect, 0.05, 100), [x0, x1, y0, y1] = v.box, at = new T.Vector3((x0 + x1) / 2, (y0 + y1) / 2, 0), [l, r, t, b] = v.room, p = new T.Vector3(); let far = 6, x = 0, y = 0
  for (let k = 0; k < 18; k++) {
    place(c, at, v.yaw * RAD, v.tilt * RAD, far); let a0 = 9, a1 = -9, b0 = 9, b1 = -9
    for (const q of [x0, x1]) for (const w of [y0, y1]) { p.set(q, w, 0).project(c); a0 = Math.min(a0, p.x); a1 = Math.max(a1, p.x); b0 = Math.min(b0, p.y); b1 = Math.max(b1, p.y) }
    far *= mix(1, Math.max((a1 - a0) / (2 * (r - l)), (b1 - b0) / (2 * (b - t))), 0.8); x = l + r - 1 - (a0 + a1) / 2; y = 1 - t - b - (b0 + b1) / 2
  }
  return { at, far, x, y }
}
