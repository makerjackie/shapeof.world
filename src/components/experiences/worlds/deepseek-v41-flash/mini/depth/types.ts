import type { Candidate, Gate, Lang, Layer } from '../../contract'
import { text } from '../../evidence/manifest'
import type { Vector } from '../numeric'

export type DepthMatrix = readonly Vector[]

/** Sizes of this independent, text-only experiment. All indices start at zero. */
export const depthSpec = {
  width: 12, encoder: 20, decoder: 20, layers: text.num_hidden_layers,
  streams: text.hc_mult, sinkhorn: text.hc_sinkhorn_iters,
  heads: 1, queryRank: 6, rotaryPairs: [0, 16, 31],
  window: text.sliding_window, indexHeads: 2, indexWidth: 6,
  global: 3, blocks: 3, blockSize: 2,
  experts: text.n_routed_experts, active: text.num_experts_per_tok,
  sharedId: text.n_routed_experts, expertWidth: 12, clamp: text.swiglu_limit,
  outputs: 6, maxTokens: 160,
} as const

export interface DepthMute {
  layer: number
  channel?: number // if present, silence exactly one post-SiLU coordinate, 0…11
  expert: number // one of the six actually selected IDs, or 384 (shared)
}

export interface DepthRequest {
  lang: Lang
  ids: Vector
  position?: number // absolute text index, defaults to the last ID
  temperature?: number
  seed?: number
  mute?: DepthMute | null // only at this position, before the residual update
}

export interface DepthHC {
  streams: DepthMatrix // four 12-wide inputs, after Engram if present
  pre: Vector // from the PREVIOUS sublayer
  read: Vector // unnormalized sum of streams weighted by pre
  scale: number // inverse RMS of read
  normalized: Vector
  scores: Vector // pre logits, post logits, 16 residual mixing logits
  next: Vector // for the NEXT read, sigmoid + epsilon
  post: Vector // four write strengths
  matrix: Vector // 16 entries, C[i * 4 + j] goes from i to j
  residual: DepthMatrix // four mixed streams, before writing the branch
  written: DepthMatrix // residual[j] + post[j] * branch
  nextRead: Vector // sum of written streams weighted by next
}

export interface DepthMemory {
  rows: Vector // 24 addresses, from the verified vocabulary subset
  values: Vector // one synthetic scalar per address
  keys: DepthMatrix // 4 × 12
  value: Vector // projected shared value, width 12
  scores: Vector
  gates: Vector // four sigmoid gates
  writes: DepthMatrix // gates[j] * value
}

export interface DepthPool {
  first: Vector
  second: Vector
  firstLogits: Vector
  secondLogits: Vector
  firstWeight: Vector // per-channel pooling coefficient, second is 1 - first
  normalized: Vector // pooled, before rotation at the group start
}

export interface DepthRow {
  position: number // group START in text IDs
  length: number // 1 or 2
  global: boolean
  kv: Vector // K and V are the same vector here
  score: number
  weight: number // normalized jointly with all rows and the sink
  pool?: DepthPool // only on compressed global entries
}

export interface DepthSelection {
  layer: number // original selector, retained on Reuse
  positions: Vector // all complete group starts in increasing order
  scores: Vector // index scores in that same order
  candidates: Vector // L20 pool, group START positions, also used on Reindex
  selected: Vector // actually read group START positions
  keys: DepthMatrix // one per complete group, in positions order
  queries: DepthMatrix // index heads at selection time
  weights: Vector // index head weights
}

/** The current position's Full-layer source projection. A pending pair
 * has member logits, but no normalized record or projected index key yet. */
export interface DepthSource {
  start: number
  raw: Vector
  poolLogits: Vector | null
  pool: DepthPool | null
  normalized: Vector | null
  indexKey: Vector | null
  kv: Vector | null
}

export interface DepthAttention {
  qRank: Vector // normalized bottleneck
  qRaw: Vector // before RoPE
  q: Vector
  kvRaw: Vector // local, before RoPE
  kv: Vector // current local K = V
  rows: readonly DepthRow[] // ordered local window, then global
  localCount: number
  globalCount: number
  ratio: number
  pending: number // members awaiting a complete pair
  selection: DepthSelection | null
  source?: DepthSource // current write, only at a Full layer
  sinkScore: number
  sink: number // probability of a zero value
  context: Vector // sum of row.weight * row.kv
  unrotated: Vector // after inverse RoPE
  projection: Vector // attention branch sent into mHC
}

export interface DepthGate extends Gate {
  linear: Vector // 384 linear scores before sqrt(softplus)
}

export interface DepthLayer extends Layer {
  position: number
  input: Vector // equals previous output, before optional memory writes
  memory: DepthMemory | null
  attnHC: DepthHC
  attnInput: Vector // normalized read
  attention: DepthAttention
  afterAttention: Vector // equals attnHC.nextRead
  expertHC: DepthHC
  expertInput: Vector // normalized read
  gate: DepthGate
  contributions: DepthMatrix // 6 × 12, in gate.selected order, already weighted
  shared: Vector // shared expert's 12 contributions
  ffn: Vector // sum of all seven branches
  output: Vector // equals expertHC.nextRead
  blocked?: {expert:number;channel:number} // one post-SiLU value only
  muted: number | null // whole expert removed at THIS layer
}

export interface DepthExpert {
  id: number
  weight: number
  shared: boolean
  muted: boolean
  input: Vector
  w1: DepthMatrix // gate
  w3: DepthMatrix // up
  w2: DepthMatrix // down
  gate: Vector
  up: Vector
  clampedGate: Vector
  clampedUp: Vector
  silu: Vector // activation before any intervention
  effective: Vector // actually multiplied into the up branch
  blocked: number | null
  product: Vector
  weighted: Vector // multiply by routing weight before W2
  projected: Vector // unmuted W2 output
  output: Vector // zeros if muted
}

export interface DepthRun {
  source: 'mini'
  lang: Lang
  ids: Vector // evaluated prefix, no future IDs
  position: number
  token: number
  embedding: Vector
  layers: readonly DepthLayer[]
  hidden: Vector // RMS-normalized L39 output
  scale: number // hidden = scale * L39.output
  readout: DepthMatrix // 6 × 12 in original vocabulary order, no bias
  terms: DepthMatrix // terms[j][i] = readout[j][i] * hidden[i]
  logits: Vector
  choices: readonly Candidate[] // decreasing probability
  draw: Candidate
  temperature: number
  seed: number
  muted: DepthMute | null
}

export type DepthLinearOp = 'attnHC' | 'qA' | 'qB' | 'kv' | 'out' | 'expertHC'
  | 'engram' | 'globalKV' | 'pool' | 'indexK' | 'indexQ' | 'indexWeight'

export interface DepthLinear {
  op: DepthLinearOp
  row: number
  input: Vector
  weights: Vector
  terms: Vector
  sum: number
  scale: number
  gain: number
  bias: number
  linear: number // sum × scale × gain + bias
  activation: 'identity' | 'rope' | 'next' | 'post' | 'sinkhorn'
  rotation: null | {
    position: number
    pair: number // index among the original 32 rotary frequencies
    otherRow: number
    other: number // paired linear value before rotation
    cos: number
    sin: number // sin of the positive angle, before the pair-dependent sign
    ownTerm: number
    otherTerm: number // includes the sign
  }
  output: number // exact activation from the current forward trace
}
