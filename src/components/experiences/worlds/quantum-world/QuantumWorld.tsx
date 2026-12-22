import './styles/QuantumWorld.css'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowCounterClockwise,
  Atom,
  Eraser,
  Pause,
  PencilSimple,
  Play,
  Question,
  SlidersHorizontal,
  X,
} from '@phosphor-icons/react'

import type { ExperienceControls } from '~/components/ExperienceShell'
import { GuideTour, replayGuide, type GuideStep } from '~/components/experiences/GuideTour'
import { useExperienceI18n } from '~/i18n/experience'

import {
  ORBITAL_CATALOG,
  barrierTransmission,
  getOrbitalMeta,
  type OrbitalId,
  type SimulationPreset,
  type SlitMode,
  type TDSLMetrics,
} from './quantum-physics'
import {
  QuantumWorldRenderer,
  type QuantumMode,
} from './quantum-renderer'

const WORLD_ID = 'quantum-world'

const VALID_MODES = new Set<QuantumMode>(['double-slit', 'tunneling', 'hydrogen'])
const VALID_ORBITALS = new Set<OrbitalId>(ORBITAL_CATALOG.map((o) => o.id))

function readInitialParams() {
  if (typeof window === 'undefined') {
    return {
      mode: 'double-slit' as QuantumMode,
      slitMode: 'double' as SlitMode,
      barrierRatio: 1.15,
      orbitalId: 'dipole' as OrbitalId,
      sliceEnabled: false,
    }
  }
  const sp = new URLSearchParams(window.location.search)
  const rawMode = sp.get('mode') as QuantumMode | null
  const mode: QuantumMode = rawMode && VALID_MODES.has(rawMode) ? rawMode : 'double-slit'
  const slitMode: SlitMode = sp.get('slit') === 'single' ? 'single' : 'double'
  const rawBarrier = Number(sp.get('barrier'))
  const barrierRatio = Number.isFinite(rawBarrier) && rawBarrier >= 0.25 && rawBarrier <= 2.6
    ? rawBarrier
    : 1.15
  const rawOrbital = sp.get('orbital') as OrbitalId | null
  const orbitalId: OrbitalId = rawOrbital && VALID_ORBITALS.has(rawOrbital) ? rawOrbital : 'dipole'
  const sliceEnabled = sp.get('slice') === '1'
  return { mode, slitMode, barrierRatio, orbitalId, sliceEnabled }
}

function writeUrlParams(
  mode: QuantumMode,
  slitMode: SlitMode,
  barrierRatio: number,
  orbitalId: OrbitalId,
) {
  if (typeof window === 'undefined') return
  const url = new URL(window.location.href)
  url.searchParams.set('mode', mode)
  if (mode === 'double-slit') {
    url.searchParams.set('slit', slitMode)
    url.searchParams.delete('barrier')
    url.searchParams.delete('orbital')
  } else if (mode === 'tunneling') {
    url.searchParams.set('barrier', barrierRatio.toFixed(2))
    url.searchParams.delete('slit')
    url.searchParams.delete('orbital')
  } else {
    url.searchParams.set('orbital', orbitalId)
    url.searchParams.delete('slit')
    url.searchParams.delete('barrier')
  }
  window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`)
}

const DEFAULT_METRICS: TDSLMetrics = {
  time: 0,
  norm: 1,
  energy: 6.48,
  reflectedProb: 0,
  insideProb: 0,
  transmittedProb: 0,
  analyticalTransmission: barrierTransmission(6.48, 1.15 * 6.48, 1.0),
  detectorMax: 0,
}

export function QuantumWorld({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n()
  const mountRef = useRef<HTMLDivElement | null>(null)
  const rendererRef = useRef<QuantumWorldRenderer | null>(null)

  const initial = useMemo(readInitialParams, [])
  const [mode, setMode] = useState<QuantumMode>(initial.mode)
  const [preset, setPreset] = useState<SimulationPreset>(
    initial.mode === 'tunneling'
      ? 'tunneling'
      : initial.slitMode === 'single'
        ? 'single-slit'
        : 'double-slit',
  )
  const [slitMode, setSlitMode] = useState<SlitMode>(initial.slitMode)
  const [slitSeparation, setSlitSeparation] = useState(3.8)
  const [barrierRatio, setBarrierRatio] = useState(initial.barrierRatio)
  const [barrierWidth, setBarrierWidth] = useState(1.0)
  const [orbitalId, setOrbitalId] = useState<OrbitalId>(initial.orbitalId)
  const [sliceEnabled, setSliceEnabled] = useState(initial.sliceEnabled)
  const [slicePos, setSlicePos] = useState(0)
  const [showPhase, setShowPhase] = useState(true)
  const [drawMode, setDrawMode] = useState(false)
  const [playing, setPlaying] = useState(true)
  const [panelOpen, setPanelOpen] = useState(false)
  const [reducedMotion, setReducedMotion] = useState(false)
  const [metrics, setMetrics] = useState<TDSLMetrics>(DEFAULT_METRICS)

  const register = useCallback(() => {
    controls.registerInteraction()
  }, [controls])

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    setReducedMotion(mq.matches)
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  // Mount Three.js renderer once
  useEffect(() => {
    const container = mountRef.current
    if (!container) return

    const instance = new QuantumWorldRenderer(
      container,
      {
        mode: initial.mode,
        preset: initial.mode === 'tunneling'
          ? 'tunneling'
          : initial.slitMode === 'single'
            ? 'single-slit'
            : 'double-slit',
        slitMode: initial.slitMode,
        slitSeparation: 3.8,
        barrierRatio: initial.barrierRatio,
        barrierWidth: 1.0,
        orbitalId: initial.orbitalId,
        sliceEnabled: initial.sliceEnabled,
        slicePos: 0,
        showPhase: true,
        drawMode: false,
        playing: true,
        reducedMotion: typeof window !== 'undefined'
          && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
      },
      {
        onMetrics: (m) => setMetrics(m),
        onInteract: () => controls.registerInteraction(),
      },
    )
    rendererRef.current = instance

    return () => {
      instance.dispose()
      rendererRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Sync React state -> renderer
  useEffect(() => {
    rendererRef.current?.updateState({
      mode,
      preset,
      slitMode,
      slitSeparation,
      barrierRatio,
      barrierWidth,
      orbitalId,
      sliceEnabled,
      slicePos,
      showPhase,
      drawMode,
      playing,
      reducedMotion,
    })
  }, [
    mode,
    preset,
    slitMode,
    slitSeparation,
    barrierRatio,
    barrierWidth,
    orbitalId,
    sliceEnabled,
    slicePos,
    showPhase,
    drawMode,
    playing,
    reducedMotion,
  ])

  // Sync shareable URL parameters
  useEffect(() => {
    writeUrlParams(mode, slitMode, barrierRatio, orbitalId)
  }, [mode, slitMode, barrierRatio, orbitalId])

  const switchMode = useCallback((next: QuantumMode) => {
    register()
    setMode(next)
    setDrawMode(false)
    if (next === 'tunneling') {
      setPreset('tunneling')
    } else if (next === 'double-slit') {
      setPreset(slitMode === 'single' ? 'single-slit' : 'double-slit')
    }
  }, [register, slitMode])

  const handleRelaunch = useCallback(() => {
    register()
    rendererRef.current?.relaunch(drawMode)
    setPlaying(true)
  }, [drawMode, register])

  // Keyboard shortcuts: 1/2/3 mode, Space play/pause, R relaunch, Esc close drawer first
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return
      }
      if (e.key === 'Escape' && panelOpen) {
        e.stopPropagation()
        e.preventDefault()
        setPanelOpen(false)
        return
      }
      if (e.key === '1') {
        switchMode('double-slit')
      } else if (e.key === '2') {
        switchMode('tunneling')
      } else if (e.key === '3') {
        switchMode('hydrogen')
      } else if (e.key === ' ') {
        e.preventDefault()
        register()
        setPlaying((p) => !p)
      } else if (e.key === 'r' || e.key === 'R') {
        handleRelaunch()
      }
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [handleRelaunch, panelOpen, register, switchMode])

  const guideSteps: Array<GuideStep> = useMemo(() => [
    {
      title: tx('一束波，同时穿过两条缝'),
      body: tx('这里没有预先画好的动画。二维含时薛定谔方程正在网格上逐帧演化，青紫金三色对应波函数相位，起伏高度代表概率密度 |ψ|²。'),
      action: () => {
        setMode('double-slit')
        setSlitMode('double')
        setPreset('double-slit')
      },
    },
    {
      title: tx('合上一条缝，条纹立刻消失'),
      body: tx('把双缝切换为单缝，后方探测屏上的明暗干涉条纹随即退化为单一衍射峰。干涉来自两条路径概率幅的叠加。'),
      action: () => {
        setMode('double-slit')
        setSlitMode('single')
        setPreset('single-slit')
      },
    },
    {
      title: tx('撞上更高的墙，也能渗过去'),
      body: tx('琥珀色势垒高于波包能量（V₀ > E）。经典粒子会被全部弹回，而量子波在势垒内部指数衰减，并在右侧析出真实的透射波包。'),
      action: () => {
        setMode('tunneling')
        setPreset('tunneling')
        setBarrierRatio(1.15)
        setBarrierWidth(1.0)
      },
    },
    {
      title: tx('不是迷你太阳系'),
      body: tx('真实氢原子核外电子不是绕圈飞的小球，而是弥散在三维空间里的概率云。点击「切片」即可看到 2s 或 3d 内部的径向节面。'),
      action: () => {
        setMode('hydrogen')
        setOrbitalId('2s')
        setSliceEnabled(true)
      },
    },
    {
      title: tx('叠加态让电子云自己呼吸'),
      body: tx('当 1s 与 2p₀ 按不同能级频率叠加，概率密度就会在正负两极之间周期振荡——这正是原子吸收与辐射光子的量子机制。'),
      action: () => {
        setMode('hydrogen')
        setOrbitalId('dipole')
        setSliceEnabled(false)
      },
    },
    {
      title: tx('亲手改写势场'),
      body: tx('回到双缝或势阱模式，开启「画势垒」就能直接在光学平台上拖出障碍墙，实时观察波包怎样绕射、反射与干涉。'),
      action: () => {
        setMode('double-slit')
        setSlitMode('double')
        setPreset('double-slit')
      },
    },
  ], [tx])

  const orbitalMeta = getOrbitalMeta(orbitalId)
  const measuredTPct = (metrics.transmittedProb * 100).toFixed(1)
  const analyticalTPct = (metrics.analyticalTransmission * 100).toFixed(1)
  const reflectedPct = (metrics.reflectedProb * 100).toFixed(1)

  return (
    <div className="qw-root" data-mode={mode}>
      <div
        ref={mountRef}
        className={`qw-canvas-host${drawMode && mode !== 'hydrogen' ? ' is-drawing' : ''}`}
        aria-label={tx('量子力学三维实时模拟光学平台')}
      />

      {/* Razor-thin telemetry badge (offset safely below ExperienceShell topbar) */}
      <aside className="qw-hud-telemetry" aria-live="polite">
        <div className="qw-telemetry-eyebrow">
          <span className="qw-dot" />
          {mode === 'double-slit'
            ? tx(preset === 'well' ? '二维方势阱 · 驻波复苏' : slitMode === 'double' ? '2D TDSE · 双缝干涉' : '2D TDSE · 单缝衍射')
            : mode === 'tunneling'
              ? tx('2D TDSE · 势垒隧穿')
              : `${tx('氢原子云')} · ${orbitalMeta.label}`}
        </div>
        <div className="qw-telemetry-metrics">
          {mode === 'double-slit' && (
            <>
              <span className="qw-metric">
                <span className="qw-metric-k">{tx('时间')}</span>
                <span className="qw-metric-v">{metrics.time.toFixed(2)}</span>
              </span>
              <span className="qw-metric-sep" />
              <span className="qw-metric">
                <span className="qw-metric-k">{tx('缝距')}</span>
                <span className="qw-metric-v">{slitSeparation.toFixed(1)}</span>
              </span>
              <span className="qw-metric-sep" />
              <span className="qw-metric">
                <span className="qw-metric-k">{tx(preset === 'well' ? '范数' : '存留')}</span>
                <span className="qw-metric-v">{metrics.norm.toFixed(3)}</span>
              </span>
            </>
          )}
          {mode === 'tunneling' && (
            <>
              <span className="qw-metric">
                <span className="qw-metric-k">V₀/E</span>
                <span className="qw-metric-v is-gold">{barrierRatio.toFixed(2)}</span>
              </span>
              <span className="qw-metric-sep" />
              <span className="qw-metric">
                <span className="qw-metric-k">{tx('实测透射')}</span>
                <span className="qw-metric-v is-cyan">{measuredTPct}%</span>
              </span>
              <span className="qw-metric-sep" />
              <span className="qw-metric">
                <span className="qw-metric-k" title={tx('一维单色平面波公式；二维高斯波包存在动量展宽，V₀≈E 附近略有差异')}>{tx('1D解析 T')}</span>
                <span className="qw-metric-v is-gold">{analyticalTPct}%</span>
              </span>
              <span className="qw-metric-sep" />
              <span className="qw-metric">
                <span className="qw-metric-k">{tx('反射')}</span>
                <span className="qw-metric-v">{reflectedPct}%</span>
              </span>
            </>
          )}
          {mode === 'hydrogen' && (
            <>
              <span className="qw-metric">
                <span className="qw-metric-k">{tx('态')}</span>
                <span className="qw-metric-v is-cyan">{orbitalMeta.formula}</span>
              </span>
              <span className="qw-metric-sep" />
              <span className="qw-metric">
                <span className="qw-metric-k">{tx('单位')}</span>
                <span className="qw-metric-v">ħ = m = a₀ = 1</span>
              </span>
            </>
          )}
        </div>
      </aside>

      {/* Subtle corner hint when drawing walls */}
      {drawMode && mode !== 'hydrogen' && (
        <div className="qw-draw-banner">
          <PencilSimple size={14} weight="bold" />
          <span>{tx('在光学平台上拖动绘制势垒墙 · Shift 擦除')}</span>
        </div>
      )}

      {/* Compact slide-out control drawer (collapsed on landing for unobstructed hero!) */}
      {panelOpen && (
        <section className="qw-drawer" role="dialog" aria-label={tx('实验参数')}>
          <header className="qw-drawer-head">
            <span>{tx('实验参数')}</span>
            <button
              type="button"
              className="qw-icon-btn"
              onClick={() => setPanelOpen(false)}
              aria-label={tx('关闭参数面板')}
            >
              <X size={15} weight="bold" />
            </button>
          </header>

          {mode === 'double-slit' && (
            <div className="qw-drawer-body">
              <div className="qw-group">
                <div className="qw-label">{tx('光栅结构')}</div>
                <div className="qw-chip-row">
                  <button
                    type="button"
                    className={`qw-chip${preset === 'double-slit' && slitMode === 'double' ? ' is-active' : ''}`}
                    onClick={() => {
                      register()
                      setSlitMode('double')
                      setPreset('double-slit')
                    }}
                  >
                    {tx('双缝干涉')}
                  </button>
                  <button
                    type="button"
                    className={`qw-chip${slitMode === 'single' && preset === 'single-slit' ? ' is-active' : ''}`}
                    onClick={() => {
                      register()
                      setSlitMode('single')
                      setPreset('single-slit')
                    }}
                  >
                    {tx('单缝衍射')}
                  </button>
                  <button
                    type="button"
                    className={`qw-chip${preset === 'well' ? ' is-active' : ''}`}
                    onClick={() => {
                      register()
                      setPreset('well')
                    }}
                  >
                    {tx('二维方势阱')}
                  </button>
                </div>
              </div>

              {preset !== 'well' && (
                <label className="qw-slider-row">
                  <div className="qw-slider-meta">
                    <span>{tx('双缝间距 d')}</span>
                    <span className="qw-mono">{slitSeparation.toFixed(1)}</span>
                  </div>
                  <input
                    type="range"
                    min={2.2}
                    max={7.2}
                    step={0.1}
                    value={slitSeparation}
                    disabled={slitMode === 'single'}
                    onChange={(e) => {
                      register()
                      setSlitSeparation(Number(e.target.value))
                    }}
                  />
                </label>
              )}

              <div className="qw-chip-row">
                <button
                  type="button"
                  className={`qw-chip${showPhase ? ' is-active' : ''}`}
                  onClick={() => {
                    register()
                    setShowPhase((v) => !v)
                  }}
                >
                  {tx('相位彩虹色')}
                </button>
                <button
                  type="button"
                  className="qw-chip"
                  onClick={() => {
                    register()
                    rendererRef.current?.clearDetector()
                  }}
                >
                  {tx('清零探测屏')}
                </button>
              </div>

              <div className="qw-chip-row">
                <button
                  type="button"
                  className={`qw-chip${drawMode ? ' is-gold' : ''}`}
                  onClick={() => {
                    register()
                    setDrawMode((v) => !v)
                  }}
                >
                  <PencilSimple size={13} />
                  {tx(drawMode ? '退出画墙' : '手绘势垒')}
                </button>
                <button
                  type="button"
                  className="qw-chip"
                  onClick={() => {
                    register()
                    rendererRef.current?.clearCustomWalls()
                  }}
                >
                  <Eraser size={13} />
                  {tx('清除手绘墙')}
                </button>
              </div>
            </div>
          )}

          {mode === 'tunneling' && (
            <div className="qw-drawer-body">
              <div className="qw-tunnel-compare">
                <div className="qw-stat-card">
                  <span className="qw-stat-label">{tx('实测透射 T')}</span>
                  <span className="qw-stat-value is-cyan">{measuredTPct}%</span>
                </div>
                <div className="qw-stat-card">
                  <span className="qw-stat-label">{tx('解析公式 T')}</span>
                  <span className="qw-stat-value is-gold">{analyticalTPct}%</span>
                </div>
              </div>

              <label className="qw-slider-row">
                <div className="qw-slider-meta">
                  <span>{tx('势垒高度 V₀ / E')}</span>
                  <span className="qw-mono is-gold">{barrierRatio.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={0.35}
                  max={2.2}
                  step={0.05}
                  value={barrierRatio}
                  onChange={(e) => {
                    register()
                    setBarrierRatio(Number(e.target.value))
                  }}
                />
              </label>

              <label className="qw-slider-row">
                <div className="qw-slider-meta">
                  <span>{tx('势垒厚度 a')}</span>
                  <span className="qw-mono">{barrierWidth.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={0.5}
                  max={2.1}
                  step={0.05}
                  value={barrierWidth}
                  onChange={(e) => {
                    register()
                    setBarrierWidth(Number(e.target.value))
                  }}
                />
              </label>

              <div className="qw-group">
                <div className="qw-label">{tx('快速预设')}</div>
                <div className="qw-chip-row">
                  {[
                    { r: 0.72, w: 1.0, label: '越垒 0.72' },
                    { r: 1.15, w: 1.0, label: '隧穿 1.15' },
                    { r: 1.55, w: 0.9, label: '强衰减 1.55' },
                  ].map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      className={`qw-chip${Math.abs(barrierRatio - p.r) < 0.04 ? ' is-active' : ''}`}
                      onClick={() => {
                        register()
                        setBarrierRatio(p.r)
                        setBarrierWidth(p.w)
                        rendererRef.current?.relaunch(false)
                        setPlaying(true)
                      }}
                    >
                      {tx(p.label)}
                    </button>
                  ))}
                </div>
              </div>

              <div className="qw-chip-row">
                <button
                  type="button"
                  className={`qw-chip${showPhase ? ' is-active' : ''}`}
                  onClick={() => {
                    register()
                    setShowPhase((v) => !v)
                  }}
                >
                  {tx('相位彩虹色')}
                </button>
                <button
                  type="button"
                  className="qw-chip"
                  onClick={() => {
                    register()
                    rendererRef.current?.resetCamera()
                  }}
                >
                  {tx('重置视角')}
                </button>
              </div>
            </div>
          )}

          {mode === 'hydrogen' && (
            <div className="qw-drawer-body">
              <div className="qw-group">
                <div className="qw-label">{tx('本征轨道与叠加态')}</div>
                <div className="qw-orbital-grid">
                  {ORBITAL_CATALOG.map((orb) => (
                    <button
                      key={orb.id}
                      type="button"
                      className={`qw-chip${orbitalId === orb.id ? ' is-active' : ''}${orb.isSuperposition ? ' is-span2' : ''}`}
                      onClick={() => {
                        register()
                        setOrbitalId(orb.id)
                      }}
                    >
                      {orb.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="qw-chip-row">
                <button
                  type="button"
                  className={`qw-chip${sliceEnabled ? ' is-gold' : ''}`}
                  onClick={() => {
                    register()
                    setSliceEnabled((v) => !v)
                  }}
                >
                  {tx(sliceEnabled ? '关闭剖面切片' : '剖面切片')}
                </button>
                <button
                  type="button"
                  className={`qw-chip${showPhase ? ' is-active' : ''}`}
                  onClick={() => {
                    register()
                    setShowPhase((v) => !v)
                  }}
                >
                  {tx('相位符号色')}
                </button>
              </div>

              {sliceEnabled && (
                <label className="qw-slider-row">
                  <div className="qw-slider-meta">
                    <span>{tx('切片位置')}</span>
                    <span className="qw-mono">{slicePos.toFixed(2)}</span>
                  </div>
                  <input
                    type="range"
                    min={-0.85}
                    max={0.85}
                    step={0.02}
                    value={slicePos}
                    onChange={(e) => {
                      register()
                      setSlicePos(Number(e.target.value))
                    }}
                  />
                </label>
              )}

              <button
                type="button"
                className="qw-chip"
                onClick={() => {
                  register()
                  rendererRef.current?.resetCamera()
                }}
              >
                {tx('重置视角')}
              </button>
            </div>
          )}
        </section>
      )}

      {/* Sleek single-row bottom instrument dock */}
      <nav className="qw-dock" aria-label={tx('量子实验模式')}>
        <div className="qw-mode-tabs">
          <button
            type="button"
            className={`qw-tab${mode === 'double-slit' ? ' is-active' : ''}`}
            onClick={() => switchMode('double-slit')}
          >
            <span className="qw-key">1</span>
            <span>{tx('双缝干涉')}</span>
          </button>
          <button
            type="button"
            className={`qw-tab${mode === 'tunneling' ? ' is-active' : ''}`}
            onClick={() => switchMode('tunneling')}
          >
            <span className="qw-key">2</span>
            <span>{tx('量子隧穿')}</span>
          </button>
          <button
            type="button"
            className={`qw-tab${mode === 'hydrogen' ? ' is-active' : ''}`}
            onClick={() => switchMode('hydrogen')}
          >
            <span className="qw-key">3</span>
            <Atom size={14} weight="bold" />
            <span>{tx('氢原子云')}</span>
          </button>
        </div>

        <span className="qw-dock-sep" />

        <div className="qw-dock-actions">
          <button
            type="button"
            className="qw-icon-btn"
            onClick={() => {
              register()
              setPlaying((p) => !p)
            }}
            title={tx(playing ? '暂停 (Space)' : '继续 (Space)')}
            aria-label={tx(playing ? '暂停' : '继续')}
          >
            {playing ? <Pause size={15} weight="fill" /> : <Play size={15} weight="fill" />}
          </button>
          <button
            type="button"
            className="qw-icon-btn"
            onClick={handleRelaunch}
            title={tx('重发波包 (R)')}
            aria-label={tx('重发波包')}
          >
            <ArrowCounterClockwise size={15} weight="bold" />
          </button>
          {mode !== 'hydrogen' ? (
            <button
              type="button"
              className={`qw-icon-btn${drawMode ? ' is-gold' : ''}`}
              onClick={() => {
                register()
                setDrawMode((v) => !v)
              }}
              title={tx('手绘势垒')}
              aria-label={tx('手绘势垒')}
            >
              <PencilSimple size={15} weight="bold" />
            </button>
          ) : (
            <button
              type="button"
              className={`qw-icon-btn${sliceEnabled ? ' is-gold' : ''}`}
              onClick={() => {
                register()
                setSliceEnabled((v) => !v)
              }}
              title={tx('剖面切片')}
              aria-label={tx('剖面切片')}
            >
              <span className="qw-slice-glyph" aria-hidden="true">◫</span>
            </button>
          )}
          <button
            type="button"
            className={`qw-icon-btn${panelOpen ? ' is-active' : ''}`}
            onClick={() => {
              register()
              setPanelOpen((v) => !v)
            }}
            title={tx('参数')}
            aria-label={tx('实验参数')}
          >
            <SlidersHorizontal size={15} weight="bold" />
          </button>
          <button
            type="button"
            className="qw-icon-btn"
            onClick={() => {
              register()
              setPanelOpen(false); replayGuide(WORLD_ID)
            }}
            title={tx('导览')}
            aria-label={tx('导览')}
          >
            <Question size={15} weight="bold" />
          </button>
        </div>
      </nav>

      <GuideTour
        worldId={WORLD_ID}
        steps={guideSteps}
        defaultOpen={false}
        placement="stage"
        stagePlan={[
          { position: 'top-left', mobilePosition: 'bottom-center', tone: 'dark', width: 'narrow' },
          { position: 'top-left', mobilePosition: 'bottom-center', tone: 'dark', width: 'narrow' },
          { position: 'top-left', mobilePosition: 'bottom-center', tone: 'dark', width: 'narrow' },
          { position: 'top-left', mobilePosition: 'bottom-center', tone: 'dark', width: 'narrow' },
          { position: 'top-left', mobilePosition: 'bottom-center', tone: 'dark', width: 'narrow' },
          { position: 'top-left', mobilePosition: 'bottom-center', tone: 'dark', width: 'narrow' },
        ]}
      />
    </div>
  )
}
