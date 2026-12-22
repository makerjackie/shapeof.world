import {existsSync, readFileSync, statSync} from "node:fs"
import {resolve} from "node:path"
import {describe, expect, it} from "vitest"
import {LLM_DATA} from "./data"
import {
  DEFAULT_SHARE_STATE,
  decodeShareState,
  encodeShareState,
  interpolateTempDistribution,
  recomputeMultiHeadAblation,
  sampleWithSeed,
} from "./modelMath"
import type {LlmShareState} from "./types"

const WORLD_DIR = resolve(process.cwd(), "src/components/experiences/worlds/llm-inside")
const DATA_JSON = resolve(WORLD_DIR, "data/llmData.json")
const CATALOG_FILE = resolve(process.cwd(), "src/data/worlds/catalog/ai-ml/llm-inside.ts")

const NEGATION_RE =
  /(不讲|不说|不谈|不是|并非|不要说|不等于|而非|没有|避免|严禁|禁用|禁止|去掉|删掉|不叫|别说|doesn.?t|don.?t|not\s+|never\s+|without\s+|no\s+)/i

function findAnthropomorphicHits(content: string): string[] {
  const hits: string[] = []
  const lines = content.split(/\r?\n/)
  const pattern = /(理解|思考|知道|\bunderstand(?:s|ing)?\b|\bthink(?:s|ing)?\b|\bknow(?:s|ledge)?\b)/gi
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    let m: RegExpExecArray | null
    pattern.lastIndex = 0
    while ((m = pattern.exec(line)) !== null) {
      const start = Math.max(0, m.index - 18)
      const end = Math.min(line.length, m.index + m[0].length + 12)
      const ctx = line.slice(start, end)
      // Allow explicit negations / disclaimers such as 不讲“理解” or not understanding
      const prefix = line.slice(Math.max(0, m.index - 12), m.index)
      if (NEGATION_RE.test(prefix)) continue
      // Allow "knowing/knowledge" inside technical identifiers? Skip code identifiers like unknown
      if (/^know/i.test(m[0]) && m.index > 0 && /[a-z]/i.test(line[m.index - 1])) continue
      hits.push(`L${i + 1}: ${ctx.trim()}`)
    }
  }
  return hits
}

describe("llm-inside real Qwen2.5-0.5B remake data contract", () => {
  it("keeps data/llmData.json strictly under 500 KB", () => {
    expect(existsSync(DATA_JSON)).toBe(true)
    const size = statSync(DATA_JSON).size
    expect(size).toBeGreaterThan(1024)
    expect(size).toBeLessThan(500 * 1024)
  })

  it("starts the poem from the half-line with shuang ~0.998 and tied embedding proof", () => {
    const {poem} = LLM_DATA
    expect(poem.prompt).toContain("床前明月光")
    expect(poem.prompt).toContain("疑是地上")
    expect(poem.shuangProb).toBeCloseTo(0.998, 2)
    expect(poem.dotProductProof.tiedStorage).toBe(true)
    expect(poem.dotProductProof.embedShape).toEqual(poem.dotProductProof.lmHeadShape)
    expect(poem.dotProductProof.maxAbsDlogitFullVocab).toBeLessThan(1e-3)
  })

  it("includes Qwen vs GPT-2 tokenization, rare char 鲶, and number 100 -> 1|0|0", () => {
    const {tokenization} = LLM_DATA
    expect(tokenization.qwenVocab).toBeGreaterThan(tokenization.gpt2Vocab)
    expect(tokenization.examples.length).toBeGreaterThanOrEqual(3)

    const hasPoem = tokenization.examples.some((ex) => ex.kind === "poem" || ex.text.includes("床前明月光"))
    expect(hasPoem).toBe(true)

    const hasNian =
      tokenization.rareChars.some((r) => r.char.includes("鲶")) ||
      tokenization.examples.some((ex) => ex.text.includes("鲶"))
    expect(hasNian).toBe(true)

    const numEx = tokenization.examples.find((ex) => ex.text.includes("100"))
    expect(numEx).toBeTruthy()
    expect(numEx!.qwenTokens.join("|")).toContain("1|0|0")
  })

  it("separates causal ablation heads (L22H2: 李 ~0.631 -> ~0.123, 她) from attention highlight heads", () => {
    const {corefAblation} = LLM_DATA
    expect(corefAblation.prompt).toContain("李阿姨")
    expect(corefAblation.baseTop1).toContain("李")
    expect(corefAblation.baseTop1Prob).toBeCloseTo(0.631, 2)

    const l22h2 = corefAblation.causalHeads.find((h) => h.head === "L22H2")
    expect(l22h2).toBeTruthy()
    expect(l22h2!.targetProb).toBeCloseTo(0.123, 2)
    expect(l22h2!.top1Tok).toContain("她")
    expect(l22h2!.changedTop1).toBe(true)

    const recomputed = recomputeMultiHeadAblation(corefAblation, ["L22H2"])
    expect(recomputed.targetProb).toBeCloseTo(0.123, 2)
    expect(recomputed.top1Tok).toContain("她")

    expect(corefAblation.highlightHeads.length).toBeGreaterThan(0)
    const causalSet = new Set(corefAblation.causalHeads.filter((h) => h.changedTop1 || Math.abs(h.deltaTargetProb) > 0.1).map((h) => h.head))
    for (const hi of corefAblation.highlightHeads) {
      expect(causalSet.has(hi.head)).toBe(false)
    }
  })

  it("contains all four calibration groups including Kazakhstan and confident-wrong Australia", () => {
    const {calibration} = LLM_DATA
    expect(calibration.length).toBeGreaterThanOrEqual(4)
    const kinds = new Set(calibration.map((c) => c.kind))
    expect(kinds.has("famous")).toBe(true)
    expect(kinds.has("obscure-true")).toBe(true)
    expect(kinds.has("fabricated")).toBe(true)
    expect(kinds.has("confident-wrong")).toBe(true)

    const hasKazakhstan = calibration.some((c) => c.kind === "obscure-true" && c.fullPrompt.includes("哈萨克斯坦"))
    expect(hasKazakhstan).toBe(true)

    const aus = calibration.find((c) => c.kind === "confident-wrong" && c.fullPrompt.includes("澳大利亚"))
    expect(aus).toBeTruthy()
    expect(aus!.top1.p).toBeGreaterThan(0.5)
  })

  it("provides a 32-point temperature grid with smooth interpolation and deterministic sampling", () => {
    const {temperatureGrid} = LLM_DATA
    expect(temperatureGrid.points.length).toBe(32)
    expect(temperatureGrid.maxInterpErrTop1).toBeLessThanOrEqual(0.04)

    const mid = interpolateTempDistribution(temperatureGrid, 0.22)
    const sum = mid.probs.reduce((a, b) => a + b, 0)
    expect(sum).toBeCloseTo(1, 3)
    expect(mid.top1Prob).toBeGreaterThan(0)
    expect(mid.top1Prob).toBeLessThanOrEqual(1)
    expect(mid.entropyBits).toBeGreaterThanOrEqual(0)

    const r1 = sampleWithSeed(mid.probs, temperatureGrid.tokens, 42)
    const r2 = sampleWithSeed(mid.probs, temperatureGrid.tokens, 42)
    expect(r1).toEqual(r2)
  })

  it("matches real Qwen2.5-0.5B hardware parameter count and bf16 size", () => {
    const {gpuHardware} = LLM_DATA
    expect(gpuHardware.params).toBe(494032768)
    expect(gpuHardware.bf16MB).toBeCloseTo(988.07, 0)
    expect(gpuHardware.tiedEmbeddings).toBe(true)
    expect(gpuHardware.layers).toBe(24)
    expect(gpuHardware.devices.some((d) => d.kind === "measured")).toBe(true)
    expect(gpuHardware.devices.some((d) => d.kind === "calculated")).toBe(true)
  })

  it("round-trips share state losslessly", () => {
    const sample: LlmShareState = {
      ...DEFAULT_SHARE_STATE,
      tab: "coref",
      view: "3d",
      temperature: 0.75,
      seed: 2,
      ablatedHeads: ["L22H2"],
      gpuMode: "prefill",
      tourOpen: false,
    }
    const encoded = encodeShareState(sample)
    expect(encoded.length).toBeGreaterThan(0)
    const decoded = decodeShareState(encoded, DEFAULT_SHARE_STATE)
    expect(decoded).toEqual(sample)
  })
})

describe("llm-inside copy hygiene (no misleading anthropomorphic terms)", () => {
  const targets = [
    resolve(WORLD_DIR, "data/llmData.json"),
    resolve(WORLD_DIR, "SOURCES.md"),
    resolve(WORLD_DIR, "copy.ts"),
    resolve(WORLD_DIR, "LlmInside.tsx"),
    resolve(WORLD_DIR, "components/ProbabilityStage.tsx"),
    resolve(WORLD_DIR, "components/GpuBandwidthScene.tsx"),
    CATALOG_FILE,
  ]

  for (const file of targets) {
    it(`has no un-negated anthropomorphic phrasing in ${file.split("/").pop()}`, () => {
      expect(existsSync(file)).toBe(true)
      const content = readFileSync(file, "utf8")
      const hits = findAnthropomorphicHits(content)
      expect(hits).toEqual([])
    })
  }
})
