import type {
  LlmCorefAblationData,
  LlmShareState,
  LlmStageTab,
  LlmTemperatureGrid,
  LlmTokenCandidate,
  LlmViewMode,
} from "./types"

const VALID_TABS: ReadonlySet<LlmStageTab> = new Set([
  "poem",
  "temp",
  "tokenize",
  "dot",
  "coref",
  "calibrate",
])

const VALID_VIEWS: ReadonlySet<LlmViewMode> = new Set(["2d", "3d"])

export const DEFAULT_SHARE_STATE: LlmShareState = {
  tab: "poem",
  view: "2d",
  temperature: 0.7,
  seed: 0,
  ablatedHeads: [],
  calId: "cn-capital",
  tokId: "poem-zh",
  gpuMode: "decode",
  gpuDeviceId: "local-cpu-fp32",
  tourOpen: false,
}

export function softmax(logits: number[], temperature: number): number[] {
  const n = logits.length
  if (n === 0) return []
  if (!Number.isFinite(temperature) || temperature <= 0) {
    let maxIdx = 0
    let maxVal = logits[0]
    for (let i = 1; i < n; i++) {
      if (logits[i] > maxVal) {
        maxVal = logits[i]
        maxIdx = i
      }
    }
    return logits.map((_, i) => (i === maxIdx ? 1 : 0))
  }

  let maxScaled = -Infinity
  const scaled = new Array<number>(n)
  for (let i = 0; i < n; i++) {
    const v = logits[i] / temperature
    scaled[i] = v
    if (v > maxScaled) maxScaled = v
  }

  let sum = 0
  const exps = new Array<number>(n)
  for (let i = 0; i < n; i++) {
    const e = Math.exp(scaled[i] - maxScaled)
    exps[i] = e
    sum += e
  }

  if (sum <= 0 || !Number.isFinite(sum)) {
    const u = 1 / n
    return new Array<number>(n).fill(u)
  }

  for (let i = 0; i < n; i++) {
    exps[i] /= sum
  }
  return exps
}

export function entropyBits(probs: number[]): number {
  let h = 0
  for (let i = 0; i < probs.length; i++) {
    const p = probs[i]
    if (p > 0) h -= p * Math.log2(p)
  }
  return h
}

export function interpolateTempDistribution(
  grid: LlmTemperatureGrid,
  T: number
): {probs: number[]; entropyBits: number; top1Tok: string; top1Prob: number} {
  const pts = grid.points
  if (pts.length === 0) {
    return {probs: [], entropyBits: 0, top1Tok: "", top1Prob: 0}
  }

  const minT = pts[0].T
  const maxT = pts[pts.length - 1].T
  const clampedT = Math.min(maxT, Math.max(minT, Number.isFinite(T) ? T : minT))

  let lo = 0
  let hi = pts.length - 1
  for (let i = 0; i < pts.length - 1; i++) {
    if (clampedT <= pts[i + 1].T) {
      lo = i
      hi = i + 1
      break
    }
  }

  const pLo = pts[lo]
  const pHi = pts[hi]
  let probs: number[]

  if (lo === hi || Math.abs(pHi.T - pLo.T) < 1e-12 || Math.abs(clampedT - pLo.T) < 1e-9) {
    probs = pLo.probs.slice()
  } else if (Math.abs(clampedT - pHi.T) < 1e-9) {
    probs = pHi.probs.slice()
  } else {
    const alpha = (clampedT - pLo.T) / (pHi.T - pLo.T)
    const len = pLo.probs.length
    probs = new Array<number>(len)
    let sum = 0
    for (let i = 0; i < len; i++) {
      const v = pLo.probs[i] + (pHi.probs[i] - pLo.probs[i]) * alpha
      probs[i] = v > 0 ? v : 0
      sum += probs[i]
    }
    if (sum > 0) {
      for (let i = 0; i < len; i++) probs[i] /= sum
    }
  }

  let topIdx = 0
  let topProb = probs[0] ?? 0
  for (let i = 1; i < probs.length; i++) {
    if (probs[i] > topProb) {
      topProb = probs[i]
      topIdx = i
    }
  }

  return {
    probs,
    entropyBits: entropyBits(probs),
    top1Tok: grid.tokens[topIdx] ?? "",
    top1Prob: topProb,
  }
}

export function seededRandom(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function sampleWithSeed(
  probs: number[],
  tokens: string[],
  seed: number
): {index: number; token: string; prob: number; roll: number} {
  const roll = seededRandom(seed)()
  const n = probs.length
  if (n === 0) return {index: 0, token: "", prob: 0, roll}

  let total = 0
  for (let i = 0; i < n; i++) total += Math.max(0, probs[i])
  const target = roll * (total > 0 ? total : 1)

  let acc = 0
  for (let i = 0; i < n; i++) {
    const p = Math.max(0, probs[i])
    acc += p
    if (target <= acc || i === n - 1) {
      return {
        index: i,
        token: tokens[i] ?? "",
        prob: total > 0 ? p / total : 0,
        roll,
      }
    }
  }
  const last = n - 1
  return {index: last, token: tokens[last] ?? "", prob: probs[last] ?? 0, roll}
}

export function computeDotProductLogits(hidden: number[], rows: number[][]): number[] {
  const out = new Array<number>(rows.length)
  for (let r = 0; r < rows.length; r++) {
    const row = rows[r]
    const len = Math.min(hidden.length, row.length)
    let sum = 0
    for (let i = 0; i < len; i++) {
      sum += hidden[i] * row[i]
    }
    out[r] = sum
  }
  return out
}

function sameHeadSet(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false
  const setA = new Set(a)
  for (const h of b) {
    if (!setA.has(h)) return false
  }
  return true
}

export function recomputeMultiHeadAblation(
  data: LlmCorefAblationData,
  ablatedHeads: string[]
): {
  top1Tok: string
  top1Prob: number
  targetProb: number
  top5: LlmTokenCandidate[]
  matchedExact: boolean
  noteZh: string
  noteEn: string
} {
  const unique = Array.from(new Set(ablatedHeads.map((h) => h.trim()).filter(Boolean)))

  if (unique.length === 0) {
    return {
      top1Tok: data.baseTop1,
      top1Prob: data.baseTop1Prob,
      targetProb: data.baseTop1Prob,
      top5: data.baseTop5,
      matchedExact: true,
      noteZh: "未关断任何注意力头，显示基准实测分布。",
      noteEn: "No heads muted; showing the exact baseline distribution.",
    }
  }

  if (unique.length === 1) {
    const single = data.causalHeads.find((h) => h.head === unique[0])
    if (single) {
      return {
        top1Tok: single.top1Tok,
        top1Prob: single.top1Prob,
        targetProb: single.targetProb,
        top5: single.top5,
        matchedExact: true,
        noteZh: `已按单头关断记录读取 ${single.head} 的实测结果（未插值）。`,
        noteEn: `Loaded exact single-head ablation output for ${single.head} (no interpolation).`,
      }
    }
  }

  const exactCum = data.cumulativeSteps.find((s) => sameHeadSet(s.removedHeads, unique))
  if (exactCum) {
    return {
      top1Tok: exactCum.top1Tok,
      top1Prob: exactCum.top1Prob,
      targetProb: exactCum.targetProb,
      top5: exactCum.top5,
      matchedExact: true,
      noteZh: `已命中预计算连关序列（${exactCum.removedHeads.join(" + ")}），直接读取实测分布（未插值）。`,
      noteEn: `Exact precomputed multi-head step (${exactCum.removedHeads.join(" + ")}); no interpolation used.`,
    }
  }

  // Fallback without fabricating numbers: pick the closest recorded subset/sequence by overlap
  const selectedSet = new Set(unique)
  let bestCum = data.cumulativeSteps[0]
  let bestScore = -Infinity
  for (const step of data.cumulativeSteps) {
    let overlap = 0
    for (const h of step.removedHeads) {
      if (selectedSet.has(h)) overlap++
    }
    const diff = step.removedHeads.length + unique.length - 2 * overlap
    const score = overlap * 10 - diff
    if (score > bestScore) {
      bestScore = score
      bestCum = step
    }
  }

  if (bestCum && bestScore > -10) {
    return {
      top1Tok: bestCum.top1Tok,
      top1Prob: bestCum.top1Prob,
      targetProb: bestCum.targetProb,
      top5: bestCum.top5,
      matchedExact: false,
      noteZh: `当前组合（${unique.join(" + ")}）无独立预计算记录，未做插值估算；暂显示最接近的实测组合（${bestCum.removedHeads.join(" + ")}）。`,
      noteEn: `No precomputed record exists for (${unique.join(" + ")}); showing nearest recorded set (${bestCum.removedHeads.join(" + ")}) without interpolation.`,
    }
  }

  return {
    top1Tok: data.baseTop1,
    top1Prob: data.baseTop1Prob,
    targetProb: data.baseTop1Prob,
    top5: data.baseTop5,
    matchedExact: false,
    noteZh: `当前组合（${unique.join(" + ")}）无预计算记录，未做插值估算；暂保留基准实测分布。`,
    noteEn: `No precomputed record exists for (${unique.join(" + ")}); keeping exact baseline distribution without interpolation.`,
  }
}

function toBase64Url(input: string): string {
  if (typeof btoa === "function") {
    const bytes = new TextEncoder().encode(input)
    let bin = ""
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i])
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "")
  }
  return encodeURIComponent(input)
}

function fromBase64Url(input: string): string | null {
  try {
    if (typeof atob === "function") {
      const padded = input.replace(/-/g, "+").replace(/_/g, "/")
      const padLen = (4 - (padded.length % 4)) % 4
      const bin = atob(padded + "=".repeat(padLen))
      const bytes = new Uint8Array(bin.length)
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
      return new TextDecoder().decode(bytes)
    }
    return decodeURIComponent(input)
  } catch {
    return null
  }
}

export function encodeShareState(state: LlmShareState): string {
  const compact = {
    t: state.tab,
    v: state.view,
    T: Number(state.temperature.toFixed(2)),
    s: Math.trunc(state.seed),
    a: state.ablatedHeads,
    c: state.calId,
    k: state.tokId,
    gm: state.gpuMode,
    gd: state.gpuDeviceId,
    o: state.tourOpen ? 1 : 0,
  }
  return toBase64Url(JSON.stringify(compact))
}

export function decodeShareState(
  raw: string | null | undefined,
  fallback: LlmShareState
): LlmShareState {
  if (!raw) return {...fallback, ablatedHeads: [...fallback.ablatedHeads]}
  const decoded = fromBase64Url(raw.trim())
  if (!decoded) return {...fallback, ablatedHeads: [...fallback.ablatedHeads]}
  try {
    const p = JSON.parse(decoded) as Record<string, unknown>
    const tab = typeof p.t === "string" && VALID_TABS.has(p.t as LlmStageTab) ? (p.t as LlmStageTab) : fallback.tab
    const view = typeof p.v === "string" && VALID_VIEWS.has(p.v as LlmViewMode) ? (p.v as LlmViewMode) : fallback.view
    const temp = typeof p.T === "number" && Number.isFinite(p.T) ? Math.min(2, Math.max(0, p.T)) : fallback.temperature
    const seed = typeof p.s === "number" && Number.isFinite(p.s) ? Math.trunc(p.s) : fallback.seed
    const ablatedHeads = Array.isArray(p.a)
      ? p.a.filter((x): x is string => typeof x === "string" && /^L\d+H\d+$/.test(x))
      : [...fallback.ablatedHeads]
    const calId = typeof p.c === "string" && p.c.length > 0 ? p.c : fallback.calId
    const tokId = typeof p.k === "string" && p.k.length > 0 ? p.k : fallback.tokId
    const gpuMode = p.gm === "prefill" || p.gm === "decode" ? p.gm : fallback.gpuMode
    const gpuDeviceId = typeof p.gd === "string" && p.gd.length > 0 ? p.gd : fallback.gpuDeviceId
    const tourOpen = p.o === 1 ? true : p.o === 0 ? false : fallback.tourOpen
    return {
      tab,
      view,
      temperature: temp,
      seed,
      ablatedHeads,
      calId,
      tokId,
      gpuMode,
      gpuDeviceId,
      tourOpen,
    }
  } catch {
    return {...fallback, ablatedHeads: [...fallback.ablatedHeads]}
  }
}
