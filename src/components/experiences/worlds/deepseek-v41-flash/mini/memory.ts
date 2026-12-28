import { dot, fixed, norm, type Vector } from './numeric'
import { miniSpec } from './spec'

// One head for each of orders 2, 3, 4. Three disjoint prime-sized tables.
// Raw IDs, tiny prime ranges and classroom multipliers replace the released token map.
const primes = [31, 37, 41]
const multipliers = [23, 53, 71, 89]
const table = Array.from({ length: 109 }, (_, i) => ({
  key: fixed(2500 + i, miniSpec.width),
  value: fixed(2700 + i, miniSpec.width, 0.14),
}))

/** A chronological suffix with the current ID last. Pad from the left, never across an image. */
export function memoryBuckets(ngram: Vector) {
  if (!ngram.length) return []
  let rolling = ngram[ngram.length - 1] * multipliers[0]
  let offset = 0
  return primes.map((prime, j) => {
    rolling ^= (ngram[ngram.length - 2 - j] ?? 2) * multipliers[j + 1]
    const bucket = offset + (rolling >>> 0) % prime
    offset += prime
    return bucket
  })
}

/** Signed square root and sigmoid after RMS-normalized matching, as in Engram.forward.
 * Images have no lookup. There is one stream and a single scalar gate here. */
export function addMemory(embedding: Vector, ngram: Vector) {
  if (!ngram.length) return { h: embedding, gate: 0, buckets: [] }
  const buckets = memoryBuckets(ngram)
  const [a, b, c] = buckets.map(i => table[i])
  const key = a.key.map((x, i) => x + b.key[i] + c.key[i])
  const score = dot(norm(embedding), norm(key)) / Math.sqrt(miniSpec.width)
  const signed = (score < 0 ? -1 : 1) * Math.sqrt(Math.max(1e-6, Math.abs(score)))
  const gate = 1 / (1 + Math.exp(-signed))
  const h = embedding.map((x, i) => x + gate * (a.value[i] + b.value[i] + c.value[i]))
  return { h, gate, buckets }
}

export { table as memoryTable }
