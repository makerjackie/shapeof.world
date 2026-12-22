import './styles/BlackHoleFlybyNext.css'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowCounterClockwise,
  FilmStrip,
  Pause,
  Play,
  Tag,
} from '@phosphor-icons/react'

import type { ExperienceControls } from '~/components/ExperienceShell'
import { Freebar, FreebarTabs } from '~/components/experiences/Freebar'
import {
  GuideTour,
  replayGuide,
  type GuideStagePlan,
  type GuideStep,
} from '~/components/experiences/GuideTour'
import {
  useIncomingShareState,
  useShareableState,
  useShareCapture,
} from '~/components/experiences/useShareableState'
import { useExperienceI18n } from '~/i18n/experience'
import { useI18n } from '~/i18n/index'
import { readBoolean, readNumber, readOption } from '~/lib/share-state'

import {
  BLACK_HOLES,
  classifyTidalG,
  formatDistanceCompact,
  formatDurationCompact,
  formatGForceCompact,
  freefallBetaFromInfinity,
  getBlackHoleById,
  HUMAN_HEIGHT_M,
  journeyProgressFromRadius,
  journeyRadiusFromProgress,
  kerrEquatorialShadowEdgesM,
  kerrHorizonRadiusM,
  kerrHorizonRatioM,
  kerrIscoRatioM,
  massKgFromSolar,
  REFERENCE_RADII_M,
  schwarzschildRadiusM,
  staticTimeDilation,
  tidalAtHorizonGForce,
  tidalGForce,
  type BlackHoleId,
} from './black-hole-physics'
import { BlackHoleRaytracer } from './black-hole-raytracer'

type ModeId = 'flyby' | 'scale' | 'optics'

const MODE_LIST: ReadonlyArray<ModeId> = ['flyby', 'scale', 'optics']
const BH_ID_LIST: ReadonlyArray<BlackHoleId> = ['cyg-x1', 'sgr-a', 'm87', 'ton-618']

const DEFAULT_HERO_RADIUS_RS = 13.0
const DEFAULT_YAW = 0.0
const DEFAULT_PITCH = 0.175

function readInitialParams(incoming: Record<string, string>) {
  const qsRecord: Record<string, string> = {}
  if (typeof window !== "undefined") {
    const qs = new URLSearchParams(window.location.search)
    for (const [k, v] of qs.entries()) qsRecord[k] = v
  }

  const modeDefault = readOption<ModeId>(qsRecord, "mode", MODE_LIST, "flyby")
  const mode = readOption<ModeId>(incoming, "mode", MODE_LIST, modeDefault)
  const bhDefault = readOption<BlackHoleId>(qsRecord, "bh", BH_ID_LIST, "m87")
  const bh = readOption<BlackHoleId>(incoming, "bh", BH_ID_LIST, bhDefault)
  const bhEntry = getBlackHoleById(bh)
  const spinDefault = readNumber(qsRecord, "spin", bhEntry.defaultSpin, { min: 0, max: 0.998 })
  const spin = readNumber(incoming, "spin", spinDefault, { min: 0, max: 0.998 })
  const radiusDefault = readNumber(qsRecord, "r", DEFAULT_HERO_RADIUS_RS, { min: 1.01, max: 30 })
  const radiusRs = readNumber(incoming, "r", radiusDefault, { min: 1.01, max: 30 })
  const ehtDefault = readNumber(qsRecord, "eht", 0, { min: 0, max: 1 })
  const ehtBlur = readNumber(incoming, "eht", ehtDefault, { min: 0, max: 1 })
  const lensingDefault = readBoolean(qsRecord, "lens", true)
  const lensing = readBoolean(incoming, "lens", lensingDefault)
  const dopplerDefault = readBoolean(qsRecord, "dop", true)
  const doppler = readBoolean(incoming, "dop", dopplerDefault)
  return { mode, bh, spin, radiusRs, ehtBlur, lensing, doppler }
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export function BlackHoleFlybyNext({
  controls,
}: {
  controls: ExperienceControls
}) {
  const tx = useExperienceI18n()
  const { locale } = useI18n()
  const isEn = locale === 'en'
  const incoming = useIncomingShareState()

  const initial = useMemo(() => readInitialParams(incoming), [incoming])
  const reducedMotion = useMemo(() => prefersReducedMotion(), [])

  const [mode, setMode] = useState<ModeId>(initial.mode)
  const [bhId, setBhId] = useState<BlackHoleId>(initial.bh)
  const [spin, setSpin] = useState<number>(initial.spin)
  const [radiusRs, setRadiusRs] = useState<number>(initial.radiusRs)
  const [lensing, setLensing] = useState<boolean>(initial.lensing)
  const [doppler, setDoppler] = useState<boolean>(initial.doppler)
  const [ehtBlur, setEhtBlur] = useState<number>(initial.ehtBlur)
  const [playing, setPlaying] = useState<boolean>(() => !reducedMotion)
  const [showLabels, setShowLabels] = useState<boolean>(false)
  const [webglError, setWebglError] = useState<string | null>(null)
  const [hasDragged, setHasDragged] = useState<boolean>(false)

  // Live clocks updated gently (~10 Hz) so telemetry stays silky without React churn.
  const [clocks, setClocks] = useState({ shipSec: 0, farSec: 0 })

  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const raytracerRef = useRef<BlackHoleRaytracer | null>(null)

  // Live mutable camera & animation state inside rAF loop.
  const cameraRef = useRef({
    yaw: DEFAULT_YAW,
    pitch: DEFAULT_PITCH,
    targetYaw: DEFAULT_YAW,
    targetPitch: DEFAULT_PITCH,
    dragging: false,
    lastX: 0,
    lastY: 0,
    radiusRs: initial.radiusRs,
    time: 12.4,
    shipSec: 0,
    farSec: 0,
  })

  // Keep latest React state mirrored into a ref for rAF reads.
  const paramsRef = useRef({
    mode,
    bhId,
    spin,
    radiusRs,
    lensing,
    doppler,
    ehtBlur,
    playing,
    reducedMotion,
  })
  paramsRef.current = {
    mode,
    bhId,
    spin,
    radiusRs,
    lensing,
    doppler,
    ehtBlur,
    playing,
    reducedMotion,
  }

  const activeBh = useMemo(() => getBlackHoleById(bhId), [bhId])
  const massKg = useMemo(() => massKgFromSolar(activeBh.massSolar), [activeBh.massSolar])
  const rsM = useMemo(() => schwarzschildRadiusM(massKg), [massKg])
  const rPlusM = useMemo(() => kerrHorizonRadiusM(massKg, spin), [massKg, spin])
  const rPlusRatioM = useMemo(() => kerrHorizonRatioM(spin), [spin])
  const iscoProM = useMemo(() => kerrIscoRatioM(spin, true), [spin])
  const shadowEdges = useMemo(() => kerrEquatorialShadowEdgesM(spin), [spin])

  const liveDilation = useMemo(() => staticTimeDilation(radiusRs), [radiusRs])
  const liveBeta = useMemo(() => freefallBetaFromInfinity(radiusRs), [radiusRs])
  const liveTidalG = useMemo(
    () => tidalGForce(massKg, radiusRs * rsM, HUMAN_HEIGHT_M),
    [massKg, radiusRs, rsM],
  )
  const horizonTidalG = useMemo(
    () => tidalAtHorizonGForce(massKg, spin, HUMAN_HEIGHT_M),
    [massKg, spin],
  )
  const liveVerdict = useMemo(() => classifyTidalG(liveTidalG), [liveTidalG])
  const horizonVerdict = useMemo(() => classifyTidalG(horizonTidalG), [horizonTidalG])

  // Shareable state URL.
  const shareSummary = useMemo(() => {
    const modeLabel = mode === 'flyby' ? tx('飞掠') : mode === 'scale' ? tx('尺度') : tx('光学')
    return `${isEn ? activeBh.nameEn : activeBh.name} · ${modeLabel} · a*=${spin.toFixed(2)} · r=${radiusRs.toFixed(1)} r_s`
  }, [activeBh, isEn, mode, radiusRs, spin, tx])

  useShareableState({
    state: {
      mode,
      bh: bhId,
      spin: Number(spin.toFixed(3)),
      r: Number(radiusRs.toFixed(2)),
      eht: Number(ehtBlur.toFixed(2)),
      lens: lensing,
      dop: doppler,
    },
    summary: shareSummary,
  })

  useShareCapture(
    useCallback(() => raytracerRef.current?.captureDataUrl() ?? null, []),
  )

  const handleSelectBh = useCallback(
    (nextId: BlackHoleId) => {
      controls.registerInteraction()
      const entry = getBlackHoleById(nextId)
      setBhId(nextId)
      setSpin(entry.defaultSpin)
    },
    [controls],
  )

  const handleModeChange = useCallback(
    (nextMode: ModeId) => {
      controls.registerInteraction()
      setMode(nextMode)
      if (nextMode === 'scale') {
        setLensing(true)
        setDoppler(true)
        setEhtBlur(0)
        cameraRef.current.targetPitch = 0.22
        cameraRef.current.targetYaw = 0
      } else if (nextMode === 'optics') {
        setRadiusRs(12.5)
        cameraRef.current.radiusRs = 12.5
        cameraRef.current.targetPitch = 0.14
        cameraRef.current.targetYaw = 0
      } else {
        setEhtBlur(0)
        setLensing(true)
        setDoppler(true)
        cameraRef.current.targetPitch = DEFAULT_PITCH
      }
    },
    [controls],
  )

  const handleReset = useCallback(() => {
    controls.registerInteraction()
    const bhEntry = getBlackHoleById('m87')
    setMode('flyby')
    setBhId('m87')
    setSpin(bhEntry.defaultSpin)
    setRadiusRs(DEFAULT_HERO_RADIUS_RS)
    setLensing(true)
    setDoppler(true)
    setEhtBlur(0)
    setShowLabels(false)
    setPlaying(!reducedMotion)
    cameraRef.current.radiusRs = DEFAULT_HERO_RADIUS_RS
    cameraRef.current.yaw = DEFAULT_YAW
    cameraRef.current.pitch = DEFAULT_PITCH
    cameraRef.current.targetYaw = DEFAULT_YAW
    cameraRef.current.targetPitch = DEFAULT_PITCH
    cameraRef.current.shipSec = 0
    cameraRef.current.farSec = 0
    setClocks({ shipSec: 0, farSec: 0 })
  }, [controls, reducedMotion])

  const handleJourneySlider = useCallback(
    (progress: number) => {
      controls.registerInteraction()
      const nextR = journeyRadiusFromProgress(progress)
      setRadiusRs(nextR)
      cameraRef.current.radiusRs = nextR
    },
    [controls],
  )

  // WebGL2 mount + animation loop.
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    let raytracer: BlackHoleRaytracer
    try {
      raytracer = new BlackHoleRaytracer(canvas)
    } catch (error) {
      setWebglError(error instanceof Error ? error.message : 'WebGL2 unavailable')
      return
    }
    raytracerRef.current = raytracer

    // Expose read-only debug telemetry for QA checks.
    const dbgWindow = window as Window & {
      __ONEWORLD_BHX__?: () => Record<string, unknown>
    }
    dbgWindow.__ONEWORLD_BHX__ = () => ({
      ...raytracer.getDebugStats(),
      mode: paramsRef.current.mode,
      bhId: paramsRef.current.bhId,
      spin: paramsRef.current.spin,
      radiusRs: paramsRef.current.radiusRs,
      lensing: paramsRef.current.lensing,
      doppler: paramsRef.current.doppler,
      ehtBlur: paramsRef.current.ehtBlur,
    })

    let rafId = 0
    let lastNow = performance.now()
    let lastClockFlush = lastNow

    const tick = (now: number) => {
      const dtMs = Math.min(80, Math.max(0, now - lastNow))
      const dt = dtMs * 0.001
      lastNow = now

      const p = paramsRef.current
      const cam = cameraRef.current
      const bh = getBlackHoleById(p.bhId)

      if (p.playing && !p.reducedMotion) {
        cam.time += dt
        // Gentle orbital drift in flyby mode when user isn't actively dragging.
        if (!cam.dragging && p.mode === 'flyby') {
          cam.targetYaw += dt * 0.055
        }
        // Advance dual clocks (far observer ticks at 1×, ship ticks at dτ/dt).
        const dil = staticTimeDilation(cam.radiusRs)
        cam.farSec += dt * 10 // Accelerated lab time so clock divergence reads unmistakably.
        cam.shipSec += dt * 10 * dil
      }

      // Smoothly damp camera angles.
      const damp = 1 - Math.exp(-dt * 8.5)
      cam.yaw += (cam.targetYaw - cam.yaw) * damp
      cam.pitch += (cam.targetPitch - cam.pitch) * damp

      // Smoothly adjust framing per mode so scale rings center cleanly.
      const renderRadiusRs =
        p.mode === 'scale'
          ? 15.0
          : p.mode === 'optics'
            ? 12.2
            : cam.radiusRs

      const zoomScale =
        p.mode === 'scale'
          ? 0.92 + (BH_ID_LIST.indexOf(p.bhId) * 0.14)
          : 1.0

      raytracer.render({
        radiusRs: renderRadiusRs,
        spin: p.spin,
        yaw: cam.yaw,
        pitch: cam.pitch,
        diskTempK: bh.diskBaseTempK,
        lensing: p.lensing,
        doppler: p.doppler,
        ehtBlur: p.ehtBlur,
        exposure: p.bhId === 'cyg-x1' ? 1.24 : 1.16,
        time: cam.time,
        zoomScale,
        centerOffsetY: 0.02,
        diskIntensity: p.mode === 'scale' ? 0.78 : 1.10,
      })

      raytracer.updateFrameBudget(dtMs)

      if (now - lastClockFlush > 120) {
        lastClockFlush = now
        setClocks({ shipSec: cam.shipSec, farSec: cam.farSec })
      }

      rafId = window.requestAnimationFrame(tick)
    }

    rafId = window.requestAnimationFrame(tick)

    return () => {
      window.cancelAnimationFrame(rafId)
      delete dbgWindow.__ONEWORLD_BHX__
      raytracer.dispose()
      raytracerRef.current = null
    }
  }, [])

  // Keep cameraRef radius synced with slider/state.
  useEffect(() => {
    cameraRef.current.radiusRs = radiusRs
  }, [radiusRs])

  // Pointer orbit & wheel zoom.
  const handlePointerDown = useCallback(
    (event: React.PointerEvent<HTMLCanvasElement>) => {
      controls.registerInteraction()
      event.currentTarget.setPointerCapture(event.pointerId)
      cameraRef.current.dragging = true
      cameraRef.current.lastX = event.clientX
      cameraRef.current.lastY = event.clientY
      setHasDragged(true)
    },
    [controls],
  )

  const handlePointerMove = useCallback((event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!cameraRef.current.dragging) return
    const dx = event.clientX - cameraRef.current.lastX
    const dy = event.clientY - cameraRef.current.lastY
    cameraRef.current.lastX = event.clientX
    cameraRef.current.lastY = event.clientY
    cameraRef.current.targetYaw -= dx * 0.0055
    cameraRef.current.targetPitch = Math.max(
      -0.88,
      Math.min(0.95, cameraRef.current.targetPitch + dy * 0.0045),
    )
  }, [])

  const handlePointerUp = useCallback((event: React.PointerEvent<HTMLCanvasElement>) => {
    cameraRef.current.dragging = false
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
  }, [])

  const handleWheel = useCallback(
    (event: React.WheelEvent<HTMLCanvasElement>) => {
      if (mode !== 'flyby') return
      controls.registerInteraction()
      const factor = event.deltaY > 0 ? 1.07 : 0.93
      setRadiusRs((prev) => {
        const next = Math.max(1.01, Math.min(30, prev * factor))
        cameraRef.current.radiusRs = next
        return next
      })
    },
    [controls, mode],
  )

  // Keyboard shortcuts (`Space` play/pause, `1/2/3` mode, `R` reset, `Esc` capture-phase close panels).
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return
      }
      if (event.key === 'Escape') {
        if (showLabels) {
          event.preventDefault()
          event.stopPropagation()
          setShowLabels(false)
        }
        return
      }
      if (event.code === 'Space') {
        event.preventDefault()
        controls.registerInteraction()
        setPlaying((p) => !p)
      } else if (event.key === '1') {
        handleModeChange('flyby')
      } else if (event.key === '2') {
        handleModeChange('scale')
      } else if (event.key === '3') {
        handleModeChange('optics')
      } else if (event.key === 'r' || event.key === 'R') {
        handleReset()
      }
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [controls, handleModeChange, handleReset, showLabels])

  // Curated 5-step GuideTour.
  const guideSteps = useMemo<Array<GuideStep>>(
    () => [
      {
        title: tx('盘没有弯，弯的是光'),
        body: tx('顶上和底下那两道光弧，都是吸积盘的背面：光线绕过黑洞背面弯进你的眼睛。点“直线光”就能瞬间拆穿这份幻觉。'),
        durationMs: 7000,
        action: () => {
          setMode('flyby')
          setBhId('m87')
          setSpin(0.9)
          setRadiusRs(13.0)
          setLensing(true)
          setDoppler(true)
          setEhtBlur(0)
          setShowLabels(true)
          cameraRef.current.targetYaw = 0
          cameraRef.current.targetPitch = 0.175
        },
      },
      {
        title: tx('自旋把黑洞阴影压成「D」字'),
        body: tx('克尔黑洞拖曳着周围时空。顺行一侧光子轨道被拉近到 1.24M，左侧阴影边缘被削平，留下标志性的 D 形缺口。'),
        durationMs: 6800,
        action: () => {
          setMode('optics')
          setSpin(0.99)
          setLensing(true)
          setDoppler(true)
          setEhtBlur(0)
          setShowLabels(false)
          cameraRef.current.targetYaw = 0
          cameraRef.current.targetPitch = 0.12
        },
      },
      {
        title: tx('朝你奔来的光，更亮也更蓝'),
        body: tx('左侧等离子体正以接近光速冲向你。相对论多普勒聚束让它亮度暴涨数倍、偏蓝偏白；远去的一侧黯淡成深红余烬。'),
        durationMs: 6800,
        action: () => {
          setMode('optics')
          setSpin(0.9)
          setLensing(true)
          setDoppler(true)
          setEhtBlur(0)
          cameraRef.current.targetYaw = 0.08
          cameraRef.current.targetPitch = 0.16
        },
      },
      {
        title: tx('贴近视界，时间几乎停滞'),
        body: tx('留意左上角的双表：你离黑洞越近，飞船里的钟 τ 就走得越慢；当你掠过 1.1 r_s 时，远方宇宙的时间正飞速流逝。'),
        durationMs: 7000,
        action: () => {
          setMode('flyby')
          setBhId('sgr-a')
          setSpin(0.9)
          setRadiusRs(1.45)
          setLensing(true)
          setDoppler(true)
          setEhtBlur(0)
          setShowLabels(false)
          cameraRef.current.radiusRs = 1.45
          cameraRef.current.targetYaw = -0.1
          cameraRef.current.targetPitch = 0.14
        },
      },
      {
        title: tx('模糊成 EHT 的那枚橘色月牙'),
        body: tx('把清晰光线测地线经过 1.3 mm 射电望远镜衍射模糊（PSF），锋利的吸积盘与光子环立刻融化成人类首张黑洞照片的熟悉模样。'),
        durationMs: 7200,
        action: () => {
          setMode('optics')
          setBhId('m87')
          setSpin(0.9)
          setLensing(true)
          setDoppler(true)
          setEhtBlur(0.92)
          setShowLabels(false)
          cameraRef.current.targetYaw = 0
          cameraRef.current.targetPitch = 0.34
        },
      },
    ],
    [tx],
  )

  const guideStagePlan = useMemo<GuideStagePlan>(
    () => [
      { position: 'bottom-left', tone: 'dark', treatment: 'editorial', width: 'normal' },
      { position: 'top-left', tone: 'dark', treatment: 'editorial', width: 'normal' },
      { position: 'top-left', tone: 'dark', treatment: 'editorial', width: 'normal' },
      { position: 'bottom-left', tone: 'dark', treatment: 'editorial', width: 'normal' },
      { position: 'bottom-left', tone: 'dark', treatment: 'editorial', width: 'normal' },
    ],
    [],
  )

  const modeTabs = useMemo(
    () => [
      { id: 'flyby' as const, label: tx('飞掠') },
      { id: 'scale' as const, label: tx('尺度') },
      { id: 'optics' as const, label: tx('光学') },
    ],
    [tx],
  )

  // Scale comparison rings computed against current black hole horizon radius r_s.
  const scaleRings = useMemo(() => {
    const refItems = [
      { key: 'earth', label: tx('地球'), meters: REFERENCE_RADII_M.earth },
      { key: 'sun', label: tx('太阳'), meters: REFERENCE_RADII_M.sun },
      { key: 'neptune', label: tx('海王星轨道'), meters: REFERENCE_RADII_M.neptuneOrbit },
      { key: 'voyager', label: tx('旅行者 1 号'), meters: REFERENCE_RADII_M.voyager1 },
    ]
    // Log-normalized screen ring radius centered around 112px for the active black hole's r_s.
    const bhLog = Math.log10(rsM)
    const basePx = 112
    const pxPerDecade = 34
    return refItems.map((item) => {
      const diffDecades = Math.log10(item.meters) - bhLog
      const rawR = basePx + diffDecades * pxPerDecade
      return {
        ...item,
        diffDecades,
        ratio: item.meters / rsM,
        radiusPx: Math.max(16, Math.min(245, rawR)),
        visible: rawR >= 14 && rawR <= 248,
      }
    })
  }, [rsM, tx])

  // Tidal gauge log-mapped width (1e-4 g -> 5%, 1e10 g -> 100%).
  const tidalBarPct = useMemo(() => {
    const lg = Math.log10(Math.max(1e-5, liveTidalG))
    return Math.max(4, Math.min(100, ((lg + 5) / 14) * 100))
  }, [liveTidalG])

  const tidalColor =
    liveVerdict.level === 'gentle'
      ? '#7fe0c3'
      : liveVerdict.level === 'noticeable'
        ? '#ffd166'
        : '#ff6b4a'

  const journeyProgress = journeyProgressFromRadius(radiusRs)

  return (
    <div className="bhx-root" data-mode={mode} data-bh={bhId}>
      {webglError ? (
        <div className="bhx-fallback">
          <strong>{tx('需要 WebGL2 支持以实时追踪黑洞光线')}</strong>
          <span>{webglError}</span>
        </div>
      ) : (
        <canvas
          ref={canvasRef}
          className="bhx-canvas"
          aria-label={tx('实时黑洞引力透镜测地线渲染画布')}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onWheel={handleWheel}
        />
      )}

      {/* Optional poetic leader-line callouts (inspired by astronomical plates) */}
      {showLabels && mode === 'flyby' && lensing && (
        <div className="bhx-callouts" aria-hidden="true">
          <svg
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}
            viewBox="0 0 1000 562"
            preserveAspectRatio="xMidYMid slice"
          >
            <g stroke="rgba(244,240,232,0.52)" strokeWidth="1" strokeDasharray="3 3" fill="none">
              <line x1="502" y1="186" x2="565" y2="128" />
              <line x1="506" y1="346" x2="566" y2="414" />
              <line x1="418" y1="290" x2="318" y2="340" />
              <line x1="454" y1="274" x2="454" y2="274" />
            </g>
            <g fill="#ffd166">
              <circle cx="502" cy="186" r="2.8" />
              <circle cx="506" cy="346" r="2.8" />
              <circle cx="418" cy="290" r="2.8" />
            </g>
          </svg>
          <div className="bhx-callout" style={{ left: '57%', top: '18%' }}>
            <strong>{tx('盘的背面')}</strong>
            <span>{tx('光从黑洞上方弯过来')}</span>
          </div>
          <div className="bhx-callout" style={{ left: '56.5%', top: '74%' }}>
            <strong>{tx('还是盘的背面')}</strong>
            <span>{tx('这次绕过下方进入眼睛')}</span>
          </div>
          <div className="bhx-callout" style={{ left: '24%', top: '61%' }}>
            <strong>{tx('多普勒聚束')}</strong>
            <span>{tx('迎面高速旋来，更亮更蓝')}</span>
          </div>
          <div
            className="bhx-callout"
            style={{ left: '50%', top: '48%', transform: 'translate(-50%, -50%)', textAlign: 'center' }}
          >
            <span style={{ letterSpacing: '0.18em', fontSize: 10 }}>{tx('事件视界阴影')}</span>
          </div>
        </div>
      )}

      {/* Compact Aerospace Telemetry HUD (Dual Clocks + Dilation + Human Tidal G) */}
      {(mode === 'flyby' || mode === 'optics') && (
        <aside className="bhx-hud-card" aria-label={tx('相对论遥测')}>
          <div className="bhx-hud-header">
            <span className="bhx-hud-name">{isEn ? activeBh.nameEn : activeBh.name}</span>
            <span className="bhx-hud-tag">a* {spin.toFixed(2)}</span>
          </div>
          <div className="bhx-clocks">
            <div className="bhx-metric">
              <span className="bhx-metric-label">{tx('飞船钟 τ')}</span>
              <span className="bhx-metric-val is-accent">{formatDurationCompact(clocks.shipSec)}</span>
            </div>
            <div className="bhx-metric">
              <span className="bhx-metric-label">{tx('远方钟 t')}</span>
              <span className="bhx-metric-val">{formatDurationCompact(clocks.farSec)}</span>
            </div>
          </div>
          <div className="bhx-hud-meta">
            <div className="bhx-metric">
              <span className="bhx-metric-label">{tx('距视界 r/r_s')}</span>
              <span className="bhx-metric-val">{radiusRs.toFixed(radiusRs < 3 ? 2 : 1)}×</span>
            </div>
            <div className="bhx-metric">
              <span className="bhx-metric-label">{tx('时间流逝 dτ/dt')}</span>
              <span className="bhx-metric-val">{(liveDilation * 100).toFixed(liveDilation < 0.1 ? 1 : 0)}%</span>
            </div>
            <div className="bhx-metric">
              <span className="bhx-metric-label">{tx('自由落速')}</span>
              <span className="bhx-metric-val">{(liveBeta * 100).toFixed(0)}% c</span>
            </div>
            <div className="bhx-metric">
              <span className="bhx-metric-label">{tx('人体潮汐力')}</span>
              <span
                className={`bhx-metric-val ${
                  liveVerdict.level === 'gentle'
                    ? 'is-calm'
                    : liveVerdict.level === 'spaghettify' || liveVerdict.level === 'lethal'
                      ? 'is-danger'
                      : 'is-accent'
                }`}
              >
                {formatGForceCompact(liveTidalG)}
              </span>
            </div>
          </div>
          <div className="bhx-tidal-bar" title={isEn ? liveVerdict.labelEn : liveVerdict.label}>
            <div
              className="bhx-tidal-fill"
              style={{ width: `${tidalBarPct}%`, backgroundColor: tidalColor }}
            />
          </div>
        </aside>
      )}

      {/* Optics Lab diagnostic readout */}
      {mode === 'optics' && (
        <aside className="bhx-optics-readout" aria-label={tx('光学参数')}>
          <div className="bhx-optics-row">
            <span>{tx('ISCO 内缘')}</span>
            <strong>{iscoProM.toFixed(2)} M</strong>
          </div>
          <div className="bhx-optics-row">
            <span>{tx('外视界 r₊')}</span>
            <strong>{rPlusRatioM.toFixed(2)} M</strong>
          </div>
          <div className="bhx-optics-row">
            <span>{tx('D 形偏心')}</span>
            <strong>{shadowEdges.centerShiftM.toFixed(2)} M</strong>
          </div>
          <div className="bhx-optics-row">
            <span>{tx('左侧 / 右侧')}</span>
            <strong>
              {Math.abs(shadowEdges.progradeM).toFixed(1)} / {shadowEdges.retrogradeM.toFixed(1)} M
            </strong>
          </div>
          {ehtBlur > 0.05 && (
            <div className="bhx-eht-badge">
              <span>{tx('EHT 1.3 mm 衍射模拟')}</span>
              <strong>{Math.round(ehtBlur * 100)}%</strong>
            </div>
          )}
        </aside>
      )}

      {/* Scale comparison logarithmic rings + info card */}
      {mode === 'scale' && (
        <>
          <div className="bhx-scale-overlay" aria-hidden="true">
            <svg className="bhx-scale-svg" viewBox="0 0 800 520" preserveAspectRatio="xMidYMid meet">
              {/* Active black hole r_s reference ring */}
              <circle
                cx="400"
                cy="255"
                r="112"
                fill="none"
                stroke="rgba(255, 209, 102, 0.55)"
                strokeWidth="1.2"
                strokeDasharray="5 4"
              />
              <text
                x="400"
                y="135"
                fill="#ffd166"
                fontSize="11"
                textAnchor="middle"
                letterSpacing="1.2"
              >
                {`${isEn ? activeBh.nameEn : activeBh.name} · r_s ≈ ${formatDistanceCompact(rsM, isEn)}`}
              </text>

              {scaleRings.map((ring, idx) =>
                ring.visible ? (
                  <g key={ring.key}>
                    <circle
                      cx="400"
                      cy="255"
                      r={ring.radiusPx}
                      fill="none"
                      stroke="rgba(244, 240, 232, 0.28)"
                      strokeWidth="1"
                      strokeDasharray={ring.ratio < 1 ? '2 3' : 'none'}
                    />
                    <text
                      x={400 + ring.radiusPx * (idx % 2 === 0 ? 0.72 : -0.72)}
                      y={255 + ring.radiusPx * 0.69}
                      fill="rgba(244, 240, 232, 0.78)"
                      fontSize="10.5"
                      textAnchor={idx % 2 === 0 ? 'start' : 'end'}
                    >
                      {`${ring.label} (${formatDistanceCompact(ring.meters, isEn)})`}
                    </text>
                  </g>
                ) : null,
              )}
            </svg>
          </div>

          <aside className="bhx-scale-card" aria-label={tx('黑洞尺度对比')}>
            <div className="bhx-scale-card-title">
              <h3>{isEn ? activeBh.nameEn : activeBh.name}</h3>
              <span>{isEn ? activeBh.classLabelEn : activeBh.classLabel}</span>
            </div>
            <p className="bhx-scale-note">{isEn ? activeBh.noteEn : activeBh.note}</p>
            <div className="bhx-optics-row">
              <span>{tx('质量')}</span>
              <strong>{activeBh.massSolar.toExponential(2)} M☉</strong>
            </div>
            <div className="bhx-optics-row">
              <span>{tx('史瓦西半径 r_s')}</span>
              <strong>{formatDistanceCompact(rsM, isEn)}</strong>
            </div>
            <div className="bhx-optics-row">
              <span>{tx('克尔外视界 r₊')}</span>
              <strong>{formatDistanceCompact(rPlusM, isEn)}</strong>
            </div>
            <div className="bhx-optics-row">
              <span>{tx('距地球')}</span>
              <strong>{isEn ? activeBh.distanceLabelEn : activeBh.distanceLabel}</strong>
            </div>
            <div className={`bhx-verdict-pill is-${horizonVerdict.level}`}>
              <span>{tx('视界处 1.8m 人体潮汐力')}</span>
              <strong>
                {formatGForceCompact(horizonTidalG)} · {isEn ? horizonVerdict.labelEn : horizonVerdict.label}
              </strong>
            </div>
            <p className="bhx-scale-note" style={{ fontSize: 10.5, opacity: 0.72 }}>
              {tx('尺度环按对数比例（每量级 34 px）围绕当前黑洞 r_s 排列。')}
            </p>
          </aside>
        </>
      )}

      {!hasDragged && mode === 'flyby' && (
        <div className="bhx-sr-hint">{tx('拖动环视 · 滚轮靠近 · 1/2/3 切换模式')}</div>
      )}

      {/* Freebar primary controls */}
      <Freebar
        ariaLabel={tx('黑洞飞掠控制栏')}
        mainClassName="bhx-freebar-main"
        secondaryClassName="bhx-freebar-secondary"
        primaryControlBudget={4}
        mobileDensity="comfortable"
        secondaryDefault="auto"
        secondary={
          <>
            {mode === 'flyby' && (
              <>
                <div className="bhx-bh-pills" role="group" aria-label={tx('选择黑洞')}>
                  {BLACK_HOLES.map((entry) => (
                    <button
                      key={entry.id}
                      type="button"
                      className={`bhx-pill-btn ${bhId === entry.id ? 'is-active' : ''}`}
                      onClick={() => handleSelectBh(entry.id)}
                    >
                      {isEn ? entry.nameEn : entry.name}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  className={`bhx-icon-btn ${showLabels ? 'is-active' : ''}`}
                  onClick={() => {
                    controls.registerInteraction()
                    setShowLabels((v) => !v)
                  }}
                >
                  <Tag size={13} />
                  <span>{tx('标注')}</span>
                </button>
              </>
            )}

            {mode === 'optics' && (
              <>
                <label className="bhx-slider-group">
                  <span>{tx('自旋 a*')}</span>
                  <input
                    className="bhx-range"
                    type="range"
                    min={0}
                    max={0.99}
                    step={0.01}
                    value={spin}
                    aria-label={tx('克尔自旋')}
                    onChange={(e) => {
                      controls.registerInteraction()
                      setSpin(Number(e.target.value))
                    }}
                  />
                  <strong>{spin.toFixed(2)}</strong>
                </label>
                <label className="bhx-slider-group">
                  <span>{tx('EHT 模糊')}</span>
                  <input
                    className="bhx-range"
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={ehtBlur}
                    aria-label={tx('EHT 1.3 mm 望远镜模糊')}
                    onChange={(e) => {
                      controls.registerInteraction()
                      setEhtBlur(Number(e.target.value))
                    }}
                  />
                  <strong>{Math.round(ehtBlur * 100)}%</strong>
                </label>
              </>
            )}

            <button
              type="button"
              className="bhx-quiet-link"
              onClick={handleReset}
              title={tx('重置视角与参数 (R)')}
            >
              <ArrowCounterClockwise size={12} style={{ verticalAlign: -2, marginRight: 3 }} />
              {tx('重置')}
            </button>
            <button
              type="button"
              className="bhx-quiet-link"
              onClick={() => replayGuide('black-hole-flyby-next')}
            >
              <FilmStrip size={12} style={{ verticalAlign: -2, marginRight: 3 }} />
              {tx('重播故事')}
            </button>
          </>
        }
      >
        <FreebarTabs
          activeId={mode}
          ariaLabel={tx('探索模式')}
          onChange={handleModeChange}
          tabs={modeTabs}
        />

        {mode === 'flyby' && (
          <>
            <button
              type="button"
              className="bhx-icon-btn"
              aria-label={playing ? tx('暂停') : tx('继续')}
              onClick={() => {
                controls.registerInteraction()
                setPlaying((p) => !p)
              }}
            >
              {playing ? <Pause size={13} weight="fill" /> : <Play size={13} weight="fill" />}
              <span>{playing ? tx('暂停') : tx('继续')}</span>
            </button>
            <label className="bhx-slider-group">
              <span>{tx('旅程')}</span>
              <input
                className="bhx-range"
                type="range"
                min={0}
                max={1}
                step={0.005}
                value={journeyProgress}
                aria-label={tx('飞掠距离滑块')}
                onChange={(e) => handleJourneySlider(Number(e.target.value))}
              />
              <strong>{radiusRs.toFixed(1)} r_s</strong>
            </label>
          </>
        )}

        {mode === 'scale' && (
          <div className="bhx-bh-pills" role="group" aria-label={tx('切换黑洞尺度')}>
            {BLACK_HOLES.map((entry) => (
              <button
                key={entry.id}
                type="button"
                className={`bhx-pill-btn ${bhId === entry.id ? 'is-active' : ''}`}
                onClick={() => handleSelectBh(entry.id)}
              >
                {isEn ? entry.nameEn : entry.name}
              </button>
            ))}
          </div>
        )}

        {mode === 'optics' && (
          <>
            <button
              type="button"
              className={`bhx-icon-btn ${lensing ? 'is-active' : ''}`}
              onClick={() => {
                controls.registerInteraction()
                setLensing((v) => !v)
              }}
            >
              {lensing ? tx('真实弯折') : tx('直线光')}
            </button>
            <button
              type="button"
              className={`bhx-icon-btn ${doppler ? 'is-active' : ''}`}
              onClick={() => {
                controls.registerInteraction()
                setDoppler((v) => !v)
              }}
            >
              {doppler ? tx('多普勒：开') : tx('多普勒：关')}
            </button>
          </>
        )}
      </Freebar>

      <GuideTour
        worldId="black-hole-flyby-next"
        placement="stage"
        steps={guideSteps}
        stagePlan={guideStagePlan}
        defaultOpen={false}
        kicker={tx('导览')}
        replayLabel={tx('重播故事')}
      />
    </div>
  )
}
