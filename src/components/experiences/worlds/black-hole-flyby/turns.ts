/** Vectors and turns in space. */
export type V3 = readonly [number, number, number]
/** A turn: x, y, z, w. */
export type Turn = readonly [number, number, number, number]

export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const unit = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
export const flip = (a: V3): V3 => [-a[0], -a[1], -a[2]]
export const sum = (...parts: [number, V3][]): V3 => { let x = 0, y = 0, z = 0; for (const [k, v] of parts) { x += k * v[0]; y += k * v[1]; z += k * v[2] } return [x, y, z] }
export const spin = (v: V3, axis: V3, angle: number): V3 => { const c = Math.cos(angle); return sum([c, v], [Math.sin(angle), cross(axis, v)], [dot(axis, v) * (1 - c), axis]) }

export const about = (axis: V3, angle: number): Turn => { const s = Math.sin(angle / 2); return [axis[0] * s, axis[1] * s, axis[2] * s, Math.cos(angle / 2)] }
export const back = (q: Turn): Turn => [-q[0], -q[1], -q[2], q[3]]
/** First b, then a. */
export const after = (a: Turn, b: Turn): Turn => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]]
export const even = (q: Turn): Turn => { const l = Math.hypot(...q); return [q[0] / l, q[1] / l, q[2] / l, q[3] / l] }
export const apply = (q: Turn, v: V3): V3 => { const u: V3 = [q[0], q[1], q[2]], t = cross(u, v), d: V3 = [2 * t[0], 2 * t[1], 2 * t[2]], w = cross(u, d); return [v[0] + q[3] * d[0] + w[0], v[1] + q[3] * d[1] + w[1], v[2] + q[3] * d[2] + w[2]] }
/** The turn that carries the three axes to a, b and c. */
export function axes(a: V3, b: V3, c: V3): Turn {
  const m = [a, b, c], t = a[0] + b[1] + c[2]
  if (t > 0) { const s = 2 * Math.sqrt(t + 1); return even([(b[2] - c[1]) / s, (c[0] - a[2]) / s, (a[1] - b[0]) / s, s / 4]) }
  const i = a[0] > b[1] ? (a[0] > c[2] ? 0 : 2) : b[1] > c[2] ? 1 : 2, j = (i + 1) % 3, k = (i + 2) % 3, s = 2 * Math.sqrt(1 + m[i][i] - m[j][j] - m[k][k]), q = [0, 0, 0, (m[j][k] - m[k][j]) / s]
  q[i] = s / 4; q[j] = (m[i][j] + m[j][i]) / s; q[k] = (m[i][k] + m[k][i]) / s
  return even(q as unknown as Turn)
}
/** Part of the way from one turn to another, the short way round. */
export function between(a: Turn, b: Turn, t: number): Turn {
  let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3], k = 1
  if (d < 0) { k = -1; d = -d }
  const o = Math.acos(Math.min(1, d)), s = Math.sin(o), x = d > .9999 ? 1 - t : Math.sin((1 - t) * o) / s, y = (d > .9999 ? t : Math.sin(t * o) / s) * k
  return even([a[0] * x + b[0] * y, a[1] * x + b[1] * y, a[2] * x + b[2] * y, a[3] * x + b[3] * y])
}
