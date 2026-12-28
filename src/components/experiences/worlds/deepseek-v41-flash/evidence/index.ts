import type { Example, Layer } from '../contract'
import { text } from './manifest'

export { examples, revision, text, vision, imageTokenId } from './manifest'
export { lookupRows } from './lookup'
export { candidateTokens } from './candidates'
export { planGrid, imagePosition, imageTypes, slot } from './grid'

/** Source layers write before their consumers run. Two different values are shared:
 * main KV + index keys, and the selected positions. Each layer also has its own local window. */
function latest(sources: readonly number[], id: number) {
  let latestId: number | null = null
  for (const source of sources) {
    if (source <= id) latestId = source
  }
  return latestId
}

export const layers: readonly Layer[] = Array.from({ length: text.num_hidden_layers }, (_, id): Layer => {
  const kv = latest(text.kv_source_layer_ids, id)
  const index = latest(text.index_source_layer_ids, id)
  const kind = text.compress_ratios[id] === 0 ? 'Local' :
    kv === id ? 'Full' : index === id ? 'Reindex' : 'Reuse'
  return { id, kv, index, kind, engram: text.engram_layer_ids.some(layer => layer === id) }
})

/** Tokenizers returns character offsets. Convert Unicode scalar spans into UTF-8 byte spans
 * for the four verified strings. These spans don't assume JS UTF-16 offsets are byte indices. */
export function byteSpan(example: Example, position: number) {
  const span = example.offsets[position]
  if (!span) throw new RangeError('Position outside example')
  const characters = Array.from(example.text)
  const encoder = new TextEncoder()
  const start = encoder.encode(characters.slice(0, span[0]).join('')).length
  const bytes = encoder.encode(characters.slice(span[0], span[1]).join(''))
  return { start, end: start + bytes.length, bytes }
}
