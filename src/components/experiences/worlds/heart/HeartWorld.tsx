import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { GuideTour, GUIDE_REPLAY_EVENT } from '~/components/experiences/GuideTour'
import { useIncomingShareState, useShareableState } from '~/components/experiences/useShareableState'
import { readBoolean, readNumber, readOption, withShareState } from '~/lib/share-state'
import { useExperienceI18n } from '~/i18n/experience'
import { HeartAudio } from './audio'
import { EcgStrip } from './parts/EcgStrip'
import { HeartScene } from './parts/HeartScene'
import {
  buildShareState,
  CARDIAC_PARTS,
  CUT_PRESET_ANGLES,
  describeRbcLoopStop,
  DISCUSSION_QUESTIONS,
  evaluateCardiacFrame,
  parseHeartShareState,
  RHYTHM_MODES,
  TOUR_STEPS,
  type CardiacFrame,
  type CardiacPartId,
  type CutPreset,
  type HeartState,
  type OcclusionMode,
  type RhythmMode,
  type ViewMode,
} from './model'
import './styles/HeartWorld.css'

const RHYTHM_OPTIONS: { id: RhythmMode; label: string }[] = [
  { id: 'sinus', label: '正常窦性' },
  { id: 'afib', label: '房颤' },
  { id: 'vtach', label: '室速' },
  { id: 'avblock', label: '房室阻滞 2:1' },
]

const OCCLUSION_OPTIONS: { id: OcclusionMode; label: string }[] = [
  { id: 'none', label: '无堵塞' },
  { id: 'lad', label: '前降支 LAD' },
  { id: 'rca', label: '右冠 RCA' },
  { id: 'lcx', label: '回旋支 LCX' },
]

const CUT_OPTIONS: { id: Exclude<CutPreset, 'custom'>; label: string }[] = [
  { id: 'coronal', label: '冠状剖面' },
  { id: 'four-chamber', label: '四腔切面' },
  { id: 'sagittal', label: '矢状剖面' },
  { id: 'transverse', label: '横切面' },
  { id: 'whole', label: '完整外观' },
]

const VIEW_OPTIONS: { id: ViewMode; label: string }[] = [
  { id: 'cutaway', label: '剖面心脏' },
  { id: 'circulation', label: '体肺双循环' },
  { id: 'rbc-ride', label: '红细胞视角' },
]

export function HeartWorld({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n()
  const incoming = useIncomingShareState()
  const [state, setState] = useState<HeartState>(() => {
    const base = parseHeartShareState(incoming)
    return {
      ...base,
      heartRate: Math.round(readNumber(incoming, 'hr', base.heartRate, { min: 45, max: 180 })),
      showConduction: readBoolean(incoming, 'sc', base.showConduction),
      showFlow: readBoolean(incoming, 'sf', base.showFlow),
      showCoronary: readBoolean(incoming, 'co', base.showCoronary),
      rhythm: readOption(incoming, 'rh', RHYTHM_MODES, base.rhythm),
    }
  })
  const [playing, setPlaying] = useState(
    () => !(typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches),
  )
  const [soundOn, setSoundOn] = useState(false)
  const [ecgSource, setEcgSource] = useState<'live' | 'ptbxl'>('live')
  const [panelOpen, setPanelOpen] = useState(() => (typeof window !== 'undefined' ? window.innerWidth >= 1340 : false))
  const [hudHidden, setHudHidden] = useState(false)
  const [anatomyMode, setAnatomyMode] = useState<'hra' | 'procedural'>('procedural')
  const [hraReady, setHraReady] = useState(false)
  const [resetNonce, setResetNonce] = useState(0)
  const [rbcT, setRbcT] = useState(0)

  const initialFrame = useMemo(
    () => evaluateCardiacFrame(0.22, 0, state.heartRate, state.rhythm, state.occlusion),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )
  const frameRef = useRef<CardiacFrame>(initialFrame)
  const [hudFrame, setHudFrame] = useState<CardiacFrame>(initialFrame)
  const audioRef = useRef<HeartAudio | null>(null)

  const packedShare = useShareableState({
    state: buildShareState(state),
    summary: `${state.heartRate} bpm · ${state.rhythm} · ${state.occlusion}`,
  })

  // Keep browser URL bar in sync so copying the link shares the exact state
  useEffect(() => {
    if (typeof window === 'undefined') return
    const timer = window.setTimeout(() => {
      const nextUrl = withShareState(window.location.href, packedShare)
      if (nextUrl !== window.location.href) {
        window.history.replaceState(window.history.state, '', nextUrl)
      }
    }, 120)
    return () => window.clearTimeout(timer)
  }, [packedShare])

  useEffect(() => {
    const audio = new HeartAudio()
    audioRef.current = audio
    return () => {
      audio.dispose()
      audioRef.current = null
    }
  }, [])

  useEffect(() => {
    audioRef.current?.setEnabled(soundOn)
  }, [soundOn])

  useEffect(() => {
    if (typeof window === 'undefined') return
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onChange = () => {
      if (mq.matches) setPlaying(false)
    }
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  const interact = useCallback(() => {
    controls.registerInteraction()
  }, [controls])

  const handleFrame = useCallback((frame: CardiacFrame, loopT: number) => {
    frameRef.current = frame
    setHudFrame(frame)
    setRbcT(loopT)
  }, [])

  const handleValveSound = useCallback((sound: 'S1' | 'S2') => {
    if (sound === 'S1') audioRef.current?.playS1(1)
    else audioRef.current?.playS2(0.95)
  }, [])

  const selectPart = useCallback(
    (part: CardiacPartId | null) => {
      setState((prev) => ({ ...prev, selectedPart: prev.selectedPart === part ? null : part }))
      interact()
    },
    [interact],
  )

  const setView = useCallback(
    (view: ViewMode) => {
      setState((prev) => ({ ...prev, view }))
      interact()
    },
    [interact],
  )

  const setCutPreset = useCallback(
    (preset: Exclude<CutPreset, 'custom'>) => {
      setState((prev) => ({ ...prev, cut: { preset, ...CUT_PRESET_ANGLES[preset] } }))
      interact()
    },
    [interact],
  )

  const toggleSound = useCallback(() => {
    setSoundOn((s) => !s)
    interact()
  }, [interact])

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (target && /INPUT|SELECT|TEXTAREA/i.test(target.tagName)) return
      if (e.code === 'Space') {
        e.preventDefault()
        setPlaying((p) => !p)
      } else if (e.key === '1') {
        setView('cutaway')
      } else if (e.key === '2') {
        setView('circulation')
      } else if (e.key === '3') {
        setView('rbc-ride')
      } else if (e.key === 'c' || e.key === 'C') {
        const order: Exclude<CutPreset, 'custom'>[] = ['coronal', 'four-chamber', 'sagittal', 'transverse', 'whole']
        setState((prev) => {
          const idx = order.indexOf(prev.cut.preset === 'custom' ? 'coronal' : prev.cut.preset)
          const next = order[(idx + 1) % order.length]
          return { ...prev, cut: { preset: next, ...CUT_PRESET_ANGLES[next] } }
        })
      } else if (e.key === 'm' || e.key === 'M') {
        setSoundOn((s) => !s)
      } else if (e.key === 'r' || e.key === 'R') {
        setResetNonce((n) => n + 1)
      } else if (e.key === 'h' || e.key === 'H') {
        setHudHidden((h) => !h)
      } else if (e.key === 'ArrowRight') {
        setState((prev) => ({ ...prev, heartRate: Math.min(175, prev.heartRate + 5) }))
        interact()
      } else if (e.key === 'ArrowLeft') {
        setState((prev) => ({ ...prev, heartRate: Math.max(50, prev.heartRate - 5) }))
        interact()
      } else if (e.key === 'g' || e.key === 'G') {
        window.dispatchEvent(new CustomEvent(GUIDE_REPLAY_EVENT, { detail: { worldId: 'heart' } }))
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [setView, interact])

  const selectedPartInfo = state.selectedPart ? CARDIAC_PARTS[state.selectedPart] : null
  const rbcStop = describeRbcLoopStop(rbcT)

  const guideSteps = useMemo(
    () =>
      TOUR_STEPS.map((step) => ({
        title: tx(step.title),
        body: tx(step.body),
        durationMs: step.durationMs,
        action: () => {
          setState((prev) => ({
            ...prev,
            view: step.view,
            rhythm: step.rhythm ?? prev.rhythm,
            occlusion: step.occlusion ?? prev.occlusion,
            cut: step.cutPreset && step.cutPreset !== 'custom' ? { preset: step.cutPreset, ...CUT_PRESET_ANGLES[step.cutPreset] } : prev.cut,
            showConduction: step.showConduction ?? prev.showConduction,
            showFlow: step.showFlow ?? prev.showFlow,
            showCoronary: step.showCoronary ?? prev.showCoronary,
            selectedPart: step.part === undefined ? prev.selectedPart : step.part,
          }))
          setPlaying(true)
        },
      })),
    [tx],
  )

  return (
    <div className={`heart-world${hudHidden ? ' heart-hud-hidden' : ''}`}>
      <HeartScene
        state={state}
        playing={playing}
        anatomyMode={anatomyMode}
        resetNonce={resetNonce}
        frameRef={frameRef}
        onFrame={handleFrame}
        onValveSound={handleValveSound}
        onSelectPart={selectPart}
        onInteract={interact}
        onHraReady={setHraReady}
      />

      {hudHidden && (
        <button type="button" className="heart-restore-hud" onClick={() => setHudHidden(false)}>
          {tx('显示界面')}
        </button>
      )}

      {!hudHidden && (
        <>
          {/* Compact Top-Left Vital Telemetry */}
          <div className="heart-telemetry" aria-live="polite">
            <div className="heart-kicker">
              <span>{tx('三维剖面心脏')}</span>
              <span className={`heart-sound-dot${hudFrame.sound !== 'none' ? ' is-active' : ''}`}>
                {hudFrame.sound === 'S1' ? 'S1' : hudFrame.sound === 'S2' ? 'S2' : '—'}
              </span>
            </div>
            <div className="heart-vitals">
              <div className="heart-vital">
                <strong>{hudFrame.effectiveBpm}</strong>
                <span>BPM</span>
              </div>
              <div className="heart-vital">
                <strong>{hudFrame.cardiacOutputLpm.toFixed(1)}</strong>
                <span>L/min</span>
              </div>
              <div className="heart-vital">
                <strong>{hudFrame.ejectionFractionPct}%</strong>
                <span>EF</span>
              </div>
              <div className="heart-vital heart-vital-phase">
                <strong>{tx(hudFrame.phaseLabel)}</strong>
                <span>
                  LV {hudFrame.lvPressureMmHg} · Ao {hudFrame.aoPressureMmHg} mmHg
                </span>
              </div>
            </div>
            {state.view === 'rbc-ride' && (
              <div className={`heart-ride-chip is-${rbcStop.oxygen}`}>
                <span className="heart-ride-dot" />
                {tx(rbcStop.label)}
              </div>
            )}
            <div className="heart-disclaimer">
              {tx('非医疗建议 · 生理时序动画演示 · 红蓝为惯例示意色')}
            </div>
          </div>

          {/* Floating Selected Part Inspector Pill */}
          {selectedPartInfo && (
            <div className="heart-part-card">
              <div className="heart-part-card-head">
                <strong>{tx(selectedPartInfo.name)}</strong>
                <button
                  type="button"
                  className="heart-icon-x"
                  onClick={() => setState((prev) => ({ ...prev, selectedPart: null }))}
                  aria-label={tx('关闭说明')}
                >
                  ×
                </button>
              </div>
              <p>{tx(selectedPartInfo.note)}</p>
              <div className="heart-part-metrics">{tx(selectedPartInfo.metrics)}</div>
            </div>
          )}

          {/* Collapsible Right Instrument Panel */}
          <aside className={`heart-panel${panelOpen ? ' is-open' : ''}`}>
            <button
              type="button"
              className="heart-panel-toggle"
              aria-expanded={panelOpen}
              onClick={() => {
                setPanelOpen((o) => !o)
                interact()
              }}
            >
              {tx('控制台')}
              <span>{panelOpen ? '−' : '+'}</span>
            </button>

            {panelOpen && (
              <div className="heart-panel-body">
                <section className="heart-ctrl-group">
                  <div className="heart-ctrl-label">
                    <span>{tx('心率')}</span>
                    <output>{state.heartRate} bpm</output>
                  </div>
                  <input
                    type="range"
                    min={50}
                    max={175}
                    step={1}
                    value={state.heartRate}
                    aria-label={tx('心率')}
                    onChange={(e) => {
                      setState((prev) => ({ ...prev, heartRate: Number(e.target.value) }))
                      interact()
                    }}
                  />
                  <div className="heart-quick-row">
                    {[
                      { label: tx('静息'), bpm: 62 },
                      { label: tx('常态'), bpm: 75 },
                      { label: tx('快走'), bpm: 112 },
                      { label: tx('冲刺'), bpm: 162 },
                    ].map((p) => (
                      <button
                        key={p.bpm}
                        type="button"
                        className="heart-mini-btn"
                        aria-pressed={Math.abs(state.heartRate - p.bpm) <= 2}
                        onClick={() => {
                          setState((prev) => ({ ...prev, heartRate: p.bpm }))
                          interact()
                        }}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </section>

                <section className="heart-ctrl-group">
                  <div className="heart-ctrl-label">
                    <span>{tx('心律')}</span>
                  </div>
                  <div className="heart-grid-2">
                    {RHYTHM_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        className="heart-seg-btn"
                        aria-pressed={state.rhythm === opt.id}
                        onClick={() => {
                          setState((prev) => ({ ...prev, rhythm: opt.id }))
                          interact()
                        }}
                      >
                        {tx(opt.label)}
                      </button>
                    ))}
                  </div>
                </section>

                <section className="heart-ctrl-group">
                  <div className="heart-ctrl-label">
                    <span>{tx('冠状动脉堵塞')}</span>
                  </div>
                  <div className="heart-grid-2">
                    {OCCLUSION_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        className="heart-seg-btn"
                        aria-pressed={state.occlusion === opt.id}
                        onClick={() => {
                          setState((prev) => ({ ...prev, occlusion: opt.id }))
                          interact()
                        }}
                      >
                        {tx(opt.label)}
                      </button>
                    ))}
                  </div>
                </section>

                <section className="heart-ctrl-group">
                  <div className="heart-ctrl-label">
                    <span>{tx('实时剖切平面')}</span>
                  </div>
                  <div className="heart-wrap-row">
                    {CUT_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        className="heart-mini-btn"
                        aria-pressed={state.cut.preset === opt.id}
                        onClick={() => setCutPreset(opt.id)}
                      >
                        {tx(opt.label)}
                      </button>
                    ))}
                  </div>
                  <details className="heart-details" style={{ marginTop: 6, borderTop: 0, paddingTop: 2 }}>
                    <summary>{tx('微调剖切角度')}</summary>
                  <div className="heart-slider-sub">
                    <span>{tx('深度')}</span>
                    <input
                      type="range"
                      min={-1.0}
                      max={1.8}
                      step={0.02}
                      value={state.cut.depth}
                      aria-label={tx('剖切深度')}
                      onChange={(e) => {
                        const depth = Number(e.target.value)
                        setState((prev) => ({
                          ...prev,
                          cut: { ...prev.cut, preset: 'custom', depth },
                        }))
                        interact()
                      }}
                    />
                  </div>
                  <div className="heart-slider-sub">
                    <span>{tx('方位角')}</span>
                    <input
                      type="range"
                      min={-180}
                      max={180}
                      step={2}
                      value={state.cut.azimuthDeg}
                      aria-label={tx('剖切方位角')}
                      onChange={(e) => {
                        const azimuthDeg = Number(e.target.value)
                        setState((prev) => ({
                          ...prev,
                          cut: { ...prev.cut, preset: 'custom', azimuthDeg },
                        }))
                        interact()
                      }}
                    />
                  </div>
                  <div className="heart-slider-sub">
                    <span>{tx('俯仰')}</span>
                    <input
                      type="range"
                      min={-80}
                      max={80}
                      step={2}
                      value={state.cut.tiltDeg}
                      aria-label={tx('剖切俯仰角')}
                      onChange={(e) => {
                        const tiltDeg = Number(e.target.value)
                        setState((prev) => ({
                          ...prev,
                          cut: { ...prev.cut, preset: 'custom', tiltDeg },
                        }))
                        interact()
                      }}
                    />
                  </div>
                  </details>
                </section>

                <section className="heart-ctrl-group">
                  <div className="heart-ctrl-label">
                    <span>{tx('图层与慢放')}</span>
                    <output>{state.slowMo.toFixed(2)}×</output>
                  </div>
                  <div className="heart-toggle-row">
                    <button
                      type="button"
                      className="heart-mini-btn"
                      aria-pressed={state.showConduction}
                      onClick={() => {
                        setState((prev) => ({ ...prev, showConduction: !prev.showConduction }))
                        interact()
                      }}
                    >
                      {tx('电传导')}
                    </button>
                    <button
                      type="button"
                      className="heart-mini-btn"
                      aria-pressed={state.showFlow}
                      onClick={() => {
                        setState((prev) => ({ ...prev, showFlow: !prev.showFlow }))
                        interact()
                      }}
                    >
                      {tx('血流')}
                    </button>
                    <button
                      type="button"
                      className="heart-mini-btn"
                      aria-pressed={state.showCoronary}
                      onClick={() => {
                        setState((prev) => ({ ...prev, showCoronary: !prev.showCoronary }))
                        interact()
                      }}
                    >
                      {tx('冠脉')}
                    </button>
                  </div>
                  {hraReady && (
                    <button
                      type="button"
                      className="heart-mini-btn"
                      style={{ width: '100%', marginBottom: 6 }}
                      aria-pressed={anatomyMode === 'hra'}
                      onClick={() => {
                        setAnatomyMode((m) => {
                          const next = m === 'hra' ? 'procedural' : 'hra'
                          setState((prev) => ({
                            ...prev,
                            cut: next === 'hra'
                              ? { preset: 'whole', ...CUT_PRESET_ANGLES.whole }
                              : { preset: 'coronal', ...CUT_PRESET_ANGLES.coronal },
                          }))
                          return next
                        })
                        interact()
                      }}
                    >
                      {anatomyMode === 'hra' ? tx('模型：HuBMAP HRA 真实解剖') : tx('模型：教学厚壁剖面示意')}
                    </button>
                  )}
                  <input
                    type="range"
                    min={0.25}
                    max={1.5}
                    step={0.05}
                    value={state.slowMo}
                    aria-label={tx('播放倍速')}
                    onChange={(e) => {
                      setState((prev) => ({ ...prev, slowMo: Number(e.target.value) }))
                      interact()
                    }}
                  />
                </section>

                <details className="heart-details">
                  <summary>{tx('课堂讨论（3 题）')}</summary>
                  <ol className="heart-q-list">
                    {DISCUSSION_QUESTIONS.map((q, idx) => (
                      <li key={idx}>
                        <strong>{tx(q.prompt)}</strong>
                        <span>{tx(q.hint)}</span>
                      </li>
                    ))}
                  </ol>
                </details>

                <details className="heart-details">
                  <summary>{tx('科学说明与来源')}</summary>
                  <p>{tx('跳动、瓣膜开合与电传导路径均按教科书生理时序驱动，为教学示意，不构成医疗诊断或建议。')}</p>
                  <p>{tx('血流红蓝配色仅为生理教科书惯例示意，非血液真实光学外观。')}</p>
                  <p>{tx('真实参考心电波形源自 PhysioNet PTB-XL v1.0.3（CC BY 4.0）。')}</p>
                  <p>{tx('真实心脏腔室与瓣膜网格源自 HuBMAP Human Reference Atlas（CC BY 4.0，已减面优化）。')}</p>
                </details>
              </div>
            )}
          </aside>

          {/* Bottom Compact Instrument Dock (ECG + Transport + Views) */}
          <div className="heart-dock">
            <div className="heart-dock-controls">
              <div className="heart-view-tabs" role="tablist" aria-label={tx('观察视角')}>
                {VIEW_OPTIONS.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    role="tab"
                    aria-selected={state.view === v.id}
                    className="heart-tab-btn"
                    onClick={() => setView(v.id)}
                  >
                    {tx(v.label)}
                  </button>
                ))}
              </div>
              <div className="heart-transport">
                <button
                  type="button"
                  className="heart-chip-btn"
                  onClick={() => {
                    setPlaying((p) => !p)
                    interact()
                  }}
                >
                  {playing ? tx('暂停') : tx('继续')}
                </button>
                <button
                  type="button"
                  className="heart-chip-btn"
                  aria-pressed={soundOn}
                  onClick={toggleSound}
                >
                  {soundOn ? tx('心音开') : tx('心音')}
                </button>
                <button
                  type="button"
                  className="heart-chip-btn"
                  onClick={() => {
                    setResetNonce((n) => n + 1)
                    interact()
                  }}
                >
                  {tx('复位')}
                </button>
                <button
                  type="button"
                  className="heart-chip-btn"
                  onClick={() => {
                    window.dispatchEvent(new CustomEvent(GUIDE_REPLAY_EVENT, { detail: { worldId: 'heart' } }))
                    interact()
                  }}
                >
                  {tx('导览')}
                </button>
                <button
                  type="button"
                  className="heart-chip-btn"
                  onClick={() => setHudHidden(true)}
                  title={tx('隐藏界面 (H)')}
                >
                  {tx('净屏')}
                </button>
              </div>
            </div>

            <EcgStrip
              frameRef={frameRef}
              rhythm={state.rhythm}
              sourceMode={ecgSource}
              onToggleSource={() => {
                setEcgSource((m) => (m === 'live' ? 'ptbxl' : 'live'))
                interact()
              }}
              playing={playing}
            />
          </div>
        </>
      )}

      <GuideTour
        worldId="heart"
        steps={guideSteps}
        placement="stage"
        kicker={tx('看懂一颗心脏')}
        exitLabel={tx('结束导览')}
        stagePlan={[{ position: 'top-left', mobilePosition: 'top-left', tone: 'light', treatment: 'caption', width: 'narrow' }]}
      />
    </div>
  )
}
