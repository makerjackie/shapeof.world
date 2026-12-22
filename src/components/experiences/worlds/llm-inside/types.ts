import type {ExperienceControls} from "~/components/ExperienceShell"

export type LlmLocale = "zh" | "en"

export type LlmStageTab = "poem" | "temp" | "tokenize" | "dot" | "coref" | "calibrate"

export type LlmViewMode = "2d" | "3d"

export interface LlmTokenCandidate {
  id: number
  tok: string
  p: number
  logit?: number
}

export interface LlmPoemStep {
  index: number
  prefix: string
  prefixTokens: string[]
  targetToken: string
  targetId: number
  targetProb: number
  targetRank: number
  entropyBits: number
  top10: LlmTokenCandidate[]
  /** 最后一个隐藏向量与词表行的真实点乘验算误差 */
  dotCheckError?: number
}

export interface LlmPoemTrace {
  prompt: string
  promptTokens: string[]
  fullLine: string
  shuangId: number
  shuangProb: number
  shuangRank: number
  entropyBits: number
  top10: LlmTokenCandidate[]
  greedy20: string
  greedy20Tokens: string[]
  greedy20Probs: number[]
  /** 按字逐步验算（从半句开始演示，同时记录前序未命中说明） */
  steps: LlmPoemStep[]
  /** 点乘核对：embed_tokens 与 lm_head 是否同一块存储 */
  dotProductProof: {
    prompt: string
    tiedStorage: boolean
    embedShape: [number, number]
    lmHeadShape: [number, number]
    maxAbsDlogitFullVocab: number
    maxAbsDlogitTop50: number
    maxAbsDlogitTop50Fp16: number
    /** top10 演示用归一化分数（真实 logits 截断或由 p 还原的相对 logit） */
    relativeLogits: number[]
  }
}

export interface LlmTokenizeExample {
  id: string
  label: string
  labelEn: string
  text: string
  qwenTokens: string[]
  qwenIds: number[]
  gpt2Tokens: string[]
  gpt2Ids: number[]
  ratioGpt2OverQwen: number
  note: string
  noteEn: string
  kind: "poem" | "sentence" | "rare" | "number"
}

export interface LlmTokenizationData {
  qwenVocab: number
  gpt2Vocab: number
  examples: LlmTokenizeExample[]
  rareChars: Array<{
    char: string
    qwenTokens: string[]
    qwenIds: number[]
    gpt2Tokens: string[]
    gpt2Ids: number[]
    note?: string
  }>
}

export interface LlmHeadImpact {
  head: string
  layer: number
  headIdx: number
  top1Tok: string
  top1Prob: number
  targetProb: number
  deltaTargetProb: number
  changedTop1: boolean
  top5: LlmTokenCandidate[]
}

export interface LlmCumulativeAblationStep {
  removedHeads: string[]
  top1Tok: string
  top1Prob: number
  targetProb: number
  top5: LlmTokenCandidate[]
}

export interface LlmAttentionHighlightHead {
  head: string
  layer: number
  headIdx: number
  weightOnReferent: number
  note: string
  noteEn: string
}

export interface LlmCorefAblationData {
  prompt: string
  promptTokens: string[]
  referentToken: string
  referentLabel: string
  referentLabelEn: string
  baseTop1: string
  baseTop1Prob: number
  baseTop5: LlmTokenCandidate[]
  /** 单头因果关断结果（如 L22H2: 李 0.631 -> 0.123, 变 她） */
  causalHeads: LlmHeadImpact[]
  /** 真实记录中的连关多头序列（不插值） */
  cumulativeSteps: LlmCumulativeAblationStep[]
  /** 按注意力权重最集中的头（与因果关断头分开展示，严禁混为一谈） */
  highlightHeads: LlmAttentionHighlightHead[]
  /** 诗句单头关断特例（L2H5: 霜 0.998 -> 0.234），仅作诗句例子，不说成通则 */
  poemSpecialCase: {
    prompt: string
    head: string
    baseTop1: string
    baseProb: number
    ablatedTop1: string
    ablatedProb: number
    targetProbAfter: number
    note: string
    noteEn: string
  }
  /** 句子里哪些头最亮（仅注意力权重，不代表因果） */
  warningZh: string
  warningEn: string
  /** 可选额外故事例句（来自 s2b_ablation_story.json） */
  extraStories: Array<{
    prompt: string
    baseTop1: string
    baseTop1Prob: number
    nChangedTop1: number
    l2h5Alone?: {top1Tok: string; top1Prob: number; baseProbAfter?: number}
  }>
}

export type LlmCalibrationKind = "famous" | "obscure-true" | "fabricated" | "confident-wrong"

export interface LlmCalibrationCase {
  id: string
  kind: LlmCalibrationKind
  badgeZh: string
  badgeEn: string
  /** 示范框架（基础模型必须显式展示框架并计入词元数） */
  frame: string
  frameTokens: number
  query: string
  fullPrompt: string
  promptTokens: number
  expectedNoteZh: string
  expectedNoteEn: string
  entropyBits: number
  top1: LlmTokenCandidate
  top10: LlmTokenCandidate[]
  /** 无框架裸问对比（如“中国的首都是” -> ____ 0.461） */
  barePrompt?: string
  bareTop1?: LlmTokenCandidate
  bareEntropyBits?: number
}

export interface LlmTemperaturePoint {
  T: number
  probs: number[]
  entropyBits: number
  top1Tok: string
  top1Prob: number
}

export interface LlmTemperatureSample {
  T: number
  seed: number
  text: string
  ids?: number[]
  note?: string
}

export interface LlmTemperatureGrid {
  prompt: string
  tokens: string[]
  /** 原始 logits（对应 tokens 顺序，在 T=1 处校准） */
  logits: number[]
  /** 32 个预先计算并加密 <=0.3 区间的温度点 */
  points: LlmTemperaturePoint[]
  /** 真实运行记录中的同种子不同温度续写样本 */
  samples: LlmTemperatureSample[]
  seeds: number[]
  /** 同一提示词连续插值最坏 top1 误差（实测 <= 0.04） */
  maxInterpErrTop1: number
}

export interface LlmWeightMatrixSummary {
  group: string
  labelZh: string
  labelEn: string
  shape: string
  count: number
  params: number
  bf16Bytes: number
  sharePct: number
}

export interface LlmDeviceBenchmark {
  id: string
  labelZh: string
  labelEn: string
  kind: "measured" | "calculated"
  bandwidthGBs: number
  peakTflopsBf16: number
  prefillTokS?: number
  decodeTokS?: number
  noteZh: string
  noteEn: string
}

export interface LlmGpuHardwareData {
  modelName: string
  params: number
  layers: number
  hiddenSize: number
  intermediateSize: number
  numAttentionHeads: number
  numKeyValueHeads: number
  headDim: number
  vocabSize: number
  tiedEmbeddings: boolean
  embeddingParams: number
  oneLayerParams: number
  bf16Bytes: number
  bf16MB: number
  fp32MB: number
  int4MB: number
  weightGroups: LlmWeightMatrixSummary[]
  /** 每层关键形状（真实 Qwen2.5-0.5B 配置） */
  shapes: {
    embed: [number, number]
    qProj: [number, number]
    kProj: [number, number]
    vProj: [number, number]
    oProj: [number, number]
    ffnGate: [number, number]
    ffnUp: [number, number]
    ffnDown: [number, number]
  }
  localMeasured: {
    machine: string
    torch: string
    cpuFp32PrefillTokS: number
    cpuFp32DecodeTokS: number
    cpuBf16DecodeTokS: number
    mpsFp32DecodeTokS: number
    mpsFp32PrefillTokS: number
    peakRssMB: number
  }
  /** 显卡预设：本机为实测，数据中心卡一律标明按公开参数计算 */
  devices: LlmDeviceBenchmark[]
}

export interface LlmMeta {
  modelName: string
  license: string
  source: string
  runEnv: string
  precomputed: true
  dataBytesNote: string
  sourcesCount: number
  noteZh: string
  noteEn: string
}

export interface LlmInsideDataBundle {
  meta: LlmMeta
  poem: LlmPoemTrace
  tokenization: LlmTokenizationData
  corefAblation: LlmCorefAblationData
  calibration: LlmCalibrationCase[]
  temperatureGrid: LlmTemperatureGrid
  gpuHardware: LlmGpuHardwareData
}

export interface LlmShareState {
  tab: LlmStageTab
  view: LlmViewMode
  temperature: number
  seed: number
  ablatedHeads: string[]
  calId: string
  tokId: string
  gpuMode: "decode" | "prefill"
  gpuDeviceId: string
  tourOpen: boolean
}

export interface LlmInsideProps {
  controls: ExperienceControls
}

export interface ProbabilityStageProps {
  data: LlmInsideDataBundle
  locale: LlmLocale
  state: LlmShareState
  onStateChange: (patch: Partial<LlmShareState>) => void
  onOpen3D?: () => void
  canShow3D?: boolean
}

export interface GpuBandwidthSceneProps {
  hardware: LlmGpuHardwareData
  locale: LlmLocale
  mode: "decode" | "prefill"
  deviceId: string
  onModeChange: (mode: "decode" | "prefill") => void
  onDeviceChange: (deviceId: string) => void
  compact?: boolean
}
