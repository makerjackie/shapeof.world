import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { GuideTour, GUIDE_REPLAY_EVENT } from '~/components/experiences/GuideTour'
import { useI18n } from '~/i18n/index'
import { useExperienceI18n } from '~/i18n/experience'
import { isWorldPaused } from '~/lib/world-playback'
import {
  DEFAULT_IMMUNE_STATE,
  formatDayHour,
  readImmuneStateFromSearch,
  sampleAtHour,
  simulateImmuneTimeline,
  TOTAL_HOURS,
  writeImmuneStateToSearch,
  type ImmuneScale,
  type ViralDose,
} from './kinetics'
import { loadMolecularBundle, type LoadedMolecularBundle } from './molecularData'
import { ImmuneScene } from './SceneView'
import { KineticsChart } from './KineticsChart'
import './styles/ImmuneSystem.css'

const TOUR_STEPS = [
  {
    scale: 'tissue' as ImmuneScale,
    hour: 4,
    vaccinated: false,
    title: '第 0 天：黏膜破防与序幕',
    body: '病毒颗粒首先停靠在呼吸道黏膜上皮表面，通过膜融合或内吞跨过细胞膜进入胞质。这一步发生后的数小时内，局部哨兵率先警觉。',
  },
  {
    scale: 'cell' as ImmuneScale,
    hour: 14,
    vaccinated: false,
    title: '先天免疫：巨噬细胞吞噬',
    body: '头 24 小时里，巨噬细胞伸出伪足一口吞掉游离病毒，并释放干扰素信号拖慢病毒扩散，为适应性免疫争取宝贵窗口。',
  },
  {
    scale: 'tissue' as ImmuneScale,
    hour: 52,
    vaccinated: false,
    title: '树突细胞迁移与淋巴结亮起',
    body: '树突状细胞携带着病毒抗原片段沿淋巴管赶往附近淋巴结，生发中心被点亮，被选中的极少数细胞开始一变二、二变四克隆扩增。',
  },
  {
    scale: 'cell' as ImmuneScale,
    hour: 84,
    vaccinated: false,
    title: '双线协同：辅助 T 与杀伤 T 细胞',
    body: 'CD4+ 辅助 T 细胞释放细胞因子指挥全局；CD8+ 杀伤性 T 细胞直接贴近受感染细胞，清除藏着病毒工厂的宿主细胞。',
  },
  {
    scale: 'molecular' as ImmuneScale,
    hour: 132,
    vaccinated: false,
    title: '分子尺度：抗体成群卡住刺突蛋白',
    body: '浆细胞释放出大量 Y 形 IgG 抗体。镜头切入分子尺度，可以看到抗体结合位点锁住刺突蛋白 RBD，物理阻断它再结合 ACE2 受体。',
  },
  {
    scale: 'cell' as ImmuneScale,
    hour: 28,
    vaccinated: true,
    title: '疫苗的意义：二次回忆免疫',
    body: '切换到“已接种”状态对比虚线：事先留存的记忆 B/T 细胞无需从零筛选，抗体浪潮提前爆发，病毒峰值被明显压低。',
  },
] as const

const DISCUSSION_QUESTIONS = [
  {
    q: '为什么感染后的头 2 天病毒量仍在上升，即使巨噬细胞已经开始工作？',
    note: '对比先天免疫（通用但缺乏针对性增殖）与适应性免疫（需要克隆筛选与扩增时间）的滞后差异。',
  },
  {
    q: '如果一个人已经打过疫苗，第 1 天到第 3 天的抗体曲线与未接种者有何不同？这对应哪类细胞？',
    note: '观察已接种模式下虚线与实线抗体斜率，联系记忆 B/T 细胞的快速二次激活。',
  },
  {
    q: '为什么清除细胞内病毒既需要抗体，也需要杀伤性 T 细胞？',
    note: '抗体主要在细胞外液中和游离颗粒，已跨膜进入胞质的病毒工厂需要 CD8+ T 细胞识别并清除。',
  },
] as const

const PHASE_COPY = {
  innate: { tag: '0–24 h', name: '先天免疫爆发' },
  expansion: { tag: '2–4 d', name: '呈递与扩增' },
  clearance: { tag: '5–7 d', name: '抗体浪潮清除' },
} as const

export function ImmuneSystem({ controls }: { controls: ExperienceControls }) {
  const { locale } = useI18n()
  const tx = useExperienceI18n()
  const english = locale === 'en'

  const initial = useMemo(() => {
    if (typeof window === 'undefined') return DEFAULT_IMMUNE_STATE
    return { ...DEFAULT_IMMUNE_STATE, ...readImmuneStateFromSearch(window.location.search) }
  }, [])

  const [scale, setScale] = useState<ImmuneScale>(initial.scale)
  const [hour, setHour] = useState<number>(initial.hour)
  const [dose, setDose] = useState<ViralDose>(initial.dose)
  const [vaccinated, setVaccinated] = useState<boolean>(initial.vaccinated)
  const [speed, setSpeed] = useState<number>(initial.speed)
  const [playing, setPlaying] = useState<boolean>(initial.playing)
  const [panelOpen, setPanelOpen] = useState<boolean>(false)
  const [showQuestions, setShowQuestions] = useState<boolean>(false)
  const [copied, setCopied] = useState<boolean>(false)
  const [resetSignal, setResetSignal] = useState<number>(0)
  const [reducedMotion, setReducedMotion] = useState<boolean>(false)
  const [cleanMode] = useState<boolean>(() => typeof window !== "undefined" && new URLSearchParams(window.location.search).get("clean") === "1")
  const [molecularBundle, setMolecularBundle] = useState<LoadedMolecularBundle>({
    igg1Hzh: null,
    rbd7Knb: null,
    isRealPdb: false,
  })

  const interactedRef = useRef(false)
  const interact = useCallback(() => {
    if (!interactedRef.current) {
      interactedRef.current = true
      controls.registerInteraction()
    }
  }, [controls])

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const sync = () => setReducedMotion(mq.matches)
    sync()
    mq.addEventListener?.('change', sync)
    return () => mq.removeEventListener?.('change', sync)
  }, [])

  useEffect(() => {
    let alive = true
    void loadMolecularBundle().then((bundle) => {
      if (alive) setMolecularBundle(bundle)
    })
    return () => {
      alive = false
    }
  }, [])

  // Precompute active timeline and opposite vaccination comparison timeline
  const timeline = useMemo(() => simulateImmuneTimeline({ dose, vaccinated }), [dose, vaccinated])
  const compareTimeline = useMemo(() => simulateImmuneTimeline({ dose, vaccinated: !vaccinated }), [dose, vaccinated])
  const sample = useMemo(() => sampleAtHour(timeline, hour), [timeline, hour])

  // Playback loop (respects reducedMotion & global world pause)
  useEffect(() => {
    if (!playing || reducedMotion || isWorldPaused()) return
    let raf = 0
    let last = performance.now()
    let accum = 0
    let pending = 0
    const tick = (now: number) => {
      const dt = (now - last) / 1000
      last = now
      if (!isWorldPaused()) {
        accum += dt
        pending += dt
        if (accum >= 0.1) {
          const step = pending
          accum = 0
          pending = 0
          setHour((prev) => {
            const next = (prev + Math.min(step, 0.25) * speed * 4.0) >= TOTAL_HOURS ? 0 : (prev + Math.min(step, 0.25) * speed * 4.0)
            if (next >= TOTAL_HOURS) return 0
            return next
          })
        }
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [playing, speed, reducedMotion])

  // Sync URL query params for instant shareable states (debounced lightly)
  useEffect(() => {
    if (typeof window === 'undefined') return
    const timer = window.setTimeout(() => {
      const next = writeImmuneStateToSearch(
        { scale, hour, dose, vaccinated, speed, playing },
        window.location.search,
      )
      const url = `${window.location.pathname}${next}${window.location.hash}`
      window.history.replaceState(null, '', url)
    }, 180)
    return () => window.clearTimeout(timer)
  }, [scale, Math.round(hour), dose, vaccinated, speed, playing])

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return
      if (e.code === 'Space') {
        e.preventDefault()
        setPlaying((p) => !p)
        interact()
      } else if (e.key === '1') {
        setScale('tissue')
        interact()
      } else if (e.key === '2') {
        setScale('cell')
        interact()
      } else if (e.key === '3') {
        setScale('molecular')
        interact()
      } else if (e.key === 'ArrowRight') {
        setPlaying(false)
        setHour((h) => Math.min(TOTAL_HOURS, h + 6))
        interact()
      } else if (e.key === 'ArrowLeft') {
        setPlaying(false)
        setHour((h) => Math.max(0, h - 6))
        interact()
      } else if (e.key.toLowerCase() === 'r') {
        setResetSignal((n) => n + 1)
        interact()
      } else if (e.key.toLowerCase() === 'v') {
        setVaccinated((v) => !v)
        interact()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [interact])

  const copyShareLink = useCallback(async () => {
    interact()
    const search = writeImmuneStateToSearch(
      { scale, hour, dose, vaccinated, speed, playing },
      typeof window !== 'undefined' ? window.location.search : '',
    )
    const fullUrl = typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}${search}`
      : ''
    try {
      await navigator.clipboard.writeText(fullUrl)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      setCopied(false)
    }
  }, [scale, hour, dose, vaccinated, speed, playing, interact])

  const phaseMeta = PHASE_COPY[sample.phase]
  const peakDeltaLog10 = Math.max(0, compareTimeline.peakViralLog10 - timeline.peakViralLog10)
  const peakFoldLower = peakDeltaLog10 > 0.05 ? Math.round(Math.pow(10, peakDeltaLog10)) : 0

  return (
    <div className="im-world" data-scale={scale} data-phase={sample.phase} data-clean={cleanMode ? "true" : undefined}>
      <div className="im-stage">
        <ImmuneScene
          scale={scale}
          sample={sample}
          vaccinated={vaccinated}
          playing={playing}
          reducedMotion={reducedMotion}
          resetSignal={resetSignal}
          molecularBundle={molecularBundle}
          showLabels={!cleanMode}
          english={english}
          onInteract={interact}
        />
      </div>

      {/* Minimal top-left title overlay */}
      <header className="im-title">
        <p className="im-eyebrow">
          <span>{tx('暗场显微观察')}</span>
          <span className="im-dot">·</span>
          <span>{phaseMeta.tag} {tx(phaseMeta.name)}</span>
        </p>
        <h1>{tx('病毒入侵后的 7 天免疫大战')}</h1>
        <p className="im-subtitle">
          {tx('在组织、细胞与分子三个尺度之间切换，看先天防线如何把接力棒交给抗体与记忆细胞。')}
        </p>
      </header>

      {/* Left precision scale switcher */}
      <nav className="im-scales" aria-label={tx('切换观察尺度')}>
        {(
          [
            ['tissue', '01', '组织尺度', '黏膜与淋巴结'],
            ['cell', '02', '细胞尺度', '吞噬与呈递'],
            ['molecular', '03', '分子尺度', '1HZH × 7KNB'],
          ] as const
        ).map(([id, idx, name, sub]) => (
          <button
            key={id}
            type="button"
            aria-pressed={scale === id}
            onClick={() => {
              setScale(id)
              interact()
            }}
          >
            <small>{idx}</small>
            <span>
              <strong>{tx(name)}</strong>
              <em>{tx(sub)}</em>
            </span>
          </button>
        ))}
        <button
          type="button"
          className="im-reset-btn"
          onClick={() => {
            setResetSignal((n) => n + 1)
            interact()
          }}
        >
          {tx('重置视角')}
        </button>
      </nav>

      {/* Right scientific instrument panel (collapsible on narrow screens) */}
      <aside className={`im-panel${panelOpen ? ' im-panel-open' : ''}`}>
        <button
          type="button"
          className="im-panel-toggle"
          aria-expanded={panelOpen}
          onClick={() => setPanelOpen((o) => !o)}
        >
          <span>{tx('实验与动力学面板')}</span>
          <span className="im-mono">{formatDayHour(hour, english)} {panelOpen ? '−' : '+'}</span>
        </button>

        <div className="im-panel-body">
          <div className="im-metrics">
            <div>
              <span>{tx('病毒载量')}</span>
              <strong className="im-mono im-crimson">{sample.viralLog10.toFixed(1)} <small>log₁₀</small></strong>
            </div>
            <div>
              <span>{tx('杀伤 T 细胞')}</span>
              <strong className="im-mono im-cyan">{Math.round(sample.tKiller * 100)}%</strong>
            </div>
            <div>
              <span>{tx('中和抗体')}</span>
              <strong className="im-mono im-gold">{Math.round(sample.antibody * 100)}%</strong>
            </div>
          </div>

          <div className="im-control-block">
            <div className="im-label-row">
              <span>{tx('免疫记忆状态')}</span>
              <small>{vaccinated ? tx('二次回忆反应') : tx('初次免疫反应')}</small>
            </div>
            <div className="im-seg">
              <button
                type="button"
                aria-pressed={!vaccinated}
                onClick={() => {
                  setVaccinated(false)
                  interact()
                }}
              >
                {tx('未接种')}
              </button>
              <button
                type="button"
                aria-pressed={vaccinated}
                onClick={() => {
                  setVaccinated(true)
                  interact()
                }}
              >
                {tx('已接种疫苗')}
              </button>
            </div>
            {vaccinated && peakDeltaLog10 > 0.05 && (
              <p className="im-delta-note">
                {english
                  ? `Recall lowers illustrative peak by −${peakDeltaLog10.toFixed(1)} log₁₀ (~${peakFoldLower}× lower) vs naive (dashed).`
                  : `回忆免疫较未接种虚线降低 ${peakDeltaLog10.toFixed(1)} log₁₀（约 ${peakFoldLower}× 更低）` }
              </p>
            )}
          </div>

          <div className="im-control-block">
            <div className="im-label-row">
              <span>{tx('初始病毒剂量')}</span>
              <small>{tx('调整第 0 天入侵规模')}</small>
            </div>
            <div className="im-seg im-seg-3">
              {(['low', 'medium', 'high'] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  aria-pressed={dose === d}
                  onClick={() => {
                    setDose(d)
                    interact()
                  }}
                >
                  {tx(d === 'low' ? '低' : d === 'medium' ? '中' : '高')}
                </button>
              ))}
            </div>
          </div>

          <KineticsChart
            timeline={timeline}
            compareTimeline={compareTimeline}
            hour={hour}
            onScrub={(h) => {
              setPlaying(false)
              setHour(h)
              interact()
            }}
            tx={tx}
            english={english}
          />

          <details className="im-more">
            <summary>{tx("说明与课堂")}</summary>
            <div className="im-sub-note">
              <strong>{tx("第 0 天序幕（膜融合/内吞）")}</strong>
              <p>{tx("病毒跨过呼吸道黏膜上皮细胞膜进入胞质是这场七天攻防的起点。本世界为独立重建，概念与站内细胞膜进入示意相衔接。")}</p>
            </div>
            <div className="im-actions-row">
              <button type="button" onClick={copyShareLink}>
                {copied ? tx("已复制分享链接") : tx("复制当前状态链接")}
              </button>
              <button
                type="button"
                aria-expanded={showQuestions}
                onClick={() => {
                  setShowQuestions((prev) => !prev)
                  interact()
                }}
              >
                {tx("课堂讨论题 (3)")}
              </button>
            </div>
            {showQuestions && (
              <div className="im-questions">
                {DISCUSSION_QUESTIONS.map((item, idx) => (
                  <article key={idx}>
                    <h4>0{idx + 1}. {tx(item.q)}</h4>
                    <p>{tx(item.note)}</p>
                  </article>
                ))}
              </div>
            )}
            <p className="im-disclaimer">
              {molecularBundle.isRealPdb
                ? tx("典型急性呼吸道病毒教学示意，不构成医疗建议（动力学参考甲流模型，非个体临床拟合）；分子尺度渲染真实 PDB 1HZH（抗 HIV-1 b12 典型人 IgG1 模板）配对 7KNB 刺突 RBD/ACE2（CC0），非特异中和克隆。")
                : tx("典型急性呼吸道病毒教学示意，不构成医疗建议（动力学参考甲流模型，非个体临床拟合）；真实 PDB 1HZH / 7KNB 骨架数据加载中。")}
            </p>
          </details>

          <p className="im-micro-caveat">
            {tx("非医疗建议 · 示意模型 · PDB 1HZH/7KNB (CC0)")}
          </p>
        </div>
      </aside>

      {/* Bottom timeline transport bar */}
      <footer className="im-timeline">
        <div className="im-transport">
          <button
            type="button"
            className="im-play-btn"
            aria-label={tx(playing ? '暂停时间轴' : '播放时间轴')}
            onClick={() => {
              setPlaying((p) => !p)
              interact()
            }}
          >
            {playing ? 'II' : '▶'}
            <span>{tx(playing ? '暂停' : '播放')}</span>
          </button>
          <span className="im-clock im-mono">{formatDayHour(hour, english)}</span>
          <label className="im-speed">
            <span>{tx('倍率')}</span>
            <select
              aria-label={tx('播放倍率')}
              value={speed}
              onChange={(e) => {
                setSpeed(Number(e.target.value))
                interact()
              }}
            >
              {[0.5, 1, 2, 4].map((n) => (
                <option key={n} value={n}>{n}×</option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="im-tour-btn"
            onClick={() => {
              window.dispatchEvent(new CustomEvent(GUIDE_REPLAY_EVENT, { detail: { worldId: 'immune-system' } }))
              interact()
            }}
          >
            {tx('导览')}
          </button>
        </div>

        <label className="im-scrub">
          <span className="sr-only">{tx('拖动七天时间轴')}</span>
          <input
            type="range"
            min={0}
            max={TOTAL_HOURS}
            step={1}
            value={Math.round(hour)}
            aria-label={tx('拖动七天时间轴')}
            onChange={(e) => {
              setPlaying(false)
              setHour(Number(e.target.value))
              interact()
            }}
          />
          <div className="im-ticks">
            {[0, 1, 2, 3, 4, 5, 6, 7].map((d) => (
              <span key={d}>{english ? `D${d}` : `第${d}天`}</span>
            ))}
          </div>
        </label>
      </footer>

      <p className="im-hint">
        {tx('拖动旋转 · 滚轮缩放 · 1/2/3 切换尺度 · 空格播放/暂停 · V 切换疫苗 · R 重置视角')}
      </p>

      <GuideTour
        worldId="immune-system"
        steps={TOUR_STEPS.map((st) => ({
          title: tx(st.title),
          body: tx(st.body),
          durationMs: 11000,
          action: () => {
            setScale(st.scale)
            setHour(st.hour)
            setVaccinated(st.vaccinated)
            setPlaying(false)
          },
        }))}
        placement="stage"
        kicker={tx('7 天攻防导览')}
        exitLabel={tx('结束导览')}
        stagePlan={[
          { position: 'bottom-left', mobilePosition: 'top-left', tone: 'light', treatment: 'caption', width: 'narrow' },
        ]}
      />
    </div>
  )
}
