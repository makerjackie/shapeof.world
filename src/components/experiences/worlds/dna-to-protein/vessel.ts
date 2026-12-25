/** A small vessel that splits into three capillaries, in thousandths of a millimetre. One rule for how deep inside it a place lies serves the wall, the cut and the cells. */
type P = [number, number, number, number]
/** x, y, z and radius along each way; all three share the wide part. */
const wide: P[] = [[-150, 3, -1, 11.5], [-95, 1, -1, 11], [-52, 0, -1, 10.6], [-24, 0, -0.6, 9.6]], end: P[] = [[96, 1, 0, 6.5], [122, 0, -1, 9], [170, 0, -1, 9.5]]
export const ways: P[][] = [
  [...wide, [-13, 0.2, -0.3, 6.6], [-5, 0, 0, 4], [3, -0.8, 0, 3.35], [22, -3, 0, 3.3], [48, -1.5, 0, 3.4], [74, 1.5, 0, 3.8], ...end],
  [...wide, [-14, 6, -0.3, 5.6], [-6.5, 11.5, 0, 3.9], [2, 17, 0, 3.35], [16, 22, 0, 3.3], [44, 22.5, 0, 3.3], [70, 15, 0, 3.6], ...end],
  [...wide, [-14, -6, -0.3, 5.6], [-6.5, -12, 0, 3.9], [3, -18.5, 0, 3.35], [18, -23, 0, 3.3], [46, -22, 0, 3.3], [72, -13, 0, 3.6], ...end],
]
/** Where each capillary begins, as a place on its way (index of the point), and where the cut runs. */
export const MOUTH = 5, CUT = 1.4
export const pieces: number[][] = (() => { const seen = new Set<string>(), all: number[][] = []; for (const w of ways) for (let i = 1; i < w.length; i++) { const k = [...w[i - 1], ...w[i]]; if (!seen.has(String(k))) { seen.add(String(k)); all.push(k) } } return all })()
const SOFT = 1.6
/** How far outside the vessel a place is; below zero is inside. */
export function outside(x: number, y: number, z: number) {
  let all = 0
  for (const [ax, ay, az, ar, bx, by, bz, br] of pieces) { const dx = bx - ax, dy = by - ay, dz = bz - az, t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / (dx * dx + dy * dy + dz * dz))), d = Math.hypot(x - ax - dx * t, y - ay - dy * t, z - az - dz * t) - ar - (br - ar) * t; if (d < 14) all += Math.exp(-d / SOFT) }
  return all > 0 ? -Math.log(all) * SOFT : 14
}
export const outsideGl = /* glsl */`uniform vec4 uFrom[${pieces.length}], uTo[${pieces.length}];
float outside(vec3 p) { float all = 0.; for (int i = 0; i < ${pieces.length}; i++) { vec4 a = uFrom[i], b = uTo[i]; vec3 d = b.xyz - a.xyz; float t = clamp(dot(p - a.xyz, d) / dot(d, d), 0., 1.), l = length(p - a.xyz - d * t) - mix(a.w, b.w, t); all += exp(-min(l, 14.) / ${SOFT.toFixed(1)}); } return -log(all) * ${SOFT.toFixed(1)}; }`
