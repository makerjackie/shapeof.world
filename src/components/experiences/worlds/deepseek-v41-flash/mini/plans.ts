import type { Layer } from '../contract'
import { backbone } from './spec'

function count(n: number, limit: number = backbone.maxLength) {
  return Number.isFinite(n) ? Math.max(0, Math.min(limit, Math.trunc(n))) : 0
}

/** Paper §§2.2, 3.2.2. `position` is the last prompt position. If cached > 0,
 * assume a global prefix hit and a missing encoder SWA. A replay is approximate.
 * A token-layer visit counts a pass through one whole block. Projection of the
 * global KV still costs work. None of these counts measure FLOPs or wall time. */
export function cedPlan(length: number, position: number, cached = 0) {
  const n = count(length)
  const prompt = count(position + 1, n)
  const decode = n - prompt
  const prefix = count(cached, prompt)
  const replay = Math.min(backbone.window, prompt)
  const encoderReplay = Math.min(backbone.window, prefix)
  const skipped = prompt - replay
  const encoder = prompt - prefix + encoderReplay
  const full = backbone.decoder + backbone.encoder
  const optimizedPrefill = encoder * backbone.encoder + replay * backbone.decoder
  const referencePrefill = prompt * full
  return {
    prompt, decode, replay, skipped, replayStart: skipped,
    encoder, encoderReplay, encoderReplayStart: prefix - encoderReplay,
    decoderGlobal: prompt, reusedGlobal: prefix, newGlobal: prompt - prefix,
    optimizedPrefill, referencePrefill, decodeVisits: decode * full,
    optimized: optimizedPrefill + decode * full, reference: n * full,
  }
}

/**
 * A folded synthetic document with repeating cues. The index score is the
 * negative circular distance between a key and query. Nearest wins, ties
 * prefer the lower residue, then the most recent occurrence. Adjacent queries
 * can confuse near-matches. No measured activation or success rate is implied.
 *
 * One period contains 256 complete blocks. Ranking the residue classes lets
 * us reproduce a full scan exactly for this score without allocating N keys.
 */
const period = 2048
const span = backbone.block
const cycle = period / span
const shifts: Record<number, number> = { 2: -3, 8: 11, 14: 0, 20: 0, 24: 17, 28: -25, 32: 91, 36: -173 }
const mod = (x: number, by: number) => ((x % by) + by) % by

function distance(a: number, b: number) {
  const d = Math.abs(a - b)
  return Math.min(d, period - d)
}

/** Highest block score = best key in that block. Pin the newest block even
 * when it is only partly filled, just as select_candidate_blocks does. */
function pool(available: number, query: number) {
  const newest = Math.ceil(available / span) - 1
  const blocks = Math.min(newest + 1, backbone.blocks)
  const candidates = available - (newest + 1 - blocks) * span
  if (blocks > newest) return { blocks, candidates, first: null }
  const first = new Array<number>(cycle).fill(Infinity)
  first[newest % cycle] = newest
  const distances = Array.from({ length: cycle }, (_, r) => {
    const start = r * span
    const end = start + span - 1
    return query >= start && query <= end ? 0 : Math.min(distance(query, start), distance(query, end))
  })
  const order = distances.map((_, r) => r).sort((a, b) => distances[a] - distances[b] || a - b)
  let left = blocks - 1
  for (const r of order) {
    const last = newest - 1 - mod(newest - 1 - r, cycle)
    const take = Math.min(left, Math.floor(last / cycle) + 1)
    if (take > 0) first[r] = last - cycle * (take - 1)
    left -= take
    if (left === 0) break
  }
  return { blocks, candidates, first }
}

/** Rank complete compressed positions. Save their first absolute token index.
 * Local and main KV may cover the same text. They are different projections. */
function pick(available: number, query: number, ratio: number, first: number[] | null) {
  const hits: number[] = []
  const limit = Math.min(backbone.topK, available)
  function take(residue: number) {
    let i = available - 1 - mod(available - 1 - residue, period)
    const start = first ? first[Math.floor(residue / span)] * span : 0
    for (; i >= start && hits.length < limit; i -= period) hits.push(i * ratio)
  }
  for (let d = 0; d <= period / 2 && hits.length < limit; d++) {
    const a = mod(query - d, period)
    const b = mod(query + d, period)
    take(Math.min(a, b))
    if (a !== b) take(Math.max(a, b))
  }
  return hits.sort((a, b) => a - b)
}

/** Public layer ownership and capacities, illustrative scores only. Full at 20
 * builds a candidate pool but uses its own unrestricted Top-K. Reindex layers
 * and their Reuse consumers use the pool, never a second unrestricted search. */
export function sparsePlan(position: number, layer: Layer, target = 42) {
  const end = count(position + 1)
  const start = Math.max(0, end - backbone.window)
  const localFound = target >= start && target < end
  const source = layer.index
  if (source === null || layer.kv === null) {
    return { start, end, hits: [] as number[], ratio: 0, available: 0, blocks: 0, candidates: 0,
      slots: 0, found: localFound, localFound, globalFound: false, restricted: false }
  }
  const ratio = layer.kv < backbone.poolSource ? 2 : 1
  const available = Math.floor(end / ratio)
  const key = Math.floor(target / ratio)
  const q = mod(key, period)
  const restricted = source > backbone.poolSource
  const { blocks, candidates, first } = layer.kv === backbone.poolSource
    ? pool(available, q)
    : { blocks: 0, candidates: available, first: null }
  const hits = pick(available, mod(q + (shifts[source] ?? 0), period), ratio, restricted ? first : null)
  const globalFound = target >= 0 && target < end && hits.includes(key * ratio)
  return { start, end, hits, ratio, available, blocks, candidates, slots: backbone.topK,
    found: localFound || globalFound, localFound, globalFound, restricted }
}
