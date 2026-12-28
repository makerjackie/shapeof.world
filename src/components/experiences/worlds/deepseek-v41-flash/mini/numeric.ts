export type Vector = readonly number[]

/** Deterministic initialization and seeded sampling. */
export function unit(seed: number) {
  let n = (seed + 0x6d2b79f5) | 0
  n = Math.imul(n ^ (n >>> 15), n | 1)
  n ^= n + Math.imul(n ^ (n >>> 7), n | 61)
  return ((n ^ (n >>> 14)) >>> 0) / 4294967296
}

export function fixed(seed: number, n: number, amplitude = 1) {
  return Array.from({ length: n }, (_, i) =>
    (unit(Math.imul(seed, 65537) + i) * 2 - 1) * amplitude)
}

export function dot(a: Vector, b: Vector) {
  let s = 0
  for (let i = 0; i < a.length; i++) s += a[i] * b[i]
  return s
}

export function rmsScale(x: Vector) {
  return 1 / Math.sqrt(dot(x, x) / x.length + 1e-20)
}

export function norm(x: Vector) {
  const f = rmsScale(x)
  return x.map(v => v * f)
}

export function softmax(logits: Vector, temperature = 1) {
  if (!logits.length) return []
  let max = 0
  for (let i = 1; i < logits.length; i++) if (logits[i] > logits[max]) max = i
  if (temperature === 0) return logits.map((_, i) => +(i === max))
  const t = Math.max(temperature, 1e-5)
  const a = logits.map(x => Math.exp((x - logits[max]) / t))
  const total = a.reduce((p, q) => p + q, 0)
  return a.map(x => x / total)
}
