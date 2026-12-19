/**
 * float32 replay of what the GPU does with our matrices, for the precision tests and the
 * in-browser marker check.
 *
 * three.js path with the camera at the identity:
 *   CPU (doubles): modelViewMatrix = I · object.matrixWorld = M exactly
 *   upload:        Float32Array(M), Float32Array(P), Float32Array(vertex positions)
 *   vertex shader: mv = M · vec4(position, 1);  gl_Position = P · mv
 *   rasteriser:    ndc = clip.xy / clip.w;  window = (ndc + 1)/2 · size
 * Every float32 op is replayed with Math.fround. GPUs may fuse multiply-add (one rounding)
 * or not (two); both variants are available and tests take the worse.
 */
import type { Vec3 } from './math'

const f = Math.fround

export interface ScreenSize {
  width: number
  height: number
}

/** Column-major 4×4 · vec4, float32 rounding after every multiply and add (or per FMA). */
function mulF32(m: readonly number[], v: readonly number[], fma: boolean): [number, number, number, number] {
  const out: [number, number, number, number] = [0, 0, 0, 0]
  for (let r = 0; r < 4; r++) {
    let acc = f(m[r] * v[0])
    for (let c = 1; c < 4; c++) {
      const a = m[c * 4 + r]
      // A float32×float32 product is exact in a double (48 significant bits), so
      // fround(acc + a·b) is a correct single-rounding FMA.
      acc = fma ? f(acc + a * v[c]) : f(acc + f(a * v[c]))
    }
    out[r] = acc
  }
  return out
}

/** Column-major 4×4 · vec4 in doubles. */
function mulF64(m: readonly number[], v: readonly number[]): [number, number, number, number] {
  const out: [number, number, number, number] = [0, 0, 0, 0]
  for (let r = 0; r < 4; r++) out[r] = m[r] * v[0] + m[4 + r] * v[1] + m[8 + r] * v[2] + m[12 + r] * v[3]
  return out
}

/** A matrix as the GPU receives it (Float32Array upload). */
export function toF32(m: readonly number[]): number[] {
  return m.map((x) => f(x))
}

/** Vertex as stored in a Float32Array attribute. */
export function vertexF32(v: Readonly<Vec3>): Vec3 {
  return [f(v[0]), f(v[1]), f(v[2])]
}

/**
 * Window coordinates (px, y down) of a vertex through the float32 pipeline.
 * `mv32`, `p32` must already be float32 values (toF32). Returns null behind the eye.
 */
export function gpuScreen(mv32: readonly number[], p32: readonly number[], v32: Readonly<Vec3>, size: ScreenSize, fma: boolean): [number, number] | null {
  const e = mulF32(mv32, [v32[0], v32[1], v32[2], 1], fma)
  const c = mulF32(p32, e, fma)
  if (!(c[3] > 0)) return null
  const nx = f(c[0] / c[3])
  const ny = f(c[1] / c[3])
  return [((nx + 1) / 2) * size.width, ((1 - ny) / 2) * size.height]
}

/** The same vertex in exact-ish doubles with the unrounded matrices: the reference. */
export function referenceScreen(mv: readonly number[], p: readonly number[], v: Readonly<Vec3>, size: ScreenSize): [number, number] | null {
  const e = mulF64(mv, [v[0], v[1], v[2], 1])
  const c = mulF64(p, e)
  if (!(c[3] > 0)) return null
  return [((c[0] / c[3] + 1) / 2) * size.width, ((1 - c[1] / c[3]) / 2) * size.height]
}

/** View-space position (doubles) of a local vertex under a model-view matrix. */
export function viewPosition(mv: readonly number[], v: Readonly<Vec3>): Vec3 {
  const e = mulF64(mv, [v[0], v[1], v[2], 1])
  return [e[0], e[1], e[2]]
}
