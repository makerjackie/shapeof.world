import { text as t } from './manifest'

/**
 * Deterministic dimensions and mathematical examples, using JS doubles.
 * Inputs to activations, rotations and channel mixing are supplied by the UI.
 * No learned vectors, FP quantization or model run is implied.
 */

function integer(value: number, min: number, max: number, name: string) {
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new RangeError(name + ' must be an integer in [' + min + ', ' + max + ']')
  }
}

function coordinates(layer: number, position: number) {
  integer(layer, 0, t.num_hidden_layers - 1, 'layer')
  integer(position, 0, t.max_position_embeddings - 1, 'position')
}

function finite(value: number) {
  if (!Number.isFinite(value)) throw new RangeError('Expected finite inputs')
}

const pairs = t.qk_rope_head_dim / 2
const scale = t.rope_scaling
const boundary = (beta: number) =>
  pairs * Math.log(scale.original_max_position_embeddings / (2 * Math.PI * beta)) /
    Math.log(t.compress_rope_theta)
const lo = Math.max(0, Math.floor(boundary(scale.beta_fast)))
const hi = Math.min(t.qk_rope_head_dim - 1, Math.ceil(boundary(scale.beta_slow)))

/**
 * model.py 369–406, 681–699. Pair 0 is the start of the 64-channel rotary tail.
 * theta is the frequency base, not the angle. Radians are unwrapped.
 */
export function rotation(layer: number, position: number, pair: number, x = 1, y = 0) {
  coordinates(layer, position)
  integer(pair, 0, pairs - 1, 'pair')
  finite(x)
  finite(y)
  const yarn = t.compress_ratios[layer] > 0
  const theta = yarn ? t.compress_rope_theta : t.rope_theta
  const rate = 1 / theta ** (pair / pairs)
  const ramp = yarn ? Math.min(1, Math.max(0, (pair - lo) / Math.max(hi - lo, 1e-3))) : 0
  const angularFrequency = rate * (1 - ramp) + rate / scale.factor * ramp
  const radians = position * angularFrequency
  const cos = Math.cos(radians)
  const sin = Math.sin(radians)
  return { theta, angularFrequency, radians, cos, sin, u: x * cos - y * sin, v: x * sin + y * cos }
}

// Main and index cache formats from report §2.4.4 and model.py 544–547, 759–762.
const bytesPerPair = t.head_dim / 2 + t.head_dim / 16 + t.index_head_dim / 2 + t.index_head_dim / 32

/**
 * model.py 409–426, 562–611. Counts include the current position.
 * 'groups' counts complete records in the visible global bank. 'global' caps
 * this layer's selections. No position identities or attention weights are inferred.
 * 'globalBytes' counts one sequence across ALL global producers, independent of layer.
 */
export function locality(layer: number, position: number) {
  coordinates(layer, position)
  const read = position + 1
  const left = Math.max(0, read - t.sliding_window)
  const slot = position % t.sliding_window
  const local = read - left
  const ratio = t.compress_ratios[layer]
  const groups = ratio ? Math.floor(read / ratio) : 0
  const pending = ratio ? read % ratio : 0
  const lastStart = groups ? (groups - 1) * ratio : -1
  const global = Math.min(groups, t.index_topk)
  // The newest visible block is always included, even when it is incomplete.
  const width = t.candidate_block_size
  const candidatePositions = layer < t.candidate_source_layer_id ? 0 :
    Math.min(groups, (t.candidate_topk_blocks - 1) * width + (groups - 1) % width + 1)
  const records = t.kv_source_layer_ids.reduce((sum, id) => sum + Math.floor(read / t.compress_ratios[id]), 0)
  const globalBytes = records * bytesPerPair
  return { read, left, slot, local, ratio, groups, global, pending, lastStart, candidatePositions, globalBytes }
}

function sigmoid(x: number) {
  const exp = Math.exp(-Math.abs(x))
  return x >= 0 ? 1 / (1 + exp) : exp / (1 + exp)
}
const softplus = (x: number) => x > 20 ? x : Math.max(x, 0) + Math.log1p(Math.exp(-Math.abs(x)))

// vision.py 119 calls GELU with the default Gaussian CDF. The central series
// uses successive terms x, x³/3, x⁵/(3·5), … multiplied by the Gaussian density.
// For the tails use the continued fraction for the normal Mills ratio, so a
// small negative input probability survives even when 1 - CDF(|x|) rounds to 0.
function gaussianCdf(x: number) {
  const a = Math.abs(x)
  const density = Math.exp(-a * a / 2) / Math.sqrt(2 * Math.PI)
  if (a < 3) {
    let term = x
    let sum = term
    for (let j = 3; j < 129; j += 2) {
      term *= x * x / j
      const next = sum + term
      if (next === sum) break
      sum = next
    }
    return 0.5 + density * sum
  }
  let remainder = 0
  for (let j = 64; j > 0; j--) remainder = j / (a + remainder)
  const tail = density / (a + remainder)
  return x < 0 ? tail : 1 - tail
}

export type Activation = 'silu' | 'sigmoid' | 'relu' | 'softplus' | 'gelu' | 'swiglu' | 'route'

/** model.py 555–558, 813–829, 843–853. 'route' returns the raw score, before
 * adding selection bias or normalizing. For SwiGLU x is the gate and v is the up branch. */
export function activate(kind: Activation, x: number, v = 1): number {
  finite(x)
  finite(v)
  switch (kind) {
    case 'silu': return x * sigmoid(x)
    case 'sigmoid': return sigmoid(x)
    case 'relu': return Math.max(0, x)
    case 'softplus': return softplus(x)
    case 'gelu': return x * gaussianCdf(x)
    case 'route': return Math.sqrt(softplus(x))
    case 'swiglu': {
      const cap = t.swiglu_limit
      const gate = Math.min(x, cap)
      return gate * sigmoid(gate) * Math.min(cap, Math.max(-cap, v))
    }
    default: throw new RangeError('Unknown activation')
  }
}

/** model.py 281–293, vision.py 24–34. The displayed denominator includes ε.
 * Gain defaults to ones for the example. The vision norm uses ε = 1e-6. */
export function rmsNorm(input: readonly number[], gain?: readonly number[], epsilon: number = t.rms_norm_eps) {
  if (!input.length || (gain && gain.length !== input.length) || !Number.isFinite(epsilon) || epsilon <= 0) {
    throw new RangeError('Expected a nonempty vector, matching gains and positive epsilon')
  }
  let largest = 0
  for (const x of input) {
    finite(x)
    largest = Math.max(largest, Math.abs(x))
  }
  if (gain) for (const g of gain) finite(g)
  // Rescale to avoid overflow when squaring large values.
  let sum = 0
  if (largest) for (const x of input) sum += (x / largest) ** 2
  const rms = Math.hypot(largest * Math.sqrt(sum / input.length), Math.sqrt(epsilon))
  const output = input.map((x, i) => x / rms * (gain?.[i] ?? 1))
  return { rms, output }
}

/** kernel.py 430–460. Supply 16 synthetic logits AFTER the mHC scale and bias.
 * Row i mixes into column j. Pass 1…20 rounds to inspect intermediate steps. */
export function sinkhorn(scores: readonly number[], rounds: number = t.hc_sinkhorn_iters) {
  const n = t.hc_mult
  const eps = t.hc_eps
  if (scores.length !== n * n) throw new RangeError('Expected a row-major 4 × 4 score matrix')
  integer(rounds, 1, t.hc_sinkhorn_iters, 'rounds')
  for (const x of scores) finite(x)
  const matrix = [...scores]
  const sum = (start: number, stride: number) => {
    let total = 0
    for (let i = 0; i < n; i++) total += matrix[start + i * stride]
    return total
  }
  const normalize = (start: number, stride: number) => {
    const denominator = sum(start, stride) + eps
    for (let i = 0; i < n; i++) matrix[start + i * stride] /= denominator
  }
  // Round one uses row softmax THEN adds ε to every entry, then normalizes columns.
  for (let i = 0; i < n; i++) {
    const start = i * n
    const max = Math.max(...scores.slice(start, start + n))
    for (let j = start; j < start + n; j++) matrix[j] = Math.exp(scores[j] - max)
    const denominator = sum(start, 1)
    for (let j = start; j < start + n; j++) matrix[j] = matrix[j] / denominator + eps
  }
  for (let turn = 0; turn < rounds; turn++) {
    if (turn > 0) for (let i = 0; i < n; i++) normalize(i * n, 1)
    for (let j = 0; j < n; j++) normalize(j, n)
  }
  const rows = Array.from({ length: n }, (_, i) => sum(i * n, 1))
  const cols = Array.from({ length: n }, (_, j) => sum(j, n))
  return { matrix, rows, cols }
}
