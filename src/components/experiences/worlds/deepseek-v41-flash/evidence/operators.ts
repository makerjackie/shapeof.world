import { attentionOps } from './operator-attention'
import { functionOps } from './operator-functions'
import { inputOps } from './operator-input'
import { outputOps } from './operator-output'

/** One position unless a sequence or patch count is shown. English follows Chinese. */
export type Pair = readonly [string, string]

export interface OperatorSpec {
  name: Pair
  purpose: Pair
  input: string
  output: string
  formula: string
  detail: Pair
  source: string
}

export type OperatorId =
  | 'tokenize' | 'embed' | 'patch' | 'vit' | 'visionRope' | 'visionMlp' | 'align' | 'merge'
  | 'fork' | 'ced' | 'engramHash' | 'engram' | 'mhc' | 'rms' | 'query' | 'kv' | 'rope' | 'yarn'
  | 'window' | 'compress' | 'global' | 'index' | 'candidate' | 'reuse' | 'attend' | 'sink' | 'out'
  | 'route' | 'expert' | 'swiglu' | 'sum' | 'collapse' | 'head' | 'sample' | 'draft' | 'verify'
  | 'silu' | 'sigmoid' | 'gelu' | 'softplus' | 'relu' | 'softmax' | 'sinkhorn' | 'precision' | 'weightPrecision'

/** This describes the pinned model. No computed activations or teaching data. */
export const operators: Record<OperatorId, OperatorSpec> = {
  ...inputOps,
  ...attentionOps,
  ...outputOps,
  ...functionOps,
}
