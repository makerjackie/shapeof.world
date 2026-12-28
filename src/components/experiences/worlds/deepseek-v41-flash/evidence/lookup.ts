import { compressedIds, multipliers, padId, tableSizes } from './addresses'
import { imageTokenId, text } from './manifest'

/**
 * The released address rule for the verified vocabulary. Row IDs, never table contents.
 * Only the last four text positions matter. Image boundaries stop the lookback. Unsupported
 * input yields no evidence instead of a substitute ID. BigInt keeps the int64 XOR lossless.
 */
export function lookupRows(ids: readonly number[], layer: 1 | 14): readonly number[] {
  if (!ids.length || ids.at(-1) === imageTokenId || typeof BigInt !== 'function') return []
  const factor = multipliers[layer]
  if (!factor) return []
  const sizes = tableSizes[layer]
  const rows: number[] = []
  let offset = 0
  let rolling = BigInt(0)
  let blocked = false
  for (let i = 0; i < factor.length; i++) {
    const id = ids[ids.length - 1 - i]
    blocked ||= i >= ids.length || id === imageTokenId
    const compressed = compressedIds[blocked ? padId : id]
    if (compressed === undefined) return []
    rolling ^= BigInt(factor[i]) * BigInt(compressed)
    if (i === 0) continue
    for (let head = 0; head < text.engram_n_heads; head++) {
      const size = sizes[rows.length]
      rows.push(offset + Number(rolling % BigInt(size)))
      offset += size
    }
  }
  return rows
}
