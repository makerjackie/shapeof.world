import { layers } from '../../evidence'
import { lexicalRow } from '../features'
import { norm, rmsScale, type Vector } from '../numeric'
import { attend, cursor, restoreBanks, type Cursor, type DepthCache } from './attention'
import { dispatch, silence } from './experts'
import { parameters } from './parameters'
import { carry, finish, fork, prepare, writeMemory, type Streams } from './streams'
import type { DepthLayer, DepthMute } from './types'

export interface DepthPass {
  embedding: Vector
  layers: readonly DepthLayer[]
  scale: number
  hidden: Vector
}

export interface Body extends DepthPass { cache: DepthCache }

/** The same per-layer operations serve full passes and resumed suffixes.
 * Neither path consults cache entries from positions beyond the query. */
function traverse(
  c: Cursor, ids: Vector, state: Streams, from: number, capture: boolean,
  detail: DepthLayer[], mute?: DepthMute,
) {
  const { position } = c
  for (let i = from; i < layers.length; i++) {
    const layer = layers[i]
    const w = parameters(layer)
    const input = state.read
    const lookup = w.memory && (layer.id === 1 || layer.id === 14) ?
      writeMemory(state, ids.slice(Math.max(0, position - 3), position + 1), layer.id, w.memory) : null
    const attn = prepare(lookup ? lookup.state : state, w.attnHC)
    const attention = attend(c, layer, w, attn.normalized)
    const attnHC = finish(attn, attention.projection)
    const expert = prepare(carry(attnHC), w.expertHC)
    const muted = mute?.layer === layer.id ? mute.expert : null
    const channel=mute?.layer===layer.id?mute.channel:undefined
    const branches = dispatch(layer.id, expert.normalized, w, muted, channel)
    const expertHC = finish(expert, branches.ffn)
    state = carry(expertHC)
    if (capture) {
      detail.push({
        ...layer, position, input, memory: lookup?.memory ?? null,
        attnHC, attnInput: attn.normalized, attention, afterAttention: attnHC.nextRead,
        expertHC, expertInput: expert.normalized, ...branches, output: state.read, muted:channel===undefined?muted:null,
        ...(channel!==undefined && muted!==null?{blocked:{expert:muted,channel}}:{}),
      })
    }
  }
  const scale = rmsScale(state.read)
  const hidden = state.read.map(v => v * scale)
  return { layers: detail, scale, hidden }
}

/** Full, 40-layer forward pass at exactly one causal position. */
export function forward(
  history: readonly DepthCache[], ids: Vector, position: number, capture: boolean, mute?: DepthMute,
): Body {
  const token = ids[position]
  const c = cursor(history, position, token)
  const embedding = norm(lexicalRow(token))
  const result = traverse(c, ids, fork(embedding), 0, capture, [], mute)
  return { cache: c.current, embedding, ...result }
}

/** Restart at the single write that changes. The target's mHC coefficients
 * depend only on its pre-FFN streams. Every following sublayer is recomputed.
 * No cache from this path can ever be appended to the baseline history. */
export function replay(
  history: readonly DepthCache[], ids: Vector, baseline: Body, mute: DepthMute,
): DepthPass {
  const at = baseline.layers[mute.layer]
  const c = cursor(history, at.position, ids[at.position])
  restoreBanks(c, baseline.cache, at.kv, at.attention.selection)
  const branches = silence(at, mute.expert,mute.channel)
  const expertHC = finish(at.expertHC, branches.ffn)
  const detail = baseline.layers.slice(0, mute.layer)
  detail.push({ ...at, ...branches, expertHC, output: expertHC.nextRead, muted:mute.channel===undefined?mute.expert:null,
    ...(mute.channel!==undefined?{blocked:{expert:mute.expert,channel:mute.channel}}:{}) })
  const result = traverse(c, ids, carry(expertHC), mute.layer + 1, true, detail)
  return { embedding: baseline.embedding, ...result }
}
