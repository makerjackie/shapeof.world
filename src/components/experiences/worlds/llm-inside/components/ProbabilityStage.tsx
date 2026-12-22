import { useMemo, useState } from "react"
import {
  entropyBits,
  interpolateTempDistribution,
  recomputeMultiHeadAblation,
  sampleWithSeed,
} from "../modelMath"
import type {
  LlmCalibrationCase,
  LlmStageTab,
  LlmTokenCandidate,
  ProbabilityStageProps,
} from "../types"
import "./ProbabilityStage.css"

const TABS: Array<{ id: LlmStageTab; idx: string; zh: string; en: string }> = [
  { id: "poem", idx: "01", zh: "诗句续写", en: "Poem" },
  { id: "temp", idx: "02", zh: "温度与骰子", en: "Temp & Dice" },
  { id: "tokenize", idx: "03", zh: "双模型切词", en: "Tokenize" },
  { id: "dot", idx: "04", zh: "点乘得分", en: "Dot Product" },
  { id: "coref", idx: "05", zh: "指代与关头", en: "Coref Heads" },
  { id: "calibrate", idx: "06", zh: "校准与错信", en: "Calibration" },
]

const TEMP_PRESETS = [0, 0.3, 0.8, 1.0, 1.5, 2.0]
const COMPARE_TEMPS = [0.3, 0.8, 1.5]
const DICE_COLORS = ["#52b788", "#89b4cf", "#e59866", "#9b92d1", "#72c2c7", "#d96b6b", "#b8c798"]

function fmtPct(p: number, digits = 1): string {
  const safe = Number.isFinite(p) ? Math.max(0, Math.min(1, p)) : 0
  if (safe > 0 && safe < 0.001) return `${(safe * 100).toFixed(2)}%`
  return `${(safe * 100).toFixed(digits)}%`
}

function fmtNum(n: number, digits = 3): string {
  return Number.isFinite(n) ? n.toFixed(digits) : "—"
}

function fmtSci(n: number): string {
  if (!Number.isFinite(n)) return "—"
  if (n === 0) return "0"
  if (Math.abs(n) < 0.01) return n.toExponential(2)
  return n.toFixed(4)
}

function displayTok(tok: string): string {
  if (tok === "\n") return "↵"
  if (tok === "\t") return "⇥"
  if (tok === " ") return "␣"
  if (tok === "") return "∅"
  return tok.replace(/\n/g, "↵").replace(/ /g, "·")
}

function clampTemp(t: number): number {
  if (!Number.isFinite(t)) return 0.8
  return Math.max(0, Math.min(2, Math.round(t * 100) / 100))
}

function findClosestSample(
  samples: ProbabilityStageProps["data"]["temperatureGrid"]["samples"],
  targetT: number,
  seed: number,
) {
  if (!samples.length) return null
  const exactSeed = samples.filter((s) => s.seed === seed)
  const pool = exactSeed.length ? exactSeed : samples
  let best = pool[0]
  let bestDist = Math.abs(pool[0].T - targetT)
  for (let i = 1; i < pool.length; i += 1) {
    const d = Math.abs(pool[i].T - targetT)
    if (d < bestDist) {
      bestDist = d
      best = pool[i]
    }
  }
  return { sample: best, matchedSeed: exactSeed.length > 0 }
}

function calBadgeTone(kind: LlmCalibrationCase["kind"]): string {
  if (kind === "famous") return "is-green"
  if (kind === "obscure-true") return "is-blue"
  if (kind === "fabricated") return "is-amber"
  return "is-red"
}

export function ProbabilityStage({
  data,
  locale,
  state,
  onStateChange,
  onOpen3D,
  canShow3D = false,
}: ProbabilityStageProps) {
  const en = locale === "en"
  const [selectedStepIdx, setSelectedStepIdx] = useState<number>(-1)
  const [selectedDotIdx, setSelectedDotIdx] = useState<number>(0)

  const activeTab: LlmStageTab = TABS.some((t) => t.id === state.tab) ? state.tab : "poem"

  const poemSteps = data.poem.steps ?? []
  const activeStep =
    selectedStepIdx >= 0 && selectedStepIdx < poemSteps.length ? poemSteps[selectedStepIdx] : null

  const poemTop10: LlmTokenCandidate[] = activeStep ? activeStep.top10 : data.poem.top10
  const poemPrompt = activeStep ? activeStep.prefix : data.poem.prompt
  const poemTarget = activeStep ? activeStep.targetToken : (data.poem.top10[0]?.tok ?? "霜")
  const poemTargetProb = activeStep ? activeStep.targetProb : data.poem.shuangProb
  const poemTargetRank = activeStep ? activeStep.targetRank : data.poem.shuangRank
  const poemEntropy = activeStep ? activeStep.entropyBits : data.poem.entropyBits
  const poemMaxBar = Math.max(0.01, ...poemTop10.map((c) => c.p))

  const tempVal = clampTemp(state.temperature)
  const tempDist = useMemo(
    () => interpolateTempDistribution(data.temperatureGrid, tempVal),
    [data.temperatureGrid, tempVal],
  )
  const tempRoll = useMemo(
    () => sampleWithSeed(tempDist.probs, data.temperatureGrid.tokens, state.seed),
    [tempDist.probs, data.temperatureGrid.tokens, state.seed],
  )
  const compareCols = useMemo(
    () =>
      COMPARE_TEMPS.map((t) => {
        const dist = interpolateTempDistribution(data.temperatureGrid, t)
        const roll = sampleWithSeed(dist.probs, data.temperatureGrid.tokens, state.seed)
        const match = findClosestSample(data.temperatureGrid.samples, t, state.seed)
        return { T: t, dist, roll, match }
      }),
    [data.temperatureGrid, state.seed],
  )

  const tokExamples = data.tokenization.examples ?? []
  const activeTokEx = tokExamples.find((e) => e.id === state.tokId) ?? tokExamples[0] ?? null

  const dotProof = data.poem.dotProductProof
  const dotTop10 = data.poem.top10 ?? []
  const dotLogits = useMemo(
    () =>
      dotTop10.map((c, idx) => {
        if (typeof c.logit === "number" && Number.isFinite(c.logit)) return c.logit
        const rel = dotProof.relativeLogits[idx]
        if (typeof rel === "number" && Number.isFinite(rel)) return rel
        return Math.log(Math.max(c.p, 1e-9))
      }),
    [dotTop10, dotProof.relativeLogits],
  )
  const dotLogitMin = Math.min(...dotLogits, -1)
  const dotLogitMax = Math.max(...dotLogits, 0.01)
  const dotLogitSpan = Math.max(0.01, dotLogitMax - dotLogitMin)
  const dotEntropy = useMemo(
    () => entropyBits(dotTop10.map((c) => c.p)),
    [dotTop10],
  )
  const safeDotIdx = Math.min(Math.max(selectedDotIdx, 0), Math.max(dotTop10.length - 1, 0))
  const embedSharePct =
    data.gpuHardware.params > 0
      ? (data.gpuHardware.embeddingParams / data.gpuHardware.params) * 100
      : 27.6

  const coref = data.corefAblation
  const ablatedSet = useMemo(() => new Set(state.ablatedHeads), [state.ablatedHeads])
  const ablatedResult = useMemo(
    () => recomputeMultiHeadAblation(coref, state.ablatedHeads),
    [coref, state.ablatedHeads],
  )

  const calCases = data.calibration ?? []
  const activeCal = calCases.find((c) => c.id === state.calId) ?? calCases[0] ?? null

  const toggleHead = (head: string) => {
    const next = new Set(state.ablatedHeads)
    if (next.has(head)) next.delete(head)
    else next.add(head)
    onStateChange({ ablatedHeads: Array.from(next) })
  }

  const pickRandomSeed = () => {
    const nextSeed = Math.floor(Math.random() * 9999) + 1
    onStateChange({ seed: nextSeed })
  }

  return (
    <section className="li2-stage" aria-label={en ? "Interactive probability workbench" : "交互概率实验台"}>
      <div className="li2-topbar">
        <div className="li2-tabs" role="tablist" aria-label={en ? "Experiment modules" : "实验模块"}>
          {TABS.map((t) => {
            const selected = activeTab === t.id
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                className="li2-tab"
                aria-selected={selected}
                onClick={() => onStateChange({ tab: t.id })}
              >
                <span className="li2-tab-idx">{t.idx}</span>
                <span>{en ? t.en : t.zh}</span>
              </button>
            )
          })}
        </div>

        {canShow3D && onOpen3D ? (
          <button type="button" className="li2-btn-3d" onClick={onOpen3D}>
            <span>⬡</span>
            <span>{en ? "Open 3D GPU View" : "进入 3D 显卡视角"}</span>
          </button>
        ) : null}
      </div>

      {/* 01: POEM CONTINUATION */}
      {activeTab === "poem" ? (
        <div className="li2-panel" role="tabpanel">
          <div className="li2-card">
            <div className="li2-card-head">
              <div>
                <div className="li2-kicker">01 · NEXT-TOKEN DISTRIBUTION</div>
                <h2 className="li2-title">
                  {en
                    ? "Half-line poem continuation: next-token odds"
                    : "半句诗续写：下一个字的概率排行"}
                </h2>
                <p className="li2-subtitle">
                  {en
                    ? "The model computes a probability for every vocabulary entry after the prompt and sorts the top 10."
                    : "每读入一段上文，模型给词表里每个字算出一个概率，这里展示前 10 名候选。"}
                </p>
              </div>
              <span className="li2-badge is-green">
                {en ? `Top-1: ${fmtPct(poemTargetProb)}` : `第一名 ${fmtPct(poemTargetProb)}`}
              </span>
            </div>

            <div className="li2-callout" style={{ marginBottom: 12 }}>
              <span className="li2-callout-dot" />
              <span>
                {en
                  ? `Starts at the half-line “${data.poem.prompt}” because earlier opening tokens were not hit at rank #1 in this base model trace.`
                  : `演示从半句「${data.poem.prompt}」开始——直接给开头单字时该基础模型未命中目标字，进入半句语境后概率高度集中。`}
              </span>
            </div>

            <div className="li2-prompt-display" aria-label={en ? "Current prompt" : "当前上文"}>
              <span>{poemPrompt}</span>
              <span className="li2-prompt-next">{displayTok(poemTarget)}</span>
            </div>

            {poemSteps.length > 0 ? (
              <div style={{ marginTop: 12 }}>
                <div className="li2-metric-label" style={{ marginBottom: 6 }}>
                  {en ? "Inspect recorded steps:" : "点击查看各步预测分布："}
                </div>
                <div className="li2-chip-row">
                  <button
                    type="button"
                    className="li2-pill-btn"
                    aria-pressed={selectedStepIdx === -1}
                    onClick={() => setSelectedStepIdx(-1)}
                  >
                    <span>{en ? "Main half-line → 霜" : "主例句 → 霜"}</span>
                    <span className="li2-badge is-green" style={{ padding: "1px 6px", fontSize: 10 }}>
                      {fmtPct(data.poem.shuangProb)}
                    </span>
                  </button>
                  {poemSteps.map((step, i) => (
                    <button
                      key={`${step.index}-${step.targetToken}`}
                      type="button"
                      className="li2-pill-btn"
                      aria-pressed={selectedStepIdx === i}
                      onClick={() => setSelectedStepIdx(i)}
                    >
                      <span>{`${i + 1}. → ${displayTok(step.targetToken)}`}</span>
                      <span style={{ fontFamily: "var(--li2-mono)", fontSize: 10.5, opacity: 0.78 }}>
                        {fmtPct(step.targetProb, 0)}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            <div className="li2-metrics" style={{ marginTop: 12 }}>
              <div className="li2-metric">
                <div className="li2-metric-label">{en ? "Target Token" : "目标字词"}</div>
                <div className="li2-metric-val is-green">{displayTok(poemTarget)}</div>
                <div className="li2-metric-sub">
                  {activeStep ? `ID ${activeStep.targetId}` : `ID ${data.poem.shuangId}`}
                </div>
              </div>
              <div className="li2-metric">
                <div className="li2-metric-label">{en ? "Probability" : "概率占比"}</div>
                <div className="li2-metric-val is-green">{fmtPct(poemTargetProb)}</div>
                <div className="li2-metric-sub">
                  {en ? "of full vocab" : `全词表 ${data.gpuHardware.vocabSize.toLocaleString()} 项`}
                </div>
              </div>
              <div className="li2-metric">
                <div className="li2-metric-label">{en ? "Rank" : "词表排名"}</div>
                <div className="li2-metric-val is-blue">#{poemTargetRank}</div>
                <div className="li2-metric-sub">
                  {poemTargetRank === 1 ? (en ? "Top pick" : "首位候选") : en ? "Non-top pick" : "未居首位"}
                </div>
              </div>
              <div className="li2-metric">
                <div className="li2-metric-label">{en ? "Entropy (bits)" : "分布熵（比特）"}</div>
                <div className="li2-metric-val is-amber">{fmtNum(poemEntropy, 3)}</div>
                <div className="li2-metric-sub">
                  {poemEntropy < 0.5
                    ? en ? "Very sharp" : "极尖锐"
                    : poemEntropy < 2.5
                      ? en ? "Focused" : "较集中"
                      : en ? "Spread out" : "较分散"}
                </div>
              </div>
            </div>
          </div>

          <div className="li2-grid-2">
            <div className="li2-card">
              <div className="li2-card-head" style={{ marginBottom: 10 }}>
                <div>
                  <div className="li2-kicker">TOP 10 CANDIDATES</div>
                  <h3 className="li2-title" style={{ fontSize: 15 }}>
                    {en ? "Probability bars" : "前 10 候选横向概率条"}
                  </h3>
                </div>
                {activeStep?.dotCheckError !== undefined ? (
                  <span className="li2-badge is-blue">
                    {`Δdot ${fmtSci(activeStep.dotCheckError)}`}
                  </span>
                ) : null}
              </div>

              <div className="li2-bars">
                {poemTop10.map((cand, idx) => {
                  const isTarget = cand.tok === poemTarget
                  const widthPct = Math.max(cand.p > 0 ? 1.5 : 0, (cand.p / poemMaxBar) * 100)
                  return (
                    <div
                      key={`${cand.id}-${idx}`}
                      className={`li2-bar-row ${isTarget ? "is-target" : ""}`}
                    >
                      <span className="li2-bar-tok" title={`id=${cand.id}`}>
                        <span className="li2-bar-rank">{idx + 1}</span>
                        <span>{displayTok(cand.tok)}</span>
                      </span>
                      <div className="li2-bar-track">
                        <div
                          className={`li2-bar-fill ${isTarget ? "is-green" : ""}`}
                          style={{ width: `${widthPct}%` }}
                        />
                      </div>
                      <span className="li2-bar-pct">{fmtPct(cand.p, 2)}</span>
                    </div>
                  )
                })}
              </div>
            </div>

            <div className="li2-card">
              <div className="li2-card-head" style={{ marginBottom: 10 }}>
                <div>
                  <div className="li2-kicker">GREEDY 20-TOKEN TRACE</div>
                  <h3 className="li2-title" style={{ fontSize: 15 }}>
                    {en ? "Step-by-step greedy continuation" : "逐字贪心续写轨迹（前 20 词元）"}
                  </h3>
                </div>
                <span className="li2-badge">{data.poem.greedy20Tokens.length} tok</span>
              </div>

              <div className="li2-rollout">
                {data.poem.greedy20Tokens.map((tok, i) => {
                  const p = data.poem.greedy20Probs[i] ?? 0
                  return (
                    <span
                      key={`${i}-${tok}`}
                      className="li2-rollout-tok"
                      title={`${displayTok(tok)} · ${fmtPct(p, 1)}`}
                    >
                      <span>{displayTok(tok)}</span>
                      <span className="li2-rollout-bar">
                        <span style={{ width: `${Math.max(4, p * 100)}%` }} />
                      </span>
                    </span>
                  )
                })}
              </div>

              <p className="li2-subtitle" style={{ marginTop: 12, fontSize: 12 }}>
                {en
                  ? "Each green bar underneath encodes that token's recorded top-1 probability during greedy decoding."
                  : "每个词元下方细条表示贪心逐字生成时该字对应的实测概率占比；越满越集中。"}
              </p>
            </div>
          </div>
        </div>
      ) : null}

      {/* 02: TEMPERATURE & DICE */}
      {activeTab === "temp" ? (
        <div className="li2-panel" role="tabpanel">
          <div className="li2-card">
            <div className="li2-card-head">
              <div>
                <div className="li2-kicker">02 · TEMPERATURE & SAMPLING DICE</div>
                <h2 className="li2-title">
                  {en
                    ? "Same dice, different sharpness"
                    : "同一副骰子，换温度只改锐度"}
                </h2>
                <p className="li2-subtitle">
                  {en
                    ? `Prompt: “${data.temperatureGrid.prompt}” · ${data.temperatureGrid.points.length} precomputed points interpolated smoothly.`
                    : `上文：「${data.temperatureGrid.prompt}」· 基于 ${data.temperatureGrid.points.length} 个预计算温度点平滑插值。`}
                </p>
              </div>
              <span className="li2-badge is-amber">
                {en ? "Weights unchanged" : "仅改抽样锐度，不改模型权重"}
              </span>
            </div>

            <div className="li2-slider-box">
              <div className="li2-slider-head">
                <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                  <span style={{ fontSize: 13, color: "var(--li2-ink-muted)" }}>
                    {en ? "Temperature T" : "当前温度 T"}
                  </span>
                  <span
                    className={`li2-badge ${
                      tempVal <= 0.35 ? "is-green" : tempVal <= 1.0 ? "is-blue" : "is-amber"
                    }`}
                    style={{ fontSize: 14, padding: "4px 12px" }}
                  >
                    T = {tempVal.toFixed(2)}
                  </span>
                  <span className="li2-badge">
                    {en ? `Entropy ${fmtNum(tempDist.entropyBits, 2)} bits` : `熵 ${fmtNum(tempDist.entropyBits, 2)} 比特`}
                  </span>
                </div>

                <div className="li2-chip-row">
                  {TEMP_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      className="li2-pill-btn"
                      aria-pressed={Math.abs(tempVal - preset) < 0.01}
                      onClick={() => onStateChange({ temperature: preset })}
                    >
                      {preset.toFixed(1)}
                    </button>
                  ))}
                </div>
              </div>

              <input
                type="range"
                className="li2-slider"
                min={0}
                max={2}
                step={0.01}
                value={tempVal}
                aria-label={en ? "Sampling temperature" : "采样温度"}
                onChange={(e) => onStateChange({ temperature: Number(e.target.value) })}
              />
              <div className="li2-slider-ticks">
                <span>0.00 ({en ? "sharpest" : "最尖锐"})</span>
                <span>0.50</span>
                <span>1.00 ({en ? "raw logits" : "原始比例"})</span>
                <span>1.50</span>
                <span>2.00 ({en ? "flattest" : "最摊平"})</span>
              </div>
            </div>

            <div style={{ marginTop: 14, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
              <div className="li2-chip-row" style={{ alignItems: "center" }}>
                <span style={{ fontSize: 12.5, color: "var(--li2-ink-muted)", marginRight: 4 }}>
                  {en ? "Dice seed:" : "固定种子骰子："}
                </span>
                {[0, 1, 2].map((s) => (
                  <button
                    key={s}
                    type="button"
                    className="li2-pill-btn is-amber"
                    aria-pressed={state.seed === s}
                    onClick={() => onStateChange({ seed: s })}
                  >
                    seed {s}
                  </button>
                ))}
                <button type="button" className="li2-pill-btn" onClick={pickRandomSeed}>
                  🎲 {en ? "Random" : "随机种子"}
                </button>
                {![0, 1, 2].includes(state.seed) ? (
                  <span className="li2-badge is-amber">seed {state.seed}</span>
                ) : null}
              </div>

              <span className="li2-badge">
                {en
                  ? `Roll ${tempRoll.roll.toFixed(3)} → “${displayTok(tempRoll.token)}”`
                  : `骰子落点 ${tempRoll.roll.toFixed(3)} → 「${displayTok(tempRoll.token)}」`}
              </span>
            </div>

            <div style={{ marginTop: 10 }}>
              <div className="li2-dice-strip" aria-label={en ? "Cumulative probability dice strip" : "累积概率骰子条"}>
                {tempDist.probs.slice(0, 7).map((p, idx) => (
                  <div
                    key={`${idx}-${data.temperatureGrid.tokens[idx]}`}
                    className="li2-dice-seg"
                    style={{
                      width: `${Math.max(0, p * 100)}%`,
                      background: DICE_COLORS[idx % DICE_COLORS.length],
                    }}
                    title={`${displayTok(data.temperatureGrid.tokens[idx] ?? "")}: ${fmtPct(p, 2)}`}
                  >
                    {p > 0.08 ? displayTok(data.temperatureGrid.tokens[idx] ?? "") : ""}
                  </div>
                ))}
                <div
                  className="li2-dice-marker"
                  style={{ left: `${Math.max(0.5, Math.min(99.5, tempRoll.roll * 100))}%` }}
                />
              </div>
              <div className="li2-slider-ticks" style={{ marginTop: 4 }}>
                <span>0.00</span>
                <span>
                  {en
                    ? `Same seed ${state.seed} keeps the white needle fixed while bands widen or narrow`
                    : `保持种子 ${state.seed} 时白针位置不变，改变温度只会拉伸或挤压各色带宽度`}
                </span>
                <span>1.00</span>
              </div>
            </div>
          </div>

          <div className="li2-card">
            <div className="li2-card-head" style={{ marginBottom: 10 }}>
              <div>
                <div className="li2-kicker">LIVE INTERPOLATED DISTRIBUTION</div>
                <h3 className="li2-title" style={{ fontSize: 15 }}>
                  {en ? `Distribution at T = ${tempVal.toFixed(2)}` : `T = ${tempVal.toFixed(2)} 下的实时候选分布`}
                </h3>
              </div>
              <span className="li2-badge">
                {en
                  ? `max interp err ≤ ${data.temperatureGrid.maxInterpErrTop1.toFixed(3)}`
                  : `插值误差 ≤ ${data.temperatureGrid.maxInterpErrTop1.toFixed(3)}`}
              </span>
            </div>

            <div className="li2-bars">
              {data.temperatureGrid.tokens.map((tok, idx) => {
                const p = tempDist.probs[idx] ?? 0
                const isSampled = idx === tempRoll.index
                const maxP = Math.max(0.05, ...tempDist.probs)
                return (
                  <div
                    key={`${idx}-${tok}`}
                    className={`li2-bar-row ${isSampled ? "is-sampled" : ""}`}
                  >
                    <span className="li2-bar-tok">
                      <span className="li2-bar-rank">{isSampled ? "🎲" : idx + 1}</span>
                      <span>{displayTok(tok)}</span>
                    </span>
                    <div className="li2-bar-track">
                      <div
                        className={`li2-bar-fill ${isSampled ? "is-amber" : ""}`}
                        style={{ width: `${Math.max(p > 0 ? 1 : 0, (p / maxP) * 100)}%` }}
                      />
                    </div>
                    <span className="li2-bar-pct">{fmtPct(p, 2)}</span>
                  </div>
                )
              })}
            </div>
          </div>

          <div className="li2-card">
            <div className="li2-card-head" style={{ marginBottom: 10 }}>
              <div>
                <div className="li2-kicker">SIDE-BY-SIDE COMPARISON · SEED {state.seed}</div>
                <h3 className="li2-title" style={{ fontSize: 15 }}>
                  {en ? "Same dice across T = 0.3 / 0.8 / 1.5" : "同一颗骰子在 T=0.3 / 0.8 / 1.5 的对比"}
                </h3>
              </div>
              <span className="li2-badge is-blue">seed = {state.seed}</span>
            </div>

            <div className="li2-grid-3">
              {compareCols.map((col) => (
                <div
                  key={col.T}
                  className={`li2-temp-card ${col.T >= 1.2 ? "is-hot" : ""}`}
                >
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
                    <strong style={{ fontFamily: "var(--li2-mono)", fontSize: 14 }}>
                      T = {col.T.toFixed(1)}
                    </strong>
                    <span className={`li2-badge ${col.T <= 0.4 ? "is-green" : col.T <= 1 ? "is-blue" : "is-amber"}`}>
                      {fmtNum(col.dist.entropyBits, 2)} bit
                    </span>
                  </div>

                  <div style={{ display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
                    <span style={{ fontSize: 22, fontWeight: 700, color: "var(--li2-amber)" }}>
                      {displayTok(col.roll.token)}
                    </span>
                    <span style={{ fontSize: 12, fontFamily: "var(--li2-mono)", color: "var(--li2-ink-muted)" }}>
                      p={fmtPct(col.roll.prob, 1)} · roll {col.roll.roll.toFixed(3)}
                    </span>
                  </div>

                  {col.match ? (
                    <>
                      <div className="li2-temp-card-sample">
                        {col.match.sample.text}
                      </div>
                      <div style={{ fontSize: 11, fontFamily: "var(--li2-mono)", color: "var(--li2-ink-dim)" }}>
                        {en
                          ? `Recorded run (T=${col.match.sample.T}, seed=${col.match.sample.seed})`
                          : `实测续写记录（T=${col.match.sample.T}，seed=${col.match.sample.seed}）`}
                      </div>
                    </>
                  ) : null}
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : null}

      {/* 03: TOKENIZATION */}
      {activeTab === "tokenize" ? (
        <div className="li2-panel" role="tabpanel">
          <div className="li2-card">
            <div className="li2-card-head">
              <div>
                <div className="li2-kicker">03 · DUAL TOKENIZER COMPARISON</div>
                <h2 className="li2-title">
                  {en
                    ? "Qwen2.5 vs GPT-2: how text gets sliced into tokens"
                    : "双模型切词对照：同样一句话差几倍词元？"}
                </h2>
                <p className="li2-subtitle">
                  {en
                    ? `Vocabulary size: Qwen2.5 ${data.tokenization.qwenVocab.toLocaleString()} vs GPT-2 ${data.tokenization.gpt2Vocab.toLocaleString()}.`
                    : `词表规模：Qwen2.5 ${data.tokenization.qwenVocab.toLocaleString()} vs GPT-2 ${data.tokenization.gpt2Vocab.toLocaleString()}。`}
                </p>
              </div>
              {activeTokEx ? (
                <span className="li2-badge is-amber" style={{ fontSize: 13 }}>
                  {en
                    ? `${activeTokEx.ratioGpt2OverQwen.toFixed(2)}× GPT-2 / Qwen`
                    : `词元倍率 ${activeTokEx.ratioGpt2OverQwen.toFixed(2)}×`}
                </span>
              ) : null}
            </div>

            <div className="li2-chip-row" style={{ marginBottom: 14 }}>
              {tokExamples.map((ex) => (
                <button
                  key={ex.id}
                  type="button"
                  className="li2-pill-btn"
                  aria-pressed={activeTokEx?.id === ex.id}
                  onClick={() => onStateChange({ tokId: ex.id })}
                >
                  <span>{en ? ex.labelEn : ex.label}</span>
                  <span style={{ fontFamily: "var(--li2-mono)", fontSize: 10.5, opacity: 0.72 }}>
                    {ex.qwenTokens.length}:{ex.gpt2Tokens.length}
                  </span>
                </button>
              ))}
            </div>

            {activeTokEx ? (
              <>
                <div className="li2-frame-box" style={{ marginBottom: 12 }}>
                  <span className="li2-frame-tag" style={{ marginRight: 8 }}>
                    {activeTokEx.kind}
                  </span>
                  <span className="li2-query-tag">{activeTokEx.text}</span>
                </div>

                <div className="li2-grid-2">
                  <div className="li2-card-sub">
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                      <strong style={{ fontSize: 14, color: "var(--li2-green)" }}>Qwen2.5</strong>
                      <span className="li2-badge is-green">
                        {activeTokEx.qwenTokens.length} {en ? "tokens" : "词元"}
                      </span>
                    </div>
                    <div className="li2-tok-strip">
                      {activeTokEx.qwenTokens.map((tok, i) => (
                        <span key={`q-${i}`} className={`li2-tok-chip li2-tok-c${i % 5}`}>
                          <span>{displayTok(tok)}</span>
                          <small>{activeTokEx.qwenIds[i] ?? "—"}</small>
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="li2-card-sub">
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                      <strong style={{ fontSize: 14, color: "var(--li2-amber)" }}>GPT-2</strong>
                      <span className="li2-badge is-amber">
                        {activeTokEx.gpt2Tokens.length} {en ? "tokens" : "词元"}
                      </span>
                    </div>
                    <div className="li2-tok-strip">
                      {activeTokEx.gpt2Tokens.map((tok, i) => (
                        <span key={`g-${i}`} className={`li2-tok-chip li2-tok-c${(i + 2) % 5}`}>
                          <span>{displayTok(tok)}</span>
                          <small>{activeTokEx.gpt2Ids[i] ?? "—"}</small>
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="li2-callout" style={{ marginTop: 12 }}>
                  <span className="li2-callout-dot" />
                  <span>{en ? activeTokEx.noteEn : activeTokEx.note}</span>
                </div>
              </>
            ) : null}
          </div>

          {data.tokenization.rareChars.length > 0 ? (
            <div className="li2-card">
              <div className="li2-card-head" style={{ marginBottom: 10 }}>
                <div>
                  <div className="li2-kicker">BYTE-LEVEL FALLBACK</div>
                  <h3 className="li2-title" style={{ fontSize: 15 }}>
                    {en ? "Rare character splits" : "罕见字字节切分对照"}
                  </h3>
                </div>
              </div>

              <div className="li2-rare-grid">
                {data.tokenization.rareChars.map((rc) => (
                  <div key={rc.char} className="li2-card-sub">
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                      <span style={{ fontSize: 22, fontWeight: 700 }}>{rc.char}</span>
                      <span className="li2-badge">
                        {rc.qwenTokens.length} vs {rc.gpt2Tokens.length}
                      </span>
                    </div>
                    <div style={{ marginTop: 8, fontSize: 11.5, fontFamily: "var(--li2-mono)", color: "var(--li2-green)" }}>
                      Qwen: {rc.qwenTokens.map(displayTok).join(" | ")}
                    </div>
                    <div style={{ marginTop: 4, fontSize: 11.5, fontFamily: "var(--li2-mono)", color: "var(--li2-amber)" }}>
                      GPT-2: {rc.gpt2Tokens.map(displayTok).join(" | ")}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* 04: DOT PRODUCT PROOF */}
      {activeTab === "dot" ? (
        <div className="li2-panel" role="tabpanel">
          <div className="li2-card">
            <div className="li2-card-head">
              <div>
                <div className="li2-kicker">04 · DOT PRODUCT & TIED EMBEDDINGS</div>
                <h2 className="li2-title">
                  {en
                    ? "Hidden vector · vocab row = logit → Softmax"
                    : "点乘得分：隐藏向量与词表行怎么变成概率？"}
                </h2>
                <p className="li2-subtitle">
                  {en
                    ? `Verified on “${dotProof.prompt}” using real model weights and recomputation checks.`
                    : `在「${dotProof.prompt}」上用真实权重矩阵逐项点乘验算核对。`}
                </p>
              </div>
              <span className={`li2-badge ${dotProof.tiedStorage ? "is-green" : "is-amber"}`}>
                {dotProof.tiedStorage
                  ? en ? "Tied Storage: True" : "嵌入/输出共用同一块内存"
                  : en ? "Untied Storage" : "独立矩阵"}
              </span>
            </div>

            <div className="li2-pipeline" style={{ marginBottom: 14 }}>
              <div className="li2-pipe-node">
                <strong>h</strong>
                <span>{en ? `hidden [${data.gpuHardware.hiddenSize}]` : `最后隐藏向量 [${data.gpuHardware.hiddenSize}]`}</span>
              </div>
              <span className="li2-pipe-op">·</span>
              <div className="li2-pipe-node">
                <strong>W[id]</strong>
                <span>{en ? `vocab row [${dotProof.embedShape[1]}]` : `词表行向量 [${dotProof.embedShape[1]}]`}</span>
              </div>
              <span className="li2-pipe-op">=</span>
              <div className="li2-pipe-node">
                <strong>logit</strong>
                <span>{en ? "raw score" : "原始得分"}</span>
              </div>
              <span className="li2-pipe-op">→</span>
              <div className="li2-pipe-node">
                <strong>Softmax</strong>
                <span>{en ? `p (H=${fmtNum(dotEntropy, 2)} bit)` : `归一化概率（熵 ${fmtNum(dotEntropy, 2)} bit）`}</span>
              </div>
            </div>

            <div className="li2-tied-visual">
              <div className="li2-matrix-block">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                  <strong style={{ fontFamily: "var(--li2-mono)", color: "var(--li2-green)", fontSize: 13 }}>
                    embed_tokens == lm_head
                  </strong>
                  <span className="li2-badge is-green">{embedSharePct.toFixed(1)}%</span>
                </div>
                <div style={{ fontFamily: "var(--li2-mono)", fontSize: 12.5, color: "var(--li2-ink-muted)", marginTop: 6 }}>
                  {`[${dotProof.embedShape[0].toLocaleString()}, ${dotProof.embedShape[1]}] · ${data.gpuHardware.embeddingParams.toLocaleString()} params`}
                </div>
                <div style={{ fontSize: 12, color: "var(--li2-ink-dim)", marginTop: 4 }}>
                  {en
                    ? "Input token lookup and output logit projection share the exact same physical tensor."
                    : `输入查表矩阵与输出打分矩阵指向同一块显存，占全模型总参数量的 ${embedSharePct.toFixed(1)}%。`}
                </div>
              </div>

              <div className="li2-pipe-op" style={{ textAlign: "center" }}>✓</div>

              <div className="li2-card-sub">
                <div className="li2-metric-label">{en ? "Recompute check error" : "点乘复算最大误差"}</div>
                <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 6, fontFamily: "var(--li2-mono)", fontSize: 12 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                    <span style={{ color: "var(--li2-ink-muted)" }}>{en ? "Full vocab max |Δlogit|" : "全词表 |Δlogit|"}</span>
                    <strong style={{ color: "var(--li2-green)" }}>{fmtSci(dotProof.maxAbsDlogitFullVocab)}</strong>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                    <span style={{ color: "var(--li2-ink-muted)" }}>Top-50 |Δlogit|</span>
                    <strong style={{ color: "var(--li2-blue)" }}>{fmtSci(dotProof.maxAbsDlogitTop50)}</strong>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                    <span style={{ color: "var(--li2-ink-muted)" }}>Top-50 fp16 |Δlogit|</span>
                    <strong style={{ color: "var(--li2-amber)" }}>{fmtSci(dotProof.maxAbsDlogitTop50Fp16)}</strong>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="li2-card">
            <div className="li2-card-head" style={{ marginBottom: 8 }}>
              <div>
                <div className="li2-kicker">LOGIT → SOFTMAX</div>
                <h3 className="li2-title" style={{ fontSize: 15 }}>
                  {en ? "Click any candidate row to inspect" : "点击任一候选字查看分数到概率的映射"}
                </h3>
              </div>
              <span className="li2-badge">
                {en ? "Relative logit vs probability" : "左侧相对 logit · 右侧 Softmax 概率"}
              </span>
            </div>

            <div>
              {dotTop10.map((cand, idx) => {
                const lv = dotLogits[idx] ?? 0
                const logitPct = Math.max(4, ((lv - dotLogitMin) / dotLogitSpan) * 100)
                const probPct = Math.max(cand.p > 0 ? 1.5 : 0, cand.p * 100)
                const isSel = idx === safeDotIdx
                return (
                  <button
                    key={`${cand.id}-${idx}`}
                    type="button"
                    className={`li2-dot-row ${isSel ? "is-selected" : ""}`}
                    style={{ width: "100%", textAlign: "left" }}
                    onClick={() => setSelectedDotIdx(idx)}
                  >
                    <span className="li2-bar-tok">
                      <span className="li2-bar-rank">{idx + 1}</span>
                      <span>{displayTok(cand.tok)}</span>
                    </span>
                    <div className="li2-bar-track" title={`logit=${lv.toFixed(3)}`}>
                      <div
                        className="li2-bar-fill"
                        style={{ width: `${logitPct}%` }}
                      />
                    </div>
                    <div className="li2-bar-track" title={`p=${fmtPct(cand.p, 3)}`}>
                      <div
                        className={`li2-bar-fill ${idx === 0 ? "is-green" : "is-amber"}`}
                        style={{ width: `${probPct}%` }}
                      />
                    </div>
                    <span className="li2-bar-pct">{fmtPct(cand.p, 2)}</span>
                  </button>
                )
              })}
            </div>

            {dotTop10[safeDotIdx] ? (
              <div className="li2-callout is-green" style={{ marginTop: 12 }}>
                <span className="li2-callout-dot" />
                <span>
                  {en
                    ? `Selected “${displayTok(dotTop10[safeDotIdx].tok)}” (ID ${dotTop10[safeDotIdx].id}): relative logit ${(dotLogits[safeDotIdx] ?? 0).toFixed(3)} → Softmax probability ${fmtPct(dotTop10[safeDotIdx].p, 3)}. Small linear gaps in logits become sharp exponential gaps after Softmax.`
                    : `当前选中「${displayTok(dotTop10[safeDotIdx].tok)}」（ID ${dotTop10[safeDotIdx].id}）：相对 logit ${(dotLogits[safeDotIdx] ?? 0).toFixed(3)} → Softmax 概率 ${fmtPct(dotTop10[safeDotIdx].p, 3)}。点乘分数差一点点，经过指数放大就会变成悬殊的概率差。`}
                </span>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* 05: COREFERENCE & HEAD ABLATION */}
      {activeTab === "coref" ? (
        <div className="li2-panel" role="tabpanel">
          <div className="li2-card">
            <div className="li2-card-head">
              <div>
                <div className="li2-kicker">05 · CAUSAL ABLATION VS ATTENTION HIGHLIGHT</div>
                <h2 className="li2-title">
                  {en
                    ? "Which attention head actually flips the answer?"
                    : "关掉哪个注意力头，答案真的会改？"}
                </h2>
                <p className="li2-subtitle">
                  {en
                    ? "Attention brightness and causal impact are separated below on purpose."
                    : "严格区分两类完全不同的头：左侧是真实开关关断实验，右侧只是权重数值最亮的头。"}
                </p>
              </div>
              {state.ablatedHeads.length > 0 ? (
                <button
                  type="button"
                  className="li2-pill-btn"
                  onClick={() => onStateChange({ ablatedHeads: [] })}
                >
                  ↺ {en ? "Restore all heads" : "全部恢复开启"}
                </button>
              ) : (
                <span className="li2-badge is-green">
                  {en ? "All heads ON" : "全部头开启（基准）"}
                </span>
              )}
            </div>

            <div className="li2-frame-box" style={{ marginBottom: 12 }}>
              <span className="li2-query-tag">{coref.prompt}</span>
              <span style={{ marginLeft: 8, color: "var(--li2-green)", fontWeight: 700 }}>
                → {displayTok(ablatedResult.top1Tok)} ({fmtPct(ablatedResult.top1Prob, 1)})
              </span>
            </div>

            <div className="li2-metrics">
              <div className="li2-metric">
                <div className="li2-metric-label">{en ? "Current Top-1" : "当前第一名"}</div>
                <div className={`li2-metric-val ${ablatedResult.top1Tok === coref.baseTop1 ? "is-green" : "is-red"}`}>
                  {displayTok(ablatedResult.top1Tok)}
                </div>
                <div className="li2-metric-sub">
                  {en ? `base: ${displayTok(coref.baseTop1)}` : `基准: ${displayTok(coref.baseTop1)}`}
                </div>
              </div>
              <div className="li2-metric">
                <div className="li2-metric-label">{en ? "Top-1 Prob" : "第一名概率"}</div>
                <div className="li2-metric-val is-blue">{fmtPct(ablatedResult.top1Prob, 1)}</div>
                <div className="li2-metric-sub">{fmtPct(coref.baseTop1Prob, 1)} base</div>
              </div>
              <div className="li2-metric">
                <div className="li2-metric-label">
                  {en ? `“${coref.referentToken}” Prob` : `「${coref.referentToken}」概率`}
                </div>
                <div className={`li2-metric-val ${ablatedResult.targetProb < coref.baseTop1Prob - 0.15 ? "is-red" : "is-green"}`}>
                  {fmtPct(ablatedResult.targetProb, 1)}
                </div>
                <div className="li2-metric-sub">
                  {en ? `switched off: ${state.ablatedHeads.length}` : `已关头数: ${state.ablatedHeads.length}`}
                </div>
              </div>
              <div className="li2-metric">
                <div className="li2-metric-label">{en ? "Data source" : "重算方式"}</div>
                <div className="li2-metric-val is-amber" style={{ fontSize: 15 }}>
                  {ablatedResult.matchedExact
                    ? en ? "EXACT" : "精确记录"
                    : en ? "RECORDED" : "按记录重算"}
                </div>
                <div className="li2-metric-sub">{en ? "No interpolation" : "按记录重算，不插值"}</div>
              </div>
            </div>
          </div>

          <div className="li2-grid-2">
            {/* (A) Causal Ablation Heads */}
            <div className="li2-card li2-col-causal">
              <div className="li2-card-head" style={{ marginBottom: 10 }}>
                <div>
                  <div className="li2-kicker" style={{ color: "var(--li2-green)" }}>
                    (A) CAUSAL ABLATION · SWITCH EXPERIMENT
                  </div>
                  <h3 className="li2-title" style={{ fontSize: 15 }}>
                    {en ? "Causal heads (toggle ON/OFF)" : "因果关断头（点击开关做实验）"}
                  </h3>
                </div>
                <span className="li2-badge is-green">
                  {en ? "No interpolation" : "按记录重算，不插值"}
                </span>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {coref.causalHeads.map((h) => {
                  const isOff = ablatedSet.has(h.head)
                  return (
                    <button
                      key={h.head}
                      type="button"
                      className="li2-head-btn"
                      aria-pressed={isOff}
                      onClick={() => toggleHead(h.head)}
                    >
                      <div className="li2-head-btn-top">
                        <strong style={{ fontFamily: "var(--li2-mono)", fontSize: 14 }}>
                          {h.head}
                          <span style={{ fontSize: 11, color: "var(--li2-ink-dim)", marginLeft: 6 }}>
                            L{h.layer} · H{h.headIdx}
                          </span>
                        </strong>
                        <span className="li2-switch">
                          {isOff ? (en ? "OFF" : "已关断") : en ? "ON" : "开启中"}
                        </span>
                      </div>
                      <div style={{ fontSize: 12, color: "var(--li2-ink-muted)", fontFamily: "var(--li2-mono)" }}>
                        {`${coref.referentToken}: ${fmtPct(coref.baseTop1Prob, 1)} → ${fmtPct(h.targetProb, 1)} · top1: ${displayTok(h.top1Tok)} (${fmtPct(h.top1Prob, 1)})`}
                        {h.changedTop1 ? (
                          <span style={{ color: "var(--li2-red)", marginLeft: 6 }}>
                            {en ? "[flips top-1]" : "[改第一名]"}
                          </span>
                        ) : null}
                      </div>
                    </button>
                  )
                })}
              </div>

              {coref.cumulativeSteps.length > 0 ? (
                <div style={{ marginTop: 12 }}>
                  <div className="li2-metric-label" style={{ marginBottom: 6 }}>
                    {en ? "Exact multi-head recorded presets:" : "真实多头连关快照（点击直达）："}
                  </div>
                  <div className="li2-chip-row">
                    {coref.cumulativeSteps.map((step, i) => {
                      const active =
                        step.removedHeads.length === state.ablatedHeads.length &&
                        step.removedHeads.every((h) => ablatedSet.has(h))
                      return (
                        <button
                          key={`cum-${i}`}
                          type="button"
                          className="li2-pill-btn"
                          aria-pressed={active}
                          onClick={() => onStateChange({ ablatedHeads: [...step.removedHeads] })}
                        >
                          <span style={{ fontFamily: "var(--li2-mono)" }}>
                            {step.removedHeads.join("+")}
                          </span>
                          <span style={{ fontSize: 10.5, opacity: 0.78 }}>
                            → {displayTok(step.top1Tok)}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                </div>
              ) : null}

              <div className="li2-bars" style={{ marginTop: 12 }}>
                {ablatedResult.top5.map((cand, idx) => {
                  const isRef = cand.tok === coref.referentToken
                  const isFlippedTop = idx === 0 && cand.tok !== coref.baseTop1
                  return (
                    <div
                      key={`${cand.id}-${idx}`}
                      className={`li2-bar-row ${isFlippedTop ? "is-wrong" : isRef ? "is-target" : ""}`}
                    >
                      <span className="li2-bar-tok">
                        <span className="li2-bar-rank">{idx + 1}</span>
                        <span>{displayTok(cand.tok)}</span>
                      </span>
                      <div className="li2-bar-track">
                        <div
                          className={`li2-bar-fill ${isFlippedTop ? "is-red" : isRef ? "is-green" : ""}`}
                          style={{ width: `${Math.max(cand.p > 0 ? 1.5 : 0, cand.p * 100)}%` }}
                        />
                      </div>
                      <span className="li2-bar-pct">{fmtPct(cand.p, 1)}</span>
                    </div>
                  )
                })}
              </div>

              <div className="li2-callout" style={{ marginTop: 10 }}>
                <span className="li2-callout-dot" />
                <span>{en ? ablatedResult.noteEn : ablatedResult.noteZh}</span>
              </div>

              {/* Poem special case sub-card */}
              <div className="li2-card-sub" style={{ marginTop: 12, borderColor: "rgba(137, 180, 207, 0.24)" }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6, flexWrap: "wrap" }}>
                  <strong style={{ fontSize: 12.5, color: "var(--li2-blue)" }}>
                    {en
                      ? `Poem special case: ${coref.poemSpecialCase.head}`
                      : `诗句特例：${coref.poemSpecialCase.head}`}
                  </strong>
                  <span className="li2-badge is-blue">
                    {en ? "Poem only, not general" : "仅限诗句，非通则"}
                  </span>
                </div>
                <div style={{ fontFamily: "var(--li2-mono)", fontSize: 12, marginTop: 6, color: "var(--li2-ink)" }}>
                  {`${coref.poemSpecialCase.baseTop1} ${fmtPct(coref.poemSpecialCase.baseProb, 1)} → ${fmtPct(coref.poemSpecialCase.targetProbAfter, 1)} (${en ? "top-1 becomes" : "第一名变"} ${displayTok(coref.poemSpecialCase.ablatedTop1)} ${fmtPct(coref.poemSpecialCase.ablatedProb, 1)})`}
                </div>
                <div style={{ fontSize: 11.5, color: "var(--li2-ink-muted)", marginTop: 4, lineHeight: 1.5 }}>
                  {en ? coref.poemSpecialCase.noteEn : coref.poemSpecialCase.note}
                </div>
              </div>
            </div>

            {/* (B) Highlight Attention Heads */}
            <div className="li2-card li2-col-highlight">
              <div className="li2-card-head" style={{ marginBottom: 10 }}>
                <div>
                  <div className="li2-kicker" style={{ color: "var(--li2-amber)" }}>
                    (B) ATTENTION BRIGHTNESS · NOT CAUSAL
                  </div>
                  <h3 className="li2-title" style={{ fontSize: 15 }}>
                    {en ? "Brightest attention heads (layers 7–13)" : "高注意力高亮头（看起来最亮）"}
                  </h3>
                </div>
                <span className="li2-badge is-amber">
                  {en ? "Correlation ≠ causation" : "亮 ≠ 因果关键"}
                </span>
              </div>

              <div className="li2-callout is-amber" style={{ marginBottom: 12 }}>
                <span className="li2-callout-dot" />
                <span>{en ? coref.warningEn : coref.warningZh}</span>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {coref.highlightHeads.map((hh) => (
                  <div key={hh.head} className="li2-highlight-item">
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                      <strong style={{ fontFamily: "var(--li2-mono)", fontSize: 13.5, color: "var(--li2-amber)" }}>
                        {hh.head}
                        <span style={{ fontSize: 11, color: "var(--li2-ink-dim)", marginLeft: 6 }}>
                          L{hh.layer} · H{hh.headIdx}
                        </span>
                      </strong>
                      <span className="li2-badge is-amber">
                        {fmtPct(hh.weightOnReferent, 1)}
                      </span>
                    </div>
                    <div className="li2-bar-track" style={{ marginTop: 7, height: 8 }}>
                      <div
                        className="li2-bar-fill is-amber"
                        style={{ width: `${Math.max(4, hh.weightOnReferent * 100)}%` }}
                      />
                    </div>
                    <div style={{ fontSize: 11.5, color: "var(--li2-ink-muted)", marginTop: 6, lineHeight: 1.5 }}>
                      {en ? hh.noteEn : hh.note}
                    </div>
                  </div>
                ))}
              </div>

              {coref.extraStories.length > 0 ? (
                <div className="li2-card-sub" style={{ marginTop: 12 }}>
                  <div className="li2-metric-label" style={{ marginBottom: 6 }}>
                    {en ? "Additional recorded story checks" : "其他实测故事例句核对"}
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                    {coref.extraStories.slice(0, 3).map((st, idx) => (
                      <div
                        key={`st-${idx}`}
                        style={{
                          fontSize: 11.5,
                          lineHeight: 1.45,
                          color: "var(--li2-ink-muted)",
                          paddingBottom: 6,
                          borderBottom:
                            idx < Math.min(coref.extraStories.length, 3) - 1
                              ? "1px solid rgba(137, 180, 207, 0.1)"
                              : "none",
                        }}
                      >
                        <div style={{ color: "var(--li2-ink)" }}>{st.prompt}</div>
                        <div style={{ fontFamily: "var(--li2-mono)", marginTop: 2, fontSize: 11 }}>
                          {`base: ${displayTok(st.baseTop1)} (${fmtPct(st.baseTop1Prob, 1)}) · ${en ? "flipped heads" : "改答头数"}: ${st.nChangedTop1}`}
                          {st.l2h5Alone
                            ? ` · L2H5→${displayTok(st.l2h5Alone.top1Tok)}(${fmtPct(st.l2h5Alone.top1Prob, 1)})`
                            : ""}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

      {/* 06: CALIBRATION & OVERCONFIDENCE */}
      {activeTab === "calibrate" ? (
        <div className="li2-panel" role="tabpanel">
          <div className="li2-takeaway">
            <span>
              {en
                ? "Flat = rarely seen, Sharp ≠ always right"
                : "平 = 见得少，尖 ≠ 一定对"}
            </span>
          </div>

          <div className="li2-grid-4">
            {calCases.map((c) => {
              const selected = activeCal?.id === c.id
              const tone = calBadgeTone(c.kind)
              return (
                <button
                  key={c.id}
                  type="button"
                  className={`li2-cal-card is-${c.kind}`}
                  aria-pressed={selected}
                  onClick={() => onStateChange({ calId: c.id })}
                >
                  <span className={`li2-badge ${tone}`}>{en ? c.badgeEn : c.badgeZh}</span>
                  <div style={{ fontSize: 13.5, fontWeight: 600, color: "var(--li2-ink)", lineHeight: 1.35 }}>
                    {c.query}
                  </div>
                  <div style={{ fontFamily: "var(--li2-mono)", fontSize: 12, color: "var(--li2-ink-muted)" }}>
                    {`→ ${displayTok(c.top1.tok)} · ${fmtPct(c.top1.p, 1)}`}
                  </div>
                  <div style={{ fontFamily: "var(--li2-mono)", fontSize: 11, color: "var(--li2-ink-dim)" }}>
                    {`H = ${fmtNum(c.entropyBits, 2)} bit`}
                  </div>
                </button>
              )
            })}
          </div>

          {activeCal ? (
            <div className="li2-card">
              <div className="li2-card-head">
                <div>
                  <div className="li2-kicker">
                    {`06 · ${activeCal.kind.toUpperCase()} CASE`}
                  </div>
                  <h2 className="li2-title">{activeCal.query}</h2>
                  <p className="li2-subtitle">
                    {en ? activeCal.expectedNoteEn : activeCal.expectedNoteZh}
                  </p>
                </div>
                <span className={`li2-badge ${calBadgeTone(activeCal.kind)}`} style={{ fontSize: 12.5 }}>
                  {en ? activeCal.badgeEn : activeCal.badgeZh}
                </span>
              </div>

              <div className="li2-frame-box" style={{ marginBottom: 12 }}>
                <div style={{ fontSize: 11, color: "var(--li2-ink-dim)", marginBottom: 4 }}>
                  {en
                    ? `Base model prompt (demo frame ${activeCal.frameTokens} tok + query = ${activeCal.promptTokens} tok total):`
                    : `基础模型完整输入（示范框架 ${activeCal.frameTokens} 词元，合计 ${activeCal.promptTokens} 词元）：`}
                </div>
                {activeCal.frame ? <span className="li2-frame-tag">{activeCal.frame}</span> : null}
                <span className="li2-query-tag">{activeCal.query}</span>
              </div>

              <div className="li2-metrics" style={{ marginBottom: 12 }}>
                <div className="li2-metric">
                  <div className="li2-metric-label">{en ? "Top-1 Prediction" : "第一名输出"}</div>
                  <div
                    className={`li2-metric-val ${
                      activeCal.kind === "confident-wrong"
                        ? "is-red"
                        : activeCal.kind === "famous"
                          ? "is-green"
                          : "is-amber"
                    }`}
                  >
                    {displayTok(activeCal.top1.tok)}
                  </div>
                  <div className="li2-metric-sub">ID {activeCal.top1.id}</div>
                </div>
                <div className="li2-metric">
                  <div className="li2-metric-label">{en ? "Top-1 Probability" : "第一名概率"}</div>
                  <div className="li2-metric-val is-blue">{fmtPct(activeCal.top1.p, 1)}</div>
                  <div className="li2-metric-sub">
                    {activeCal.top1.p > 0.6
                      ? en ? "High peak" : "高尖峰"
                      : en ? "Flat / dispersed" : "扁平分散"}
                  </div>
                </div>
                <div className="li2-metric">
                  <div className="li2-metric-label">{en ? "Entropy (bits)" : "分布熵（比特）"}</div>
                  <div className="li2-metric-val is-amber">{fmtNum(activeCal.entropyBits, 2)}</div>
                  <div className="li2-metric-sub">
                    {activeCal.entropyBits < 2
                      ? en ? "Sharp peak" : "尖分布"
                      : en ? "Flat spread" : "平分布"}
                  </div>
                </div>
                <div className="li2-metric">
                  <div className="li2-metric-label">{en ? "Prompt Tokens" : "输入词元数"}</div>
                  <div className="li2-metric-val">{activeCal.promptTokens}</div>
                  <div className="li2-metric-sub">
                    {en ? `frame: ${activeCal.frameTokens}` : `含框架 ${activeCal.frameTokens}`}
                  </div>
                </div>
              </div>

              {activeCal.barePrompt && activeCal.bareTop1 ? (
                <div className="li2-callout is-amber" style={{ marginBottom: 12 }}>
                  <span className="li2-callout-dot" />
                  <span>
                    {en
                      ? `Without demo frame — bare prompt “${activeCal.barePrompt}” outputs “${displayTok(activeCal.bareTop1.tok)}” at ${fmtPct(activeCal.bareTop1.p, 1)}${activeCal.bareEntropyBits !== undefined ? ` (H=${fmtNum(activeCal.bareEntropyBits, 2)} bit)` : ""}. Showing the frame matters for base models.`
                      : `去掉示范框架后，裸问「${activeCal.barePrompt}」第一名会变成「${displayTok(activeCal.bareTop1.tok)}」（${fmtPct(activeCal.bareTop1.p, 1)}${activeCal.bareEntropyBits !== undefined ? `，熵 ${fmtNum(activeCal.bareEntropyBits, 2)} 比特` : ""}）。所以展示基础模型必须把示范框架摊在明面上。`}
                  </span>
                </div>
              ) : null}

              {activeCal.kind === "confident-wrong" ? (
                <div className="li2-callout is-red" style={{ marginBottom: 12 }}>
                  <span className="li2-callout-dot" />
                  <span>
                    {en
                      ? "A sharp peak with low entropy only reflects how concentrated the score distribution is—not factual accuracy."
                      : "高概率与低熵只说明输出分布很集中，不代表答案正确。"}
                  </span>
                </div>
              ) : null}

              {activeCal.top10.length > 0 ? (
                <div className="li2-bars">
                  {activeCal.top10.map((cand, idx) => {
                    const maxP = Math.max(0.05, ...activeCal.top10.map((c) => c.p))
                    const fillTone =
                      activeCal.kind === "confident-wrong" && idx === 0
                        ? "is-red"
                        : activeCal.kind === "famous" && idx === 0
                          ? "is-green"
                          : activeCal.kind === "fabricated"
                            ? "is-amber"
                            : ""
                    const rowTone =
                      activeCal.kind === "confident-wrong" && idx === 0
                        ? "is-wrong"
                        : activeCal.kind === "famous" && idx === 0
                          ? "is-target"
                          : ""
                    return (
                      <div key={`${cand.id}-${idx}`} className={`li2-bar-row ${rowTone}`}>
                        <span className="li2-bar-tok">
                          <span className="li2-bar-rank">{idx + 1}</span>
                          <span>{displayTok(cand.tok)}</span>
                        </span>
                        <div className="li2-bar-track">
                          <div
                            className={`li2-bar-fill ${fillTone}`}
                            style={{ width: `${Math.max(cand.p > 0 ? 1.5 : 0, (cand.p / maxP) * 100)}%` }}
                          />
                        </div>
                        <span className="li2-bar-pct">{fmtPct(cand.p, 2)}</span>
                      </div>
                    )
                  })}
                </div>
              ) : (
                <div className="li2-callout">
                  <span className="li2-callout-dot" />
                  <span>
                    {en
                      ? "Only the top-1 recorded summary exists for this recheck trace."
                      : "该复核记录仅包含第一名摘要统计，未额外补造候选行。"}
                  </span>
                </div>
              )}
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  )
}
