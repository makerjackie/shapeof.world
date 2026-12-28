import type { LeaderGap } from './margin'
import type { Panorama } from './mini/panorama'
import type { DrawFrame } from './signal/plot'
import type { NetworkFrame } from './mini/network-types'

/** Integration contract. Positions and layers are zero-based. All spans are half-open. */
export type Lang = 'zh' | 'en'
export type Source = 'architecture' | 'verified' | 'mini' | 'illustration'
export type Stage = 'tokens' | 'context' | 'vision' | 'ced' | 'sparse' | 'moe' | 'engram' | 'sample' | 'machine' | 'board' | 'flow' | 'neurons'
export interface TraceRecord {
  order: number
  input: string // stable public sample key, never local pixels, filenames or private text
  position: number
  layer: number | null
  stage: Stage
  source: Source
  operation: string
  values: readonly number[]
  unit: string
  scope: string // approximation and/or scope of evidence
}
export interface Example {
  text: string
  ids: readonly number[]
  offsets: readonly (readonly [number, number])[]
  pieces: readonly string[] // visible substrings including original spaces
}
export interface ImageGrid {
  width: number // resized pixels
  height: number
  h: number // merged grid height
  w: number
  count: number // including boundary and separator slots
}
export interface Layer {
  id: number
  kind: 'Local' | 'Full' | 'Reindex' | 'Reuse'
  kv: number | null
  index: number | null
  engram: boolean
}
export interface Candidate { id: number; text: string; logit: number; p: number }
export interface Gate { scores: readonly number[]; bias: readonly number[]; selected: readonly number[]; weights: readonly number[] } // weights in selection order
export interface MiniInput {
  lang: Lang
  ids: readonly number[]
  image?: readonly number[] // one normalized scalar per image sequence slot
  key: string
}
export interface MiniStep {
  embedding: readonly number[]
  hidden: readonly number[]
  attention: readonly number[]
  gate: Gate
  ngram: readonly number[]
  memoryGate: number
  logits: readonly number[]
}
export interface MiniRun {
  steps: readonly MiniStep[] // image slots then text
  reused: number
  trace: readonly TraceRecord[]
}
export interface MachineModule {
  tag: string
  from: readonly number[]
  kind: string
}
/** Rendering subset of the independent 40-layer, 12-coordinate text experiment.
 * All values are from that run. Positions count only text tokens. */
export interface DepthGraph {
  view: 1 | 2 | 3 // full 40-layer path / selected layer / readout
  outputs: readonly (readonly number[])[] // L0…L39, twelve actual coordinates
  differences?: readonly (readonly number[])[] // after minus before, one vector per layer
  cut: number // -1 for intact or 0…39 for the muted layer
  muted: number // -1 or 0…384 at cut
  input: readonly number[] // selected layer
  afterAttention: readonly number[]
  expertInput: readonly number[]
  branches: readonly { id:number; weight:number; contribution:readonly number[] }[] // 6 + shared 384
  expert: number // selected ID at this layer
  hidden: readonly number[] // final RMS readout
  head: readonly { candidate:Candidate; terms:readonly number[] }[] // vocabulary order, no bias
  target: number // selected vocabulary ID
  comparison?: LeaderGap // optional change in two raw candidate scores
  channel: number // selected final coordinate 0…11
}
export interface Explore {
  depth?: DepthGraph
  signal?: DrawFrame
  entrance?: { router: NetworkFrame; mix: NetworkFrame }
  module: number
  modules: readonly MachineModule[]
  net?: NetworkFrame
  flow?: Panorama
  node: number // column × 1000 + node, -1 follows the data
  edge: number // -1 selects a leading contribution
}
export interface SceneProps {
  explore?: Explore
  stage: Stage
  lang: Lang
  layers: readonly Layer[]
  layer: number
  tokens: readonly { text: string; id: number }[] // text positions only
  selected: number // index in tokens
  attention: readonly number[] // same length as tokens
  hidden: readonly number[]
  embedding: readonly number[]
  // Only compare the shared token. The reference is another miniature forward pass.
  reference?: Pick<MiniStep, 'embedding' | 'hidden'>
  gate: Gate // 384-way worked example
  candidates: readonly Candidate[]
  choice: number | null // candidate id
  grid: ImageGrid | null
  picture: HTMLCanvasElement | null // already cropped
  imageStep: 0 | 1 | 2 // patches, merged, sequence
  length: number // sequence length in CED or folded context
  position: number // 0-based cursor (last prompt index in CED)
  target?: number
  hits: readonly number[] // sparse worked example, absolute positions
  ngram: readonly number[]
  focus: boolean // pull in on selection
  reduced: boolean
  reset: number
  memoryGate?: number
  buckets?: readonly number[]
  patch?: number // merged image cell in row-major order
  expert?: number
  replay?: number
  cached?: number
  encoderReplay?: number
  imageWeight?: number
  imageSlot?: number
  features?: readonly number[]
  onPick: (what: 'token' | 'layer' | 'expert' | 'patch' | 'slot' | 'position' | 'candidate' | 'module' | 'node' | 'edge', index: number) => void
}
