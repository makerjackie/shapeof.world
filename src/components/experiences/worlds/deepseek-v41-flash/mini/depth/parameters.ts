import type { Layer } from '../../contract'
import { dot, unit, type Vector } from '../numeric'
import { depthSpec as spec, type DepthMatrix } from './types'

/** Reproducible, synthetic coefficients. Each bank has its own integer range.
 * Nothing is downloaded. Only the small, frequently reused matrices are kept. */
function vector(start: number, width: number, amplitude: number) {
  const result = new Array<number>(width)
  for (let i = 0; i < width; i++) result[i] = (2 * unit(start + i) - 1) * amplitude
  return result
}

function matrix(start: number, rows: number, columns: number, amplitude: number): DepthMatrix {
  return Array.from({ length: rows }, (_, i) => vector(start + i * columns, columns, amplitude))
}

export function project(w: DepthMatrix, x: Vector) {
  const y = new Array<number>(w.length)
  for (let i = 0; i < y.length; i++) y[i] = dot(w[i], x)
  return y
}

function hyper(start: number) {
  // Two independent 24 × 48 maps per block. Biases keep the initial average
  // read near one stream while allowing distinct per-stream write strengths.
  const bias = vector(start + 1152, 24, 0.2)
  for (let j = 0; j < 4; j++) {
    bias[j] -= 1.1
    bias[4 + j] -= 0.2
    bias[8 + 5 * j] += 1.7
  }
  return { w: matrix(start, 24, 48, 0.25), bias, gains: [0.19, 0.24, 0.25] }
}

function maps(layer: Layer) {
  const base = 10_000_000 + layer.id * 20_000
  const d = spec.width, r = spec.queryRank
  const h = spec.indexHeads, k = spec.indexWidth
  return {
    attnHC: hyper(base), expertHC: hyper(base + 1200),
    qa: matrix(base + 2500, r, d, 0.5),
    qb: matrix(base + 2600, d, r, Math.SQRT1_2),
    kv: matrix(base + 2700, d, d, 0.5),
    out: matrix(base + 2900, d, d, 0.13),
    sink: vector(base + 3100, 1, 0.15)[0],
    full: layer.kind === 'Full' ? {
      kv: matrix(base + 3200, d, d, 0.5),
      pool: layer.id < spec.encoder ? matrix(base + 3400, d, d, 0.35) : null,
      key: matrix(base + 3600, k, d, 0.5),
    } : null,
    index: layer.index === layer.id ? {
      q: matrix(base + 3700, h * k, r, Math.SQRT1_2),
      weight: matrix(base + 3800, h, d, 0.5),
    } : null,
    route: matrix(base + 4000, spec.experts, d, 0.35),
    bias: vector(base + 8700, spec.experts, 0.16),
    memory: layer.engram ? matrix(base + 9200, 5 * d, 24, 0.32) : null,
  }
}

export type Maps = ReturnType<typeof maps>
const banks: Maps[] = []
export function parameters(layer: Layer): Maps {
  return banks[layer.id] ??= maps(layer)
}

/** Generate a single active expert row by row. Retain its matrices only on
 * explicit inspection. Each expert owns 3 × 12 × 12 distinct positions. */
export function expertProjection(
  layer: number, id: number, op: 0 | 1 | 2, input: Vector, save?: number[][],
) {
  const d = spec.width
  const bank = layer * (spec.experts + 1) + id
  let seed = 50_000_000 + (bank * 3 + op) * d * d
  const amplitude = op === 2 ? 0.0085 : 1.65
  const output = new Array<number>(d)
  for (let j = 0; j < d; j++) {
    const row = save ? new Array<number>(d) : null
    let total = 0
    for (let i = 0; i < d; i++) {
      const w = (2 * unit(seed++) - 1) * amplitude
      total += input[i] * w
      if (row) row[i] = w
    }
    if (row) save!.push(row)
    output[j] = total
  }
  return output
}
