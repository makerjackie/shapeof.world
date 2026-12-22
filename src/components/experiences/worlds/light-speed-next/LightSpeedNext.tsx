import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import type { ExperienceControls } from '~/components/ExperienceShell'
import { GuideTour, type GuideStep } from '~/components/experiences/GuideTour'
import {
  useIncomingShareState,
  useShareableState,
  useShareCapture,
} from '~/components/experiences/useShareableState'
import { useExperienceI18n } from '~/i18n/experience'

import { EvidenceLab } from './RelativityEvidenceLab'
import {
  abeamAberrationAngleRad,
  dopplerFactorFromRestCos,
  lorentzFactor,
  shiftedTemperature,
  terrellRotationAngleRad,
  type TwinDestinationId,
} from './relativity-physics'
import {
  createRelativityRenderer,
  type FlightCameraPreset,
  type RelativityRendererHandle,
} from './relativity-renderer'
import { TwinParadoxView } from './TwinParadoxView'

import './styles/LightSpeedNext.css'

const WORLD_ID = 'light-speed-next'
const DEFAULT_BETA = 0.85

type ViewMode = 'flight' | 'twins' | 'evidence'

const SPEED_PRESETS = [0, 0.5, 0.85, 0.95, 0.995] as const

function parseMode(value: string | undefined): ViewMode {
  if (value === 'twins' || value === 'evidence') return value
  return 'flight'
}

function parseDest(value: string | undefined): TwinDestinationId {
  if (value === 'vega' || value === 'galactic' || value === 'andromeda') return value
  return 'proxima'
}

function parseBeta(value: string | undefined): number {
  const n = Number(value)
  if (!Number.isFinite(n)) return DEFAULT_BETA
  return Math.max(0, Math.min(0.995, n))
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false)
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    setReduced(mq.matches)
    const onChange = (e: MediaQueryListEvent) => setReduced(e.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])
  return reduced
}

export function LightSpeedNext({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n()
  const incoming = useIncomingShareState()
  const reducedMotion = usePrefersReducedMotion()

  const [mode, setMode] = useState<ViewMode>(() => parseMode(incoming.mode))
  const [beta, setBeta] = useState<number>(() => parseBeta(incoming.beta))
  const [relativistic, setRelativistic] = useState<boolean>(() => incoming.rel !== '0')
  const [doppler, setDoppler] = useState<boolean>(true)
  const [cameraPreset, setCameraPreset] = useState<FlightCameraPreset>('cockpit')
  const [destId, setDestId] = useState<TwinDestinationId>(() => parseDest(incoming.dest))
  const [paused, setPaused] = useState<boolean>(false)
  const [renderError, setRenderError] = useState<string | null>(null)
  const [hudCompactOpen, setHudCompactOpen] = useState<boolean>(false)
  const [guideKey, setGuideKey] = useState(0)
  const [guideDefaultOpen, setGuideDefaultOpen] = useState(false)

  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const rendererRef = useRef<RelativityRendererHandle | null>(null)

  const markInteracted = useCallback(() => {
    controls.registerInteraction()
  }, [controls])

  // Publish live URL shareable state
  const shareSummary = useMemo(() => {
    const g = lorentzFactor(beta).toFixed(2)
    return `${mode} · β=${beta.toFixed(3)}c · γ=${g}`
  }, [mode, beta])

  useShareableState({
    state: {
      mode,
      beta: beta.toFixed(3),
      rel: relativistic ? '1' : '0',
      dest: destId,
    },
    summary: shareSummary,
  })

  // Capture live WebGL frame for share cards
  useShareCapture(
    useCallback(() => {
      if (mode !== 'flight') return null
      return rendererRef.current?.captureDataUrl() ?? null
    }, [mode]),
  )

  // Mount / tear down WebGL2 relativistic flight simulator
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    try {
      const handle = createRelativityRenderer(canvas, {
        beta,
        relativistic,
        doppler,
        paused,
        cameraPreset,
        reducedMotion,
      })
      rendererRef.current = handle
      setRenderError(null)
      const onResize = () => handle.resize()
      window.addEventListener('resize', onResize)
      return () => {
        window.removeEventListener('resize', onResize)
        handle.dispose()
        rendererRef.current = null
      }
    } catch (err) {
      setRenderError(err instanceof Error ? err.message : 'WebGL initialization failed')
      return undefined
    }
    // Intentionally initialize renderer once; subsequent state updates push via updateState()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Sync live React controls to Three.js shader uniforms smoothly
  useEffect(() => {
    rendererRef.current?.updateState({
      beta,
      relativistic,
      doppler,
      paused: paused || mode !== 'flight',
      cameraPreset,
      reducedMotion,
    })
  }, [beta, relativistic, doppler, paused, mode, cameraPreset, reducedMotion])

  const handleReset = useCallback(() => {
    setMode('flight')
    setBeta(DEFAULT_BETA)
    setRelativistic(true)
    setDoppler(true)
    setCameraPreset('cockpit')
    setPaused(false)
    rendererRef.current?.resetView()
    markInteracted()
  }, [markInteracted])

  // Keyboard shortcuts: Space pause, 1/2/3 mode, R reset, Esc closes local overlays cleanly
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return

      if (e.key === 'Escape') {
        if (hudCompactOpen) {
          e.stopPropagation()
          e.preventDefault()
          setHudCompactOpen(false)
        }
        return
      }
      if (e.code === 'Space') {
        e.preventDefault()
        setPaused((p) => !p)
        markInteracted()
      } else if (e.key === '1') {
        setMode('flight')
        markInteracted()
      } else if (e.key === '2') {
        setMode('twins')
        markInteracted()
      } else if (e.key === '3') {
        setMode('evidence')
        markInteracted()
      } else if (e.key === 'r' || e.key === 'R') {
        handleReset()
      }
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [hudCompactOpen, handleReset, markInteracted])

  // Live telemetry readouts (Sun-like 5,800 K reference star ahead/astern)
  const telemetry = useMemo(() => {
    const b = relativistic ? beta : 0
    const gamma = lorentzFactor(b)
    const dAhead = dopplerFactorFromRestCos(1, b)
    const dAft = dopplerFactorFromRestCos(-1, b)
    const tNoseK = shiftedTemperature(5800, dAhead)
    const tTailK = shiftedTemperature(5800, dAft)
    const abeamDeg = (abeamAberrationAngleRad(b) * 180) / Math.PI
    const terrellDeg = (terrellRotationAngleRad(b) * 180) / Math.PI
    return { gamma, dAhead, dAft, tNoseK, tTailK, abeamDeg, terrellDeg }
  }, [beta, relativistic])

  const guideSteps = useMemo<Array<GuideStep>>(
    () => [
      {
        title: tx('星光向前坍缩'),
        body: tx('在 0.85c 下，原本位于正侧方 90° 的星光已被光行差压进前方金色圆锥内。拖动画面环顾四周，你会发现身后星空稀疏暗淡。'),
        action: () => {
          setMode('flight')
          setBeta(0.85)
          setRelativistic(true)
          setDoppler(true)
          setCameraPreset('cockpit')
        },
      },
      {
        title: tx('蓝移与红移'),
        body: tx('迎面光波被压缩为灼热蓝白与紫外，尾迹光波拉长为暗红红外。点击「多普勒色移」可单独分离纯几何光行差与颜色变化。'),
        action: () => {
          setMode('flight')
          setBeta(0.95)
          setRelativistic(true)
          setDoppler(true)
          setCameraPreset('cockpit')
        },
      },
      {
        title: tx('看见立方体的背面'),
        body: tx('由于光从更远边角出发得更早，飞掠身旁的立方体并不只是变扁——特雷尔-彭罗斯转动会让原本被遮挡的橙红色背面（REAR）转进视野。'),
        action: () => {
          setMode('flight')
          setBeta(0.88)
          setRelativistic(true)
          setCameraPreset('cube')
        },
      },
      {
        title: tx('牛顿对照视野'),
        body: tx('切回经典牛顿视野，橙红色背面立刻消失，星光铺回均匀球面。再次切回相对论即可直观对比差异。'),
        action: () => {
          setMode('flight')
          setBeta(0.88)
          setRelativistic(false)
          setCameraPreset('cube')
        },
      },
      {
        title: tx('双生子与折返同时面'),
        body: tx('选择比邻星或织女星，观察飞船掉头切换惯性系的一刻，它的「现在线」如何在地球世界线上扫过巨大时间跨度。'),
        action: () => {
          setMode('twins')
          setDestId('vega')
          setBeta(0.9)
        },
      },
      {
        title: tx('真实世界的证据'),
        body: tx('从口袋里的 GPS 卫星（每日净快 +38.7 μs）到穿越 15 km 大气的宇宙线 μ 子，相对论每天都在真实运转。'),
        action: () => {
          setMode('evidence')
        },
      },
    ],
    [tx],
  )

  return (
    <div className="lsn-root" data-mode={mode}>
      {/* Full-bleed WebGL2 3D cockpit canvas (always mounted so mode switching is instant) */}
      <canvas
        ref={canvasRef}
        className="lsn-canvas"
        aria-label={tx('第一人称三维狭义相对论星际航行模拟器')}
        onPointerDown={markInteracted}
      />

      {/* Subtle curved cockpit flight HUD reticle (only in flight mode) */}
      {mode === 'flight' && !renderError && (
        <svg className="lsn-reticle" viewBox="0 0 800 500" aria-hidden="true">
          {/* Hairline curved horizon arcs */}
          <path
            d="M 190 250 A 210 210 0 0 1 255 100"
            fill="none"
            stroke="rgba(255,209,102,0.18)"
            strokeWidth="1"
          />
          <path
            d="M 610 250 A 210 210 0 0 0 545 100"
            fill="none"
            stroke="rgba(255,209,102,0.18)"
            strokeWidth="1"
          />
          <path
            d="M 205 305 A 210 210 0 0 0 265 395"
            fill="none"
            stroke="rgba(124,215,255,0.15)"
            strokeWidth="1"
          />
          <path
            d="M 595 305 A 210 210 0 0 1 535 395"
            fill="none"
            stroke="rgba(124,215,255,0.15)"
            strokeWidth="1"
          />
          {/* Minimal vanishing point crosshair */}
          <circle cx="400" cy="250" r="14" fill="none" stroke="rgba(255,209,102,0.38)" strokeWidth="0.9" />
          <line x1="378" y1="250" x2="389" y2="250" stroke="rgba(255,209,102,0.52)" strokeWidth="1" />
          <line x1="411" y1="250" x2="422" y2="250" stroke="rgba(255,209,102,0.52)" strokeWidth="1" />
          <line x1="400" y1="228" x2="400" y2="239" stroke="rgba(255,209,102,0.42)" strokeWidth="1" />
          <line x1="400" y1="261" x2="400" y2="272" stroke="rgba(255,209,102,0.42)" strokeWidth="1" />
        </svg>
      )}

      {renderError && (
        <div className="lsn-error" role="alert">
          <strong>{tx('WebGL2 画面初始化失败')}</strong>
          <p>{renderError}</p>
        </div>
      )}

      {/* Top-center mode switcher (below ExperienceShell top bar) */}
      <nav className="lsn-mode-bar" aria-label={tx('实验模式')}>
        <button
          type="button"
          className="lsn-mode-btn"
          data-active={mode === 'flight'}
          onClick={() => {
            setMode('flight')
            markInteracted()
          }}
        >
          <span className="lsn-key-hint">1</span>
          {tx('光速航行')}
        </button>
        <button
          type="button"
          className="lsn-mode-btn"
          data-active={mode === 'twins'}
          onClick={() => {
            setMode('twins')
            markInteracted()
          }}
        >
          <span className="lsn-key-hint">2</span>
          {tx('双生子')}
        </button>
        <button
          type="button"
          className="lsn-mode-btn"
          data-active={mode === 'evidence'}
          onClick={() => {
            setMode('evidence')
            markInteracted()
          }}
        >
          <span className="lsn-key-hint">3</span>
          {tx('实验证据')}
        </button>
      </nav>

      {/* Corner minimal telemetry readouts in Flight mode */}
      {mode === 'flight' && (
        <>
          <aside className="lsn-telemetry lsn-telemetry-left" aria-label={tx('速度与洛伦兹因子')}>
            <div className="lsn-metric-primary lsn-mono">
              <span className="lsn-metric-label">β = v/c</span>
              <strong>{beta.toFixed(3)}</strong>
            </div>
            <div className="lsn-metric-row lsn-mono">
              <span>γ</span>
              <b>{telemetry.gamma.toFixed(2)}×</b>
            </div>
            <div className="lsn-metric-row lsn-mono">
              <span>{tx('90°星光角')}</span>
              <b>{telemetry.abeamDeg.toFixed(1)}°</b>
            </div>
          </aside>

          <aside className="lsn-telemetry lsn-telemetry-right" aria-label={tx('多普勒色温与视觉转动')}>
            <div className="lsn-metric-row lsn-mono">
              <span className="lsn-dot-nose">{tx('前向色温')}</span>
              <b>{Math.round(telemetry.tNoseK).toLocaleString()} K</b>
            </div>
            <div className="lsn-metric-row lsn-mono">
              <span className="lsn-dot-tail">{tx('尾迹色温')}</span>
              <b>{Math.round(telemetry.tTailK).toLocaleString()} K</b>
            </div>
            <div className="lsn-metric-row lsn-mono">
              <span>{tx('特雷尔转角')}</span>
              <b className="lsn-gold">{telemetry.terrellDeg.toFixed(1)}°</b>
            </div>
          </aside>
        </>
      )}

      {/* Mode 2: Twin Paradox Voyage */}
      {mode === 'twins' && (
        <TwinParadoxView
          destId={destId}
          beta={beta}
          paused={paused}
          reducedMotion={reducedMotion}
          onDestChange={(next) => {
            setDestId(next)
            markInteracted()
          }}
          onBetaChange={(next) => {
            setBeta(next)
            markInteracted()
          }}
        />
      )}

      {/* Mode 3: Real-World Evidence Lab */}
      {mode === 'evidence' && <EvidenceLab paused={paused} reducedMotion={reducedMotion} />}

      {/* Bottom sleek cockpit throttle dock */}
      <div className="lsn-dock" role="toolbar" aria-label={tx('飞行与实验控制')}>
        {mode === 'flight' && (
          <div className="lsn-throttle-group">
            <div className="lsn-throttle-header">
              <span>{tx('油门 β')}</span>
              <span className="lsn-mono lsn-gold">{(beta * 100).toFixed(1)}% c</span>
            </div>
            <input
              type="range"
              min={0}
              max={0.995}
              step={0.005}
              value={beta}
              aria-label={tx('飞船速度（光速比例）')}
              onChange={(e) => {
                setBeta(Number(e.target.value))
                markInteracted()
              }}
            />
            <div className="lsn-preset-ticks">
              {SPEED_PRESETS.map((p) => (
                <button
                  key={p}
                  type="button"
                  data-active={Math.abs(beta - p) < 0.008}
                  onClick={() => {
                    setBeta(p)
                    markInteracted()
                  }}
                >
                  {p === 0 ? '0' : p.toString()}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="lsn-dock-actions">
          {mode === 'flight' && (
            <>
              <button
                type="button"
                className="lsn-pill-btn"
                data-active={relativistic}
                onClick={() => {
                  setRelativistic((r) => !r)
                  markInteracted()
                }}
              >
                {relativistic ? tx('相对论视野') : tx('牛顿对照')}
              </button>
              <button
                type="button"
                className="lsn-pill-btn"
                data-active={doppler}
                onClick={() => {
                  setDoppler((d) => !d)
                  markInteracted()
                }}
              >
                {tx('多普勒色移')}
              </button>
              <button
                type="button"
                className="lsn-pill-btn"
                data-active={cameraPreset === 'cube'}
                onClick={() => {
                  setCameraPreset((c) => (c === 'cube' ? 'cockpit' : 'cube'))
                  markInteracted()
                }}
              >
                {cameraPreset === 'cube' ? tx('回前视舱') : tx('立方体特写')}
              </button>
            </>
          )}

          <button
            type="button"
            className="lsn-pill-btn lsn-pill-icon"
            onClick={() => {
              setPaused((p) => !p)
              markInteracted()
            }}
            aria-label={paused ? tx('继续') : tx('暂停')}
          >
            {paused ? tx('继续') : tx('暂停')}
          </button>
          <button
            type="button"
            className="lsn-pill-btn lsn-pill-icon"
            onClick={handleReset}
            aria-label={tx('重置')}
          >
            {tx('重置')}
          </button>
          <button
            type="button"
            className="lsn-pill-btn lsn-pill-ghost"
            onClick={() => {
              setGuideDefaultOpen(true)
              setGuideKey((k) => k + 1)
              markInteracted()
            }}
          >
            {tx('导览')}
          </button>
        </div>
      </div>

      {/* Subtle hint at edge of cockpit */}
      {mode === 'flight' && (
        <div className="lsn-hint">
          {tx('拖动环顾 · Space 暂停 · 1/2/3 切换 · R 重置')}
        </div>
      )}

      {/* Guided tour (closed by default on landing so hero frame stays spotless) */}
      <GuideTour
        key={guideKey}
        worldId={WORLD_ID}
        steps={guideSteps}
        defaultOpen={guideDefaultOpen}
        kicker={tx('相对论导览')}
        replayLabel={tx('重播导览')}
        exitLabel={tx('退出导览')}
        onExit={() => setGuideDefaultOpen(false)}
        stagePlan={[
          { position: 'bottom-left', tone: 'dark', width: 'narrow' },
          { position: 'top-right', tone: 'dark', width: 'narrow' },
          { position: 'bottom-left', tone: 'dark', width: 'narrow' },
          { position: 'bottom-left', tone: 'dark', width: 'narrow' },
          { position: 'top-right', tone: 'dark', width: 'narrow' },
          { position: 'bottom-left', tone: 'dark', width: 'narrow' },
        ]}
      />
    </div>
  )
}
