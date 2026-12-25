/**
 * How light bends beside a black hole that does not spin. Lengths are in units of the hole's own radius
 * (the Schwarzschild radius). Light with impact parameter b obeys (du/dψ)² = 1/b² − u²(1 − u), with u = 1/r
 * and ψ the angle swept as seen from the hole (Luminet 1979; Carroll, gr-qc/9712019, chapter 7).
 * Both tables suppose that the eye is far away compared with the hole.
 */
export const EDGE = 1.5 * Math.sqrt(3)
const STEPS = 28

/** Angle swept between far away and u, before the closest point; `turn` tells that u is that closest point. */
function swept(b: number, u: number, steps = STEPS) {
  const q = 1 / (b * b); let sum = 0
  // u = x(1 − s²) takes the sting out of the closest point, where the plain integral runs off.
  for (let i = 0; i < steps; i++) { const s = (i + 0.5) / steps, x = u * (1 - s * s); sum += (2 * u * s) / Math.sqrt(Math.max(1e-14, q - x * x * (1 - x))) }
  return sum / steps
}
/** 1/r at the closest point of a ray that gets away. */
export function closest(b: number) {
  const q = 1 / (b * b); let low = 0, high = 2 / 3
  for (let i = 0; i < 44; i++) { const u = (low + high) / 2; if (u * u * (1 - u) < q) low = u; else high = u }
  return low
}
/** Total bending of a ray that passes by. */
export const bending = (b: number) => 2 * swept(b, closest(b), 160) - Math.PI

export const BENDS = 512
/** Bending against s, where b = EDGE / (1 − s²). */
export function bendTable() {
  const table = new Float32Array(BENDS)
  for (let i = 0; i < BENDS; i++) { const s = (i + 0.5) / BENDS; table[i] = bending(EDGE / Math.max(1e-6, 1 - s * s)) }
  return table
}

export const ROWS = 96, TURNS = 320
/** The farthest place in the table, in hole radii. */
export const FAR = 60
/**
 * Where a glowing speck appears: for a speck at r, seen under an angle ψ (0 is straight in front of the hole,
 * π straight behind it, beyond π the light that went round the other side), the b of its light, as a share of r.
 * Rows go evenly in 1/r, from FAR to just above the hole; columns evenly in ψ, from 0 to 2π.
 */
export function seenTable() {
  const table = new Float32Array(ROWS * TURNS)
  for (let row = 0; row < ROWS; row++) {
    const u = rowAt(row), r = 1 / u, wide = r > 1.5 ? r / Math.sqrt(1 - u) : EDGE * (1 - 1e-5), psi: number[] = [0], b: number[] = [0], put = (p: number, v: number) => { if (p > psi[psi.length - 1]) { psi.push(p); b.push(v) } }
    for (let i = 1; i <= 90; i++) { const t = i / 90, v = r > 1.5 ? wide * Math.sin((t * Math.PI) / 2) * (1 - 1e-9) : EDGE * (1 - Math.exp(-11 * t)); put(swept(v, u), v) }
    if (r > 1.5) for (let i = 1; i <= 170; i++) { const v = EDGE + (wide - EDGE) * Math.exp((-13 * i) / 170) * (1 - (i / 170) ** 9), up = closest(v); put(2 * swept(v, up) - swept(v, Math.min(u, up)), v); if (psi[psi.length - 1] > 2 * Math.PI) break }
    for (let k = 0, at = 0; k < TURNS; k++) {
      const want = (k / (TURNS - 1)) * 2 * Math.PI; while (at < psi.length - 2 && psi[at + 1] < want) at++
      const t = Math.min(1, Math.max(0, (want - psi[at]) / (psi[at + 1] - psi[at] || 1))); table[row * TURNS + k] = (b[at] + (b[at + 1] - b[at]) * t) / r
    }
  }
  return table
}
export const rowAt = (row: number) => 1 / FAR + (row / (ROWS - 1)) * (0.97 - 1 / FAR)

export const bendGlsl = /* glsl */`
uniform sampler2D uBend, uSeen;
const float EDGE = ${EDGE.toFixed(9)};
/** Bending of a ray that passes at b, in hole radii. */
float bending(float b) { float s = sqrt(max(0., 1. - EDGE / b)); return texture(uBend, vec2(s, .5)).r; }
/** b of the light from a speck at r under the angle psi. */
float seen(float r, float psi) { float row = (1. / max(r, 1.03) - ${(1 / FAR).toFixed(7)}) / ${(0.97 - 1 / FAR).toFixed(7)}; return r * texture(uSeen, vec2((psi / 6.28318531 * ${TURNS - 1}. + .5) / ${TURNS}., (clamp(row, 0., 1.) * ${ROWS - 1}. + .5) / ${ROWS}.)).r; }
`
