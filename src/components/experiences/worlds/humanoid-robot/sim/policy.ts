/**
 * The unitree_rl_gym G1 walking policy (deploy/pre_train/g1/motion.pt) written out in plain JS.
 *
 * Structure, from legged_gym/envs/g1/g1_config.py:92-100 and rsl_rl v1.0.2 ActorCriticRecurrent:
 * 47 inputs -> LSTM, 64 units, 1 layer -> Linear 64->32 -> ELU -> Linear 32->12.
 * PyTorch LSTM gate order i, f, g, o. The weights are the TorchScript module's float32 tensors,
 * unchanged (tools/export_g1_assets.py `policy_weights`). Arithmetic is float64; outputs are
 * rounded to float32 like the TorchScript module's. The LSTM state is the network's memory:
 * it carries over between calls and is cleared on reset.
 */
export const POLICY_SHAPE = { inputs: 47, lstm: 64, hidden: 32, outputs: 12 } as const

const { inputs: I, lstm: H, hidden: M, outputs: A } = POLICY_SHAPE
export const POLICY_FLOATS = 4 * H * I + 4 * H * H + 8 * H + M * H + M + A * M + A
export const POLICY_PARAMETERS = POLICY_FLOATS

const sigmoid = (x: number) => 1 / (1 + Math.exp(-x))

export class LstmPolicy {
  /** LSTM hidden state h (64), read by the see-through view. */
  readonly h = new Float64Array(H)
  /** LSTM cell state c (64). */
  readonly c = new Float64Array(H)
  /** The 32 ELU neurons after the LSTM. */
  readonly hidden = new Float64Array(M)
  /** The last 12 outputs (float32, unscaled: target offset / 0.25 rad). */
  readonly actions = new Float32Array(A)
  private readonly gates = new Float64Array(4 * H)
  private readonly w: Float32Array

  constructor(weights: Float32Array) {
    if (weights.length !== POLICY_FLOATS) throw new Error(`policy weights: ${weights.length} floats, expected ${POLICY_FLOATS}`)
    this.w = weights
  }

  static fromBuffer(buffer: ArrayBuffer | ArrayBufferView) {
    const bytes = buffer instanceof ArrayBuffer ? new Uint8Array(buffer) : new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength)
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    const floats = new Float32Array(bytes.byteLength / 4)
    for (let i = 0; i < floats.length; i++) floats[i] = view.getFloat32(4 * i, true) // little endian on any host
    return new LstmPolicy(floats)
  }

  reset() {
    this.h.fill(0)
    this.c.fill(0)
    this.hidden.fill(0)
    this.actions.fill(0)
  }

  /** One policy step: observation (47) in, actions (12) out. Updates h and c. */
  step(obs: ArrayLike<number>): Float32Array {
    const { w, gates, h, c, hidden, actions } = this
    const oWhh = 4 * H * I, oBih = oWhh + 4 * H * H, oBhh = oBih + 4 * H
    const oW0 = oBhh + 4 * H, oB0 = oW0 + M * H, oW2 = oB0 + M, oB2 = oW2 + A * M
    for (let r = 0; r < 4 * H; r++) {
      let s = w[oBih + r] + w[oBhh + r]
      for (let k = 0, row = r * I; k < I; k++) s += w[row + k] * obs[k]
      for (let k = 0, row = oWhh + r * H; k < H; k++) s += w[row + k] * h[k]
      gates[r] = s
    }
    for (let k = 0; k < H; k++) {
      const ig = sigmoid(gates[k]), fg = sigmoid(gates[H + k]), gg = Math.tanh(gates[2 * H + k]), og = sigmoid(gates[3 * H + k])
      c[k] = fg * c[k] + ig * gg
      h[k] = og * Math.tanh(c[k])
    }
    for (let r = 0; r < M; r++) {
      let s = w[oB0 + r]
      for (let k = 0, row = oW0 + r * H; k < H; k++) s += w[row + k] * h[k]
      hidden[r] = s > 0 ? s : Math.expm1(s) // ELU, alpha = 1
    }
    for (let r = 0; r < A; r++) {
      let s = w[oB2 + r]
      for (let k = 0, row = oW2 + r * M; k < M; k++) s += w[row + k] * hidden[k]
      actions[r] = s
    }
    return actions
  }
}
