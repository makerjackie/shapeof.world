import type { Lang } from '../contract'
import type { createMini } from './model'

/** Navigation and public types. Graphs are built on demand in network.ts. */
export const networkOps = [
  'embedding', 'memory',
  'encQ', 'encK', 'encV', 'encScore', 'encAttention', 'encoder',
  'decQ', 'decK', 'decV', 'globalK', 'globalV', 'decScore', 'decAttention', 'decoder',
  'router', 'expert', 'mix', 'head', 'sample',
] as const

export type NetworkOp = (typeof networkOps)[number]

export interface NetworkRequest {
  run: ReturnType<ReturnType<typeof createMini>['run']>
  lang: Lang
  position: number // zero-based absolute query position, including preceding image slots
  imageCount: number
  op: NetworkOp
  channel?: number // 0..11, output coordinate for a weighted attention sum
  expert?: number // 0..7 for a selected expert, 8 for the shared expert
  keyPosition?: number // zero-based absolute position of the K/V row to inspect
  branch?: 'local' | 'global' // selects the key bank in decScore
  temperature?: number
  seed?: number
  manual?: number // selected token ID, not its rank
}

export interface NetworkColumn {
  id: string // stable identifier, unique within a frame
  tag: string // short, language-independent label, <=7 characters
  values: readonly number[]
  unit: 'id' | 'value' | 'score' | 'weight' | 'probability' | 'logit' | 'parameter'
  ids?: readonly number[] // token IDs, expert IDs or zero-based positions, as applicable
  labels?: readonly string[]
  active?: readonly boolean[] // absent means all active
}

export interface NetworkEdge {
  from: number // source column
  to: number // destination column
  i: number // source node in columns[from]
  j: number // destination node in columns[to]
  kind: 'fixed' | 'fitted' | 'scale' | 'residual' | 'activation' | 'product' | 'selector'
  weight: number // multiplying coefficient. For selector/activation use term, not x * weight.
  term: number // signed contribution, or the result of a selection/nonlinearity
}

export interface NetworkFrame {
  source: 'mini'
  op: NetworkOp
  position: number
  layer: 0 | 1 | null // miniature layer numbers only
  columns: readonly NetworkColumn[]
  edges: readonly NetworkEdge[]
  facts: Readonly<Record<string, number>>
  experts: readonly number[] // selected IDs in rank order, then 8 (shared)
  params: {
    fixed: number // distinct fixed coefficients read by this operation
    fitted: number // distinct fitted coefficients read by this operation
    available: number // coefficients in the corresponding bank, not activation count
  }
}
