import { observeWorldReducedMotion, useWorldReducedMotion, worldPrefersReducedMotion } from '~/lib/world-motion'
import './styles/Rainbow.css'

import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowCounterClockwise, ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Drop, Eye, EyeSlash, PersonSimpleWalk, Rainbow as Bow, SlidersHorizontal, UserFocus } from '@phosphor-icons/react'

import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareableState } from '~/components/experiences/useShareableState'
import {
  buildRainbowProfile,
  exitDirection,
  rainbowAngleDeg,
  sampleGraded,
  traceDropRay,
  waterRefractiveIndex,
  wavelengthToRgb,
  type RainbowProfile,
} from '~/components/experiences/worlds/rainbow/rainbow-optics'
import {
  CURTAIN_HALF_WIDTH_M,
  CURTAIN_TOP_M,
  CURTAIN_X_M,
  EYE_HEIGHT_M,
  antisolarOnCurtain,
  bowPointOnCurtain,
  bowTopElevationDeg,
  buildCamera,
  clamp,
  frameSeconds,
  approach,
  headShadowPoint,
  lerp,
  makeRainDrops,
  smoothstep,
  sunlightDirection,
  type Camera,
  type Vec3,
} from '~/components/experiences/worlds/rainbow/rainbow-scene'
import { openWeather } from '~/components/experiences/worlds/rainbow/weather'
import { Action, Hint, StepBar, Tool, Transport, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { film } from '~/components/experiences/world-kit/film'
import { useI18n } from '~/i18n'
import { useExperienceI18n } from '~/i18n/experience'
import { encodeShareState, readNumber, readOption, SHARE_STATE_PARAM } from '~/lib/share-state'
import { worldPath } from '~/lib/world-urls'
import { dragSun, LONG_NM, MAX_SUN, SHORT_NM, sighting, START_SUN, sunSetting } from './observation'
import { useRainCue } from './rain-cue'
import { drawSightGlass } from './sight-glass'
import { skyDiagram } from './sky-diagram'
import { SunWindow, type Observation } from './SunWindow'

const WORLD_ID = 'rainbow'

/** Three wavelengths are enough to see dispersion without turning the drop into a smear. */
const TRACED_NM = [LONG_NM, 550, SHORT_NM]
const TRACED_COLOURS = TRACED_NM.map((nm) => wavelengthToRgb(nm))
/** Rays traced through the magnified drop; only the upper half, its mirror image adds nothing. */
const FAN_RAYS = 26
/** Angular span of the exit-angle gauge beside the magnified drop. */
const GAUGE_MAX_DEG = 60
/**
 * How much of the broad backscatter glow survives grading. Low enough that the
 * inside of the bow is a hint rather than a wash, which is also what keeps the
 * much fainter secondary bow from being crushed along with it.
 */
const GLOW_GAIN = 0.3
const DROP_COUNT = 5600
/** Walking speed of the observer, metres per second. */
const WALK_SPEED = 2.4

const MID_INDEX = waterRefractiveIndex(550)
const PRIMARY_DEG = rainbowAngleDeg(MID_INDEX, 1)
const SECONDARY_DEG = rainbowAngleDeg(MID_INDEX, 2)
/** Edges of the primary bow for the ends of the visible band, as quoted in the copy. */
const RED_DEG = rainbowAngleDeg(waterRefractiveIndex(660), 1)
const VIOLET_DEG = rainbowAngleDeg(waterRefractiveIndex(400), 1)
/** Impact parameter of the Descartes ray for mid-spectrum light. */
const CAUSTIC_IMPACT = Math.sin(Math.acos(Math.sqrt((MID_INDEX * MID_INDEX - 1) / 3)))
/** The same for light that reflects twice: cos²i = (n² − 1) / (k² + 2k) with k = 2. */
const SECONDARY_IMPACT = Math.sin(Math.acos(Math.sqrt((MID_INDEX * MID_INDEX - 1) / 8)))

const DEG = Math.PI / 180

type ViewId = 'drop' | 'sky'

const CHAPTERS = ['sky', 'drop', 'change', 'walk'] as const
type Chapter = (typeof CHAPTERS)[number]
const STEPS = ['bows', 'once', 'twice', 'gap', 'sun', 'aim', 'mist', 'walk'] as const
type StepId = (typeof STEPS)[number]

type SceneStore = {
  view: ViewId
  magnify: number
  orbit: number
  orbitTarget: number
  sunElevation: number
  sunTarget: number
  walk: number
  walkTarget: number
  /** Sideways position of the observer, metres to their right. */
  side: number
  sideTarget: number
  geometry: number
  geometryTarget: number
  rays: number
  raysTarget: number
  windowOpen: boolean
  observed: boolean
  labels: boolean
  showSecondary: boolean
  scanning: boolean
  impact: number
  colourNotes: boolean
  /** What the magnified drop shows: only its shape, or the rays through it. */
  dropDetail: 'sphere' | 'rays'
  /** Which internal-reflection order the inspected ray follows. */
  inspectOrder: 1 | 2
  /** Progress of the compass sweep that draws the bow's circle, 0..1. */
  sweep: number
  sweepTarget: number
  profile: RainbowProfile
  reducedMotion: boolean
}

function rgba(r: number, g: number, b: number, a: number) {
  return `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${a})`
}

export function Rainbow({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n()
  const { locale } = useI18n()
  const reducedMotion = useWorldReducedMotion()
  const { play: playCue, stop: stopCue } = useRainCue()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const skyRef = useRef<HTMLCanvasElement>(null)
  const weatherRef = useRef<ReturnType<typeof openWeather>>(null)
  const notesRef = useRef<HTMLCanvasElement>(null)
  const closeupRef = useRef<{ cx: number; cy: number; radius: number; rotation: number } | null>(null)
  const incoming = useIncomingShareState()
  const [step, setStep] = useState<StepId>(() => {
    const named = readOption(incoming, 'step', STEPS, 'bows')
    // Links made while the sightline was the opening carry the Sun's height.
    return named === 'bows' && 'sun' in incoming ? 'aim' : named
  })

  // It opens on the rainbow itself.
  const [view, setView] = useState<ViewId>('sky')
  const [sunElevation, setSunElevation] = useState(START_SUN)
  const [observed, setObserved] = useState<Observation>(null)
  const [dropRadiusMm, setDropRadiusMm] = useState(0.5)
  const [showSecondary, setShowSecondary] = useState(true)
  const [scanning, setScanning] = useState(false)
  /** Looking from beside the rain, or through the observer's own eyes. */
  const [aside, setAside] = useState(false)
  const [impact, setImpact] = useState(0.5)
  const [exitDeg, setExitDeg] = useState(0)
  /** Observer position mirrored for the readout, metres forward and to the right. */
  const [position, setPosition] = useState<[number, number]>([0, 0])

  // Rebuilding the profile costs tens of milliseconds, so the slider stays live
  // and the optics catch up a frame later.
  const deferredRadius = useDeferredValue(dropRadiusMm)
  const deferredSecondary = useDeferredValue(showSecondary)
  const profile = useMemo<RainbowProfile>(() => buildRainbowProfile({
    dropRadiusMm: deferredRadius,
    orders: deferredSecondary ? [1, 2] : [1],
    bins: 760,
    samples: 2000,
    slices: 26,
  }), [deferredRadius, deferredSecondary])

  /** Everything the animation loop reads. Story steps and controls both write here. */
  const scene = useRef<SceneStore>({
    view: 'sky',
    magnify: 0,
    orbit: 1,
    orbitTarget: 1,
    sunElevation: START_SUN,
    sunTarget: START_SUN,
    walk: 0,
    walkTarget: 0,
    side: 0,
    sideTarget: 0,
    geometry: 0,
    geometryTarget: 0,
    rays: 0,
    raysTarget: 0,
    windowOpen: step === 'aim',
    observed: false,
    labels: false,
    showSecondary: true,
    scanning: false,
    impact: 0.5,
    colourNotes: false,
    dropDetail: 'rays',
    inspectOrder: 1,
    sweep: 1,
    sweepTarget: 1,
    profile,
    reducedMotion: false,
  })
  scene.current.profile = profile

  const orbitBeforeDrop = useRef(1)
  const applyView = useCallback((next: ViewId) => {
    setView(next)
    const store = scene.current
    if (next === 'drop' && store.view !== 'drop') {
      orbitBeforeDrop.current = store.orbitTarget
      store.orbitTarget = 0
    } else if (next === 'sky' && store.view === 'drop') {
      store.orbitTarget = orbitBeforeDrop.current
    }
    store.view = next
  }, [])

  const applySun = useCallback((next: number) => {
    setSunElevation(next)
    scene.current.sunTarget = next
  }, [])

  const observeSun = useCallback((value: number, source: Observation = 'gesture') => {
    const next = sunSetting(value), store = scene.current
    const last = sighting(store.sunTarget), current = sighting(next)
    if (source === 'gesture' && current.crossing && (!last.crossing || last.order !== current.order)) playCue(current.order)
    store.observed = true
    setObserved(source)
    // The sky and the numeric readout move together, with no easing delay.
    store.sunElevation = next
    applySun(next)
  }, [applySun, playCue])

  const applySecondary = useCallback((next: boolean) => {
    setShowSecondary(next)
    scene.current.showSecondary = next
    scene.current.inspectOrder = next ? 2 : 1
  }, [])

  const applyGeometry = useCallback((next: boolean) => {
    scene.current.geometryTarget = next ? 1 : 0
  }, [])

  const applyImpact = useCallback((next: number) => {
    const store = scene.current
    store.scanning = false
    store.impact = next
    setScanning(false)
    setImpact(next)
  }, [])

  // --- drawing -----------------------------------------------------------
  useEffect(() => {
    const canvas = skyRef.current
    if (!canvas) return
    weatherRef.current = openWeather(canvas, makeRainDrops(DROP_COUNT))
    return () => {
      weatherRef.current?.close()
      weatherRef.current = null
    }
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const context = canvas.getContext('2d')
    if (!context) return

    scene.current.reducedMotion = worldPrefersReducedMotion()
    const onMotionChange = () => { scene.current.reducedMotion = worldPrefersReducedMotion() }
    const stopObservingMotion = observeWorldReducedMotion(onMotionChange)

    const gaugeCanvas = document.createElement('canvas')
    const gaugeContext = gaugeCanvas.getContext('2d')
    if (!gaugeContext) return
    const gaugeCache = { key: '', canvas: gaugeCanvas, context: gaugeContext }
    let diagram: ReturnType<typeof skyDiagram> | undefined
    let sketch = false
    let profileSerial = 0
    let lastProfile: RainbowProfile | null = null

    let raf = 0
    let clock = 0
    let shownImpact = -1
    let shownExit = -1
    let shownPosition: [number, number] = [0, 0]
    let lastFrame: number | undefined
    const colour: [number, number, number] = [0, 0, 0]
    const store = scene.current

    const eyeOf = (): Vec3 => [store.walk, EYE_HEIGHT_M, store.side]

    const drawSunbeams = (camera: Camera, alpha: number) => {
      if (alpha < 0.01) return
      const sun = sunlightDirection(store.sunElevation)
      context.save()
      context.globalCompositeOperation = 'lighter'
      context.lineWidth = 1.2
      let labelAt: [number, number] | null = null
      for (let i = 0; i < 14; i += 1) {
        const anchor: Vec3 = [store.walk - 34, 3 + i * 4.6, store.side + ((i % 5) - 2) * 9]
        const reach = (CURTAIN_X_M - anchor[0]) / sun[0]
        const start = camera.project([anchor[0] - sun[0] * 40, anchor[1] - sun[1] * 40, anchor[2]])
        const end = camera.project([anchor[0] + sun[0] * reach, anchor[1] + sun[1] * reach, anchor[2]])
        if (!start || !end) continue
        if (!labelAt && start[0] > 0 && start[1] > 40 && start[1] < camera.height * 0.6) labelAt = [start[0], start[1]]
        const beam = context.createLinearGradient(start[0], start[1], end[0], end[1])
        beam.addColorStop(0, rgba(255, 232, 190, 0.02 * alpha))
        beam.addColorStop(0.3, rgba(255, 236, 200, 0.4 * alpha))
        beam.addColorStop(1, rgba(255, 240, 210, 0.08 * alpha))
        context.strokeStyle = beam
        context.beginPath()
        context.moveTo(start[0], start[1])
        context.lineTo(end[0], end[1])
        context.stroke()
      }
      // A warm wash where the beams enter the frame: the sun itself is behind the camera.
      const glowAt = camera.project([store.walk - 74, 24 - sun[1] * 40, store.side])
      if (glowAt) {
        const glow = context.createRadialGradient(glowAt[0], glowAt[1], 0, glowAt[0], glowAt[1], Math.min(camera.width, camera.height) * 0.45)
        glow.addColorStop(0, rgba(255, 214, 150, 0.32 * alpha))
        glow.addColorStop(1, rgba(255, 214, 150, 0))
        context.fillStyle = glow
        context.fillRect(0, 0, camera.width, camera.height)
      }
      context.restore()
      if (labelAt) {
        context.save()
        context.globalAlpha = alpha
        context.font = '600 13px Manrope, system-ui, sans-serif'
        context.fillStyle = 'rgba(255, 236, 200, 0.92)'
        context.textAlign = 'left'
        context.textBaseline = 'middle'
        context.fillText(
          tx('阳光：太阳在你背后'),
          clamp(labelAt[0] + 14, 12, camera.width - 170),
          clamp(labelAt[1] + 18, 60, camera.height - 20),
        )
        context.restore()
      }
    }

    const drawObserver = (camera: Camera, eye: Vec3, alpha: number) => {
      const feet = camera.project([eye[0], 0, eye[2]])
      const crown = camera.project([eye[0], 1.76, eye[2]])
      if (!feet || !crown || alpha < 0.01) return
      const heightPx = feet[1] - crown[1]
      if (heightPx < 3) return
      const fade = alpha * smoothstep(4, 12, feet[2])
      if (fade < 0.01) return
      const x = feet[0]
      const w = heightPx * 0.3
      context.save()
      context.globalAlpha = fade
      const body = context.createLinearGradient(x - w * 0.5, 0, x + w * 0.5, 0)
      body.addColorStop(0, '#ffe2b4')
      body.addColorStop(0.22, '#2c313a')
      body.addColorStop(1, '#14171d')
      context.fillStyle = body
      const shoulders = feet[1] - heightPx * 0.8
      context.beginPath()
      context.roundRect(x - w * 0.5, shoulders, w, heightPx * 0.8, w * 0.32)
      context.fill()
      context.beginPath()
      context.arc(x, feet[1] - heightPx * 0.885, heightPx * 0.095, 0, Math.PI * 2)
      context.fill()
      // From outside, name the figure: this tiny person is you.
      const tag = fade * smoothstep(0.92, 0.6, store.orbit)
      if (tag > 0.02) {
        const top = crown[1] - 10
        context.globalAlpha = tag
        context.strokeStyle = 'rgba(255, 228, 182, 0.75)'
        context.lineWidth = 1
        context.beginPath()
        context.moveTo(x, top)
        context.lineTo(x, top - 16)
        context.stroke()
        context.font = '700 13px Manrope, system-ui, sans-serif'
        context.fillStyle = 'rgba(255, 232, 190, 0.98)'
        context.textAlign = 'center'
        context.textBaseline = 'bottom'
        context.shadowColor = '#05080f'
        context.shadowBlur = 8
        context.fillText(tx('你'), x, top - 20)
      }
      context.restore()
    }

    const ringPath = (camera: Camera, eye: Vec3, bowDeg: number, aboveGround: boolean, fraction = 1) => {
      const path = new Path2D()
      let open = false
      const steps = Math.round(180 * clamp(fraction, 0, 1))
      for (let step = 0; step <= steps; step += 1) {
        const phi = -180 + step * 2
        const point = bowPointOnCurtain(eye, store.sunElevation, bowDeg, phi)
        const keep = point && ((point[1] >= 0) === aboveGround)
        const screen = keep ? camera.project(point) : null
        if (!screen) {
          open = false
          continue
        }
        if (!open) path.moveTo(screen[0], screen[1])
        else path.lineTo(screen[0], screen[1])
        open = true
      }
      return path
    }

    /** Cone, axis, ring and the head-shadow marker: the geometry the bow is made of. */
    const drawGeometry = (camera: Camera, eye: Vec3, alpha: number) => {
      if (alpha < 0.01) return
      context.save()
      context.globalAlpha = alpha
      context.lineWidth = 1.2
      context.shadowColor = '#05080f'
      context.shadowBlur = 6

      const sweep = clamp(store.sweep, 0, 1)
      const bows = store.showSecondary && sweep >= 1 ? [PRIMARY_DEG, SECONDARY_DEG] : [PRIMARY_DEG]
      for (const bowDeg of bows) {
        const tone = bowDeg === PRIMARY_DEG ? '255, 222, 160' : '160, 196, 240'
        const fraction = bowDeg === PRIMARY_DEG ? sweep : 1
        context.setLineDash([])
        context.strokeStyle = `rgba(${tone}, 0.8)`
        context.stroke(ringPath(camera, eye, bowDeg, true, fraction))
        context.setLineDash([3, 7])
        context.strokeStyle = `rgba(${tone}, 0.42)`
        context.stroke(ringPath(camera, eye, bowDeg, false, fraction))
      }
      // The compass hand: one 42° direction swung round the axis, tracing the circle.
      const eyeForSweep = camera.project(eye)
      if (sweep < 1 && eyeForSweep) {
        const tip = bowPointOnCurtain(eye, store.sunElevation, PRIMARY_DEG, -180 + 360 * sweep)
        const tipScreen = tip ? camera.project(tip) : null
        if (tipScreen) {
          context.setLineDash([])
          context.strokeStyle = 'rgba(255, 240, 200, 0.95)'
          context.lineWidth = 1.8
          context.beginPath()
          context.moveTo(eyeForSweep[0], eyeForSweep[1])
          context.lineTo(tipScreen[0], tipScreen[1])
          context.stroke()
          context.fillStyle = 'rgba(255, 244, 214, 1)'
          context.beginPath()
          context.arc(tipScreen[0], tipScreen[1], 4, 0, Math.PI * 2)
          context.fill()
        }
      }

      // The axis of the cone: through the head's shadow to the antisolar point.
      const eyeScreen = camera.project(eye)
      const anti = antisolarOnCurtain(eye, store.sunElevation)
      const antiScreen = camera.project(anti)
      context.setLineDash([5, 7])
      context.strokeStyle = 'rgba(255, 224, 168, 0.72)'
      if (eyeScreen && antiScreen) {
        context.beginPath()
        context.moveTo(eyeScreen[0], eyeScreen[1])
        context.lineTo(antiScreen[0], antiScreen[1])
        context.stroke()
      }
      context.setLineDash([])
      if (antiScreen) {
        context.beginPath()
        context.arc(antiScreen[0], antiScreen[1], 4.5, 0, Math.PI * 2)
        context.strokeStyle = 'rgba(255, 224, 168, 0.9)'
        context.stroke()
      }

      // Lines of the cone, eye to ring.
      context.strokeStyle = 'rgba(255, 228, 176, 0.5)'
      context.lineWidth = 1
      const topScreen = (() => {
        const point = bowPointOnCurtain(eye, store.sunElevation, PRIMARY_DEG, 0)
        return point ? camera.project(point) : null
      })()
      if (eyeScreen && sweep >= 1) {
        for (const phi of [0, -52, 52, -98, 98, -140, 140]) {
          const point = bowPointOnCurtain(eye, store.sunElevation, PRIMARY_DEG, phi)
          const screen = point ? camera.project(point) : null
          if (!screen) continue
          context.beginPath()
          context.moveTo(eyeScreen[0], eyeScreen[1])
          context.lineTo(screen[0], screen[1])
          context.stroke()
        }
      }

      // The angle itself, marked at the eye between the axis and the top of the bow.
      if (eyeScreen && antiScreen && topScreen && eyeScreen[2] > 12) {
        const axisAngle = Math.atan2(antiScreen[1] - eyeScreen[1], antiScreen[0] - eyeScreen[0])
        const topAngle = Math.atan2(topScreen[1] - eyeScreen[1], topScreen[0] - eyeScreen[0])
        const radius = Math.min(camera.width, camera.height) * 0.11
        context.beginPath()
        context.strokeStyle = 'rgba(255, 224, 168, 0.95)'
        context.lineWidth = 1.5
        context.arc(eyeScreen[0], eyeScreen[1], radius, Math.min(axisAngle, topAngle), Math.max(axisAngle, topAngle))
        context.stroke()
        const mid = (axisAngle + topAngle) / 2
        context.font = '700 14px Manrope, system-ui, sans-serif'
        context.fillStyle = 'rgba(255, 232, 186, 0.98)'
        context.textAlign = 'left'
        context.textBaseline = 'middle'
        context.fillText(
          `${PRIMARY_DEG.toFixed(0)}°`,
          eyeScreen[0] + Math.cos(mid) * (radius + 12),
          eyeScreen[1] + Math.sin(mid) * (radius + 12),
        )
      }

      // Where the shadow of the head lands, labelled: that is the centre of the bow.
      const shadow = headShadowPoint(eye, store.sunElevation, CURTAIN_X_M - 2 - eye[0])
      const shadowScreen = camera.project(shadow)
      if (shadowScreen && store.sunElevation > 2.5 && shadowScreen[2] > 6) {
        context.beginPath()
        context.arc(shadowScreen[0], shadowScreen[1], 4, 0, Math.PI * 2)
        context.strokeStyle = 'rgba(255, 224, 168, 0.9)'
        context.lineWidth = 1.3
        context.stroke()
        context.font = '600 12px Manrope, system-ui, sans-serif'
        context.fillStyle = 'rgba(255, 228, 176, 0.95)'
        context.textAlign = 'left'
        context.textBaseline = 'middle'
        context.fillText(tx('你头影的方向'), shadowScreen[0] + 10, shadowScreen[1])
      }
      context.restore()
    }

    /** A handful of drops on the bow, each with the sunbeam that feeds it and the ray it sends to the eye. */
    const drawReturnRays = (camera: Camera, eye: Vec3, alpha: number) => {
      if (alpha < 0.01) return
      const sun = sunlightDirection(store.sunElevation)
      const eyeScreen = camera.project(eye)
      if (!eyeScreen) return
      context.save()
      context.globalCompositeOperation = 'lighter'
      const picks: Array<[number, number]> = [
        [RED_DEG, 0], [41.9, -46], [41.5, 46], [41.1, -84], [VIOLET_DEG, 84], [41.7, -122], [41.3, 122],
      ]
      for (const [bowDeg, phi] of picks) {
        const point = bowPointOnCurtain(eye, store.sunElevation, bowDeg, phi)
        if (!point || point[1] < 0) continue
        const screen = camera.project(point)
        const from = camera.project([point[0] - sun[0] * 70, point[1] - sun[1] * 70, point[2]])
        if (!screen) continue
        sampleGraded(store.profile, bowDeg, colour, GLOW_GAIN)
        const peak = Math.max(colour[0], colour[1], colour[2], 1e-3)
        const tone = `${Math.round(255 * colour[0] / peak)}, ${Math.round(255 * colour[1] / peak)}, ${Math.round(255 * colour[2] / peak)}`
        if (from) {
          const beam = context.createLinearGradient(from[0], from[1], screen[0], screen[1])
          beam.addColorStop(0, rgba(255, 238, 205, 0))
          beam.addColorStop(1, rgba(255, 238, 205, 0.5 * alpha))
          context.strokeStyle = beam
          context.lineWidth = 1
          context.beginPath()
          context.moveTo(from[0], from[1])
          context.lineTo(screen[0], screen[1])
          context.stroke()
        }
        context.strokeStyle = `rgba(${tone}, ${0.85 * alpha})`
        context.lineWidth = 1.6
        context.beginPath()
        context.moveTo(screen[0], screen[1])
        context.lineTo(eyeScreen[0], eyeScreen[1])
        context.stroke()
        context.fillStyle = `rgba(${tone}, ${alpha})`
        context.beginPath()
        context.arc(screen[0], screen[1], 3.4, 0, Math.PI * 2)
        context.fill()
        // Pulses of light travelling sun → drop → eye, so the direction is unmistakable.
        if (from && !store.reducedMotion) {
          const legA = Math.hypot(screen[0] - from[0], screen[1] - from[1])
          const legB = Math.hypot(eyeScreen[0] - screen[0], eyeScreen[1] - screen[1])
          const total = legA + legB
          for (let k = 0; k < 3; k += 1) {
            const t = ((clock * 0.28 + k / 3 + phi / 900) % 1 + 1) % 1
            const along = t * total
            let x: number
            let y: number
            let colourNow: string
            if (along < legA) {
              const f = along / legA
              x = from[0] + (screen[0] - from[0]) * f
              y = from[1] + (screen[1] - from[1]) * f
              colourNow = `rgba(255, 240, 210, ${0.9 * alpha})`
            } else {
              const f = (along - legA) / legB
              x = screen[0] + (eyeScreen[0] - screen[0]) * f
              y = screen[1] + (eyeScreen[1] - screen[1]) * f
              colourNow = `rgba(${tone}, ${alpha})`
            }
            context.fillStyle = colourNow
            context.beginPath()
            context.arc(x, y, 2.6, 0, Math.PI * 2)
            context.fill()
          }
        }
      }
      context.restore()
    }

    /**
     * The magnified drop. Drawn in the drop's own frame — light travelling along
     * +x — then rotated to match the sun's slant in the scene, so when the view
     * pulls back the rays still point the way the scene's sunbeams do.
     */
    const drawCloseup = (cx: number, cy: number, radius: number, rotation: number, alpha: number, width: number, height: number) => {
      if (alpha < 0.01 || radius < 1) return
      const cosR = Math.cos(rotation)
      const sinR = Math.sin(rotation)
      const toScreen = (lx: number, ly: number): [number, number] => [
        cx + radius * (lx * cosR + ly * sinR),
        cy + radius * (lx * sinR - ly * cosR),
      ]
      const impactOf = (index: number) => 0.03 + (index / (FAN_RAYS - 1)) * 0.955
      const inspectOrder = store.showSecondary ? store.inspectOrder : 1
      const sense = inspectOrder === 2 ? -1 : 1
      const picked = sense * clamp(Math.abs(store.impact), 0.03, 0.985)
      const orders = [inspectOrder]
      const reach = Math.min(Math.hypot(width, height) / radius, 40)
      const fade = alpha

      context.save()
      context.globalAlpha = fade

      // --- incoming sunlight -------------------------------------------
      context.save()
      context.globalCompositeOperation = 'lighter'
      context.lineWidth = 1
      const [bx0, by0] = toScreen(-3.8, 0.5)
      const [bx1, by1] = toScreen(-0.6, 0.5)
      const beam = context.createLinearGradient(bx0, by0, bx1, by1)
      beam.addColorStop(0, 'rgba(255, 243, 218, 0)')
      beam.addColorStop(1, 'rgba(255, 246, 226, 0.6)')
      context.strokeStyle = beam
      context.beginPath()
      for (let i = 0; i < FAN_RAYS; i += 1) {
        const b = sense * impactOf(i)
        const entry = traceDropRay(b, MID_INDEX, 1).path[0]
        context.moveTo(...toScreen(-3.8, b))
        context.lineTo(...toScreen(entry[0], entry[1]))
      }
      context.stroke()
      context.restore()

      // --- the drop ------------------------------------------------------
      const [hx, hy] = toScreen(-0.36, 0.4)
      const shade = context.createRadialGradient(hx, hy, radius * 0.04, cx, cy, radius * 1.04)
      shade.addColorStop(0, 'rgba(206, 232, 255, 0.28)')
      shade.addColorStop(0.45, 'rgba(96, 132, 172, 0.12)')
      shade.addColorStop(0.87, 'rgba(24, 40, 62, 0.1)')
      shade.addColorStop(1, 'rgba(150, 196, 240, 0.3)')
      context.beginPath()
      context.arc(cx, cy, radius, 0, Math.PI * 2)
      context.fillStyle = shade
      context.fill()
      context.strokeStyle = 'rgba(178, 214, 250, 0.5)'
      context.lineWidth = 1.2
      context.stroke()

      if (store.dropDetail === 'sphere') {
        // Only the shape matters here: a glossy sphere with its size named.
        const [gx, gy] = toScreen(-0.42, 0.46)
        const gloss = context.createRadialGradient(gx, gy, 0, gx, gy, radius * 0.5)
        gloss.addColorStop(0, 'rgba(255, 255, 255, 0.55)')
        gloss.addColorStop(1, 'rgba(255, 255, 255, 0)')
        context.fillStyle = gloss
        context.beginPath()
        context.arc(cx, cy, radius, 0, Math.PI * 2)
        context.fill()
        if (radius >= 14) {
          // Diameter bar under the drop.
          const [ax, ay] = toScreen(-1, -1.28)
          const [bx, by] = toScreen(1, -1.28)
          context.strokeStyle = 'rgba(206, 220, 236, 0.7)'
          context.lineWidth = 1
          context.beginPath()
          context.moveTo(ax, ay)
          context.lineTo(bx, by)
          context.stroke()
          for (const [tx0, ty0] of [[ax, ay], [bx, by]]) {
            context.beginPath()
            context.arc(tx0, ty0, 2, 0, Math.PI * 2)
            context.fillStyle = 'rgba(206, 220, 236, 0.9)'
            context.fill()
          }
          const [lx, ly] = toScreen(0, -1.55)
          context.font = '600 13px Manrope, system-ui, sans-serif'
          context.fillStyle = 'rgba(230, 238, 248, 0.92)'
          context.textAlign = 'center'
          context.textBaseline = 'middle'
          context.fillText(tx('直径约 1 毫米'), lx, ly)
          const sunLabel = toScreen(-3.7, sense * 1.16)
          context.font = '500 12px Manrope, system-ui, sans-serif'
          context.fillStyle = 'rgba(206, 220, 236, 0.72)'
          context.textAlign = 'left'
          context.fillText(tx('阳光'), clamp(sunLabel[0], 8, width - 60), clamp(sunLabel[1], 90, height - 16))
        }
        context.restore()
        return undefined
      }

      // --- ray fan -------------------------------------------------------
      const strokeRay = (b: number, index: number, order: number) => {
        const traced = traceDropRay(b, index, order)
        context.moveTo(...toScreen(traced.path[0][0], traced.path[0][1]))
        for (let hit = 1; hit < traced.path.length; hit += 1) {
          context.lineTo(...toScreen(traced.path[hit][0], traced.path[hit][1]))
        }
        const last = traced.path[traced.path.length - 1]
        const [dx, dy] = exitDirection(traced)
        context.lineTo(...toScreen(last[0] + dx * reach, last[1] + dy * reach))
        return traced
      }
      context.save()
      context.globalCompositeOperation = 'lighter'
      context.lineWidth = 1
      for (const order of orders) {
        const dim = 0.42
        for (let slice = 0; slice < TRACED_NM.length; slice += 1) {
          const index = waterRefractiveIndex(TRACED_NM[slice])
          const [cr, cg, cb] = TRACED_COLOURS[slice]
          context.strokeStyle = rgba(cr, cg, cb, 0.2 * dim)
          context.beginPath()
          for (let ray = 0; ray < FAN_RAYS; ray += 1) strokeRay(sense * impactOf(ray), index, order)
          context.stroke()
        }
      }
      context.restore()

      // --- the ray under inspection ---------------------------------------
      context.save()
      context.globalCompositeOperation = 'lighter'
      context.lineWidth = 1.9
      context.lineJoin = 'round'
      let pickedExitDeg = 0
      for (let slice = 0; slice < TRACED_NM.length; slice += 1) {
        const index = waterRefractiveIndex(TRACED_NM[slice])
        const [cr, cg, cb] = TRACED_COLOURS[slice]
        context.strokeStyle = rgba(cr, cg, cb, 0.78)
        context.beginPath()
        const entry = traceDropRay(picked, index, inspectOrder).path[0]
        context.moveTo(...toScreen(-3.8, picked))
        context.lineTo(...toScreen(entry[0], entry[1]))
        const traced = strokeRay(picked, index, inspectOrder)
        if (slice === 1) pickedExitDeg = traced.scatterDeg
        context.stroke()
      }
      context.restore()
      const pathRay = traceDropRay(picked, MID_INDEX, inspectOrder)
      const pathPoints = [toScreen(-3.8, picked), ...pathRay.path.map(([x, y]) => toScreen(x, y))]
      const lastHit = pathRay.path[pathRay.path.length - 1]
      const outgoing = exitDirection(pathRay)
      pathPoints.push(toScreen(lastHit[0] + outgoing[0] * 3, lastHit[1] + outgoing[1] * 3))
      const lengths = pathPoints.slice(1).map((p, i) => Math.hypot(p[0] - pathPoints[i][0], p[1] - pathPoints[i][1]))
      let travel = ((clock * 0.22) % 1) * lengths.reduce((a, b) => a + b, 0)
      for (let i = 0; i < lengths.length; i += 1) {
        if (travel <= lengths[i]) {
          const t = travel / Math.max(lengths[i], 0.001)
          context.save()
          context.shadowBlur = 14
          context.shadowColor = '#fff3ce'
          context.fillStyle = '#fff9e8'
          context.beginPath()
          context.arc(lerp(pathPoints[i][0], pathPoints[i + 1][0], t), lerp(pathPoints[i][1], pathPoints[i + 1][1], t), 3, 0, Math.PI * 2)
          context.fill()
          context.restore()
          break
        }
        travel -= lengths[i]
      }
      for (let bounce = 1; bounce <= inspectOrder; bounce += 1) {
        const hit = pathRay.path[bounce]
        const [x, y] = toScreen(hit[0] * 1.16, hit[1] * 1.16)
        context.beginPath()
        context.arc(x, y, 10, 0, Math.PI * 2)
        context.fillStyle = 'rgba(20, 32, 48, 0.95)'
        context.fill()
        context.strokeStyle = 'rgba(255, 219, 152, 0.7)'
        context.stroke()
        context.font = '600 12px system-ui'
        context.fillStyle = '#ffe3a8'
        context.textAlign = 'center'
        context.textBaseline = 'middle'
        context.fillText(String(bounce), x, y)
      }
      const entry = traceDropRay(picked, MID_INDEX, inspectOrder).path[0]
      const [mx, my] = toScreen(entry[0], entry[1])
      context.beginPath()
      context.arc(mx, my, 3.4, 0, Math.PI * 2)
      context.fillStyle = 'rgba(255, 250, 236, 0.96)'
      context.fill()

      if (radius < 14) {
        context.restore()
        return pickedExitDeg
      }

      // --- the axis straight back at the sun ------------------------------
      context.save()
      context.setLineDash([5, 7])
      context.strokeStyle = 'rgba(196, 214, 236, 0.36)'
      context.lineWidth = 1
      context.beginPath()
      context.moveTo(cx, cy)
      context.lineTo(...toScreen(-3.1, 0))
      context.stroke()
      context.restore()

      // --- exit-angle gauge ----------------------------------------------
      // An angle gauge, not a screen: the returning rays are a parallel bundle
      // and never meet at any finite point. Only where they point matters, so
      // the gauge reads their direction and shows how much light heads each way.
      const gaugeRadius = radius * 2.3
      const bandWidth = Math.max(radius * 0.17, 10)
      const localDir = (deg: number): [number, number] => [-Math.cos(deg * DEG), -Math.sin(deg * DEG)]
      const gaugePoint = (deg: number, distance: number): [number, number] => {
        const [lx, ly] = localDir(deg)
        return toScreen((lx * distance) / radius, (ly * distance) / radius)
      }
      const screenAngle = (deg: number) => {
        const [ax, ay] = gaugePoint(deg, gaugeRadius)
        return Math.atan2(ay - cy, ax - cx)
      }

      const a0 = screenAngle(0)
      const a1 = screenAngle(GAUGE_MAX_DEG)
      const anticlockwise = ((a1 - a0 + Math.PI * 3) % (Math.PI * 2)) - Math.PI < 0

      // The band and its pile-up bars only change with the optics profile or
      // the layout, so they are painted once into a cache and blitted per frame.
      const gaugeKey = `${radius.toFixed(1)}|${rotation.toFixed(3)}|${cx.toFixed(1)}|${cy.toFixed(1)}|${width}|${height}|${profileSerial}`
      if (gaugeCache.key !== gaugeKey) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2)
        if (gaugeCache.canvas.width !== Math.round(width * dpr) || gaugeCache.canvas.height !== Math.round(height * dpr)) {
          gaugeCache.canvas.width = Math.round(width * dpr)
          gaugeCache.canvas.height = Math.round(height * dpr)
        }
        const gc = gaugeCache.context
        gc.setTransform(dpr, 0, 0, dpr, 0, 0)
        gc.clearRect(0, 0, width, height)
        gc.lineWidth = bandWidth
        gc.strokeStyle = 'rgba(4, 6, 10, 0.82)'
        gc.beginPath()
        gc.arc(cx, cy, gaugeRadius, a0, a1, anticlockwise)
        gc.stroke()
        gc.globalCompositeOperation = 'lighter'
        const steps = 150
        for (let step = 0; step < steps; step += 1) {
          const deg = (step / steps) * GAUGE_MAX_DEG
          sampleGraded(store.profile, deg, colour, GLOW_GAIN)
          const luma = Math.max(colour[0], colour[1], colour[2])
          const r = Math.min(Math.pow(colour[0], 0.62) * 262, 255)
          const g = Math.min(Math.pow(colour[1], 0.62) * 262, 255)
          const b = Math.min(Math.pow(colour[2], 0.62) * 262, 255)
          gc.strokeStyle = `rgb(${r}, ${g}, ${b})`
          gc.lineWidth = bandWidth
          gc.beginPath()
          gc.arc(cx, cy, gaugeRadius, screenAngle(deg), screenAngle(((step + 1.4) / steps) * GAUGE_MAX_DEG), anticlockwise)
          gc.stroke()
          // Pile-up bars: how many rays leave in this direction.
          if (luma > 0.02) {
            const spike = Math.pow(luma, 0.55) * radius * 0.8
            const inner = gaugePoint(deg, gaugeRadius + bandWidth * 0.5 + 2)
            const outer = gaugePoint(deg, gaugeRadius + bandWidth * 0.5 + 2 + spike)
            gc.lineWidth = Math.max((gaugeRadius * GAUGE_MAX_DEG * DEG) / steps, 1)
            gc.strokeStyle = `rgba(${r}, ${g}, ${b}, 0.55)`
            gc.beginPath()
            gc.moveTo(inner[0], inner[1])
            gc.lineTo(outer[0], outer[1])
            gc.stroke()
          }
        }
        gc.globalCompositeOperation = 'source-over'
        gaugeCache.key = gaugeKey
      }
      context.drawImage(gaugeCache.canvas, 0, 0, width, height)

      context.strokeStyle = 'rgba(158, 182, 208, 0.36)'
      context.lineWidth = 1
      context.beginPath()
      context.arc(cx, cy, gaugeRadius - bandWidth / 2, a0, a1, anticlockwise)
      context.stroke()
      context.beginPath()
      context.arc(cx, cy, gaugeRadius + bandWidth / 2, a0, a1, anticlockwise)
      context.stroke()

      // Ticks.
      context.font = '500 12px Manrope, system-ui, sans-serif'
      context.fillStyle = 'rgba(186, 205, 226, 0.7)'
      context.textAlign = 'center'
      context.textBaseline = 'middle'
      for (const deg of [0, 20, 60]) {
        const a = gaugePoint(deg, gaugeRadius - bandWidth / 2 - 2)
        const b = gaugePoint(deg, gaugeRadius - bandWidth / 2 - 9)
        context.strokeStyle = 'rgba(186, 205, 226, 0.6)'
        context.beginPath()
        context.moveTo(a[0], a[1])
        context.lineTo(b[0], b[1])
        context.stroke()
        const label = gaugePoint(deg, gaugeRadius - bandWidth / 2 - 22)
        context.fillText(`${deg}°`, label[0], label[1])
      }

      // The caustic: where the light piles up. On a tall screen the outside of
      // the gauge runs off the left edge, so the words move inside it.
      const portrait = height > width
      const causticIn = gaugePoint(PRIMARY_DEG, gaugeRadius + bandWidth / 2 + radius * 0.82)
      const causticOut = gaugePoint(PRIMARY_DEG, gaugeRadius + bandWidth / 2 + radius * 1.0)
      context.strokeStyle = 'rgba(255, 218, 150, 0.9)'
      context.lineWidth = 1.4
      context.beginPath()
      context.moveTo(causticIn[0], causticIn[1])
      context.lineTo(causticOut[0], causticOut[1])
      context.stroke()
      if (!store.colourNotes && inspectOrder === 1) {
        const causticLabel = portrait
          ? gaugePoint(PRIMARY_DEG, gaugeRadius - bandWidth / 2 - radius * 0.86)
          : gaugePoint(PRIMARY_DEG, gaugeRadius + bandWidth / 2 + radius * 1.16)
        context.font = '700 14px Manrope, system-ui, sans-serif'
        context.fillStyle = 'rgba(255, 226, 170, 0.98)'
        context.fillText(`${PRIMARY_DEG.toFixed(1)}°`, causticLabel[0], causticLabel[1])
        context.font = '500 12px Manrope, system-ui, sans-serif'
        context.fillStyle = 'rgba(255, 226, 170, 0.8)'
        context.fillText(tx('主虹 · 一次反射'), causticLabel[0], causticLabel[1] + 16)
      }

      // The second bow's edge, when its light is traced.
      if (store.showSecondary) {
        const label = portrait
          ? gaugePoint(SECONDARY_DEG, gaugeRadius - bandWidth / 2 - radius * 0.86)
          : gaugePoint(SECONDARY_DEG, gaugeRadius + bandWidth / 2 + radius * 0.5)
        const tickA = gaugePoint(SECONDARY_DEG, gaugeRadius + bandWidth / 2 + 2)
        const tickB = gaugePoint(SECONDARY_DEG, gaugeRadius + bandWidth / 2 + radius * 0.3)
        context.strokeStyle = 'rgba(170, 206, 246, 0.9)'
        context.lineWidth = 1.3
        context.beginPath()
        context.moveTo(tickA[0], tickA[1])
        context.lineTo(tickB[0], tickB[1])
        context.stroke()
        context.font = '700 13px Manrope, system-ui, sans-serif'
        context.fillStyle = 'rgba(190, 216, 248, 0.98)'
        context.fillText(`${SECONDARY_DEG.toFixed(1)}°`, label[0], label[1])
        context.font = '500 12px Manrope, system-ui, sans-serif'
        context.fillStyle = 'rgba(190, 216, 248, 0.8)'
        context.fillText(tx('副虹 · 两次反射'), label[0], label[1] + 15)
      }

      // Per-colour edges: red furthest out, violet furthest in.
      if (store.colourNotes) {
        const notes: Array<[number, number, string, number]> = [
          [RED_DEG, 0, tx('红'), portrait ? -(bandWidth / 2 + radius * 0.5) : bandWidth / 2 + radius * 1.16],
          [VIOLET_DEG, 2, tx('紫'), -(bandWidth / 2 + radius * (portrait ? 1.3 : 0.62))],
        ]
        for (const [deg, slice, name, offset] of notes) {
          const [cr, cg, cb] = TRACED_COLOURS[slice]
          const inward = offset < 0
          const a = gaugePoint(deg, gaugeRadius + (inward ? -bandWidth / 2 - 2 : bandWidth / 2 + 2))
          const b = gaugePoint(deg, gaugeRadius + (inward ? -bandWidth / 2 - 14 : bandWidth / 2 + radius * 0.82))
          context.strokeStyle = rgba(cr, cg, cb, 0.95)
          context.lineWidth = 1.6
          context.beginPath()
          context.moveTo(a[0], a[1])
          context.lineTo(b[0], b[1])
          context.stroke()
          context.font = '700 13px Manrope, system-ui, sans-serif'
          context.fillStyle = rgba(cr, cg, cb, 1)
          const label = gaugePoint(deg, gaugeRadius + offset)
          context.fillText(`${name} ${deg.toFixed(1)}°`, label[0], label[1])
        }
      }

      // Live marker of the inspected ray.
      if (pickedExitDeg <= GAUGE_MAX_DEG) {
      const markerDeg = pickedExitDeg
      const m0 = gaugePoint(markerDeg, gaugeRadius - bandWidth / 2 - 3)
      const m1 = gaugePoint(markerDeg, gaugeRadius - bandWidth / 2 - 13)
      context.strokeStyle = 'rgba(255, 250, 235, 0.95)'
      context.lineWidth = 2
      context.beginPath()
      context.moveTo(m0[0], m0[1])
      context.lineTo(m1[0], m1[1])
      context.stroke()
      const nearCaustic = Math.abs(markerDeg - (inspectOrder === 2 ? SECONDARY_DEG : PRIMARY_DEG)) < (portrait ? 5 : 3)
      if (!(store.colourNotes || portrait) || !nearCaustic) {
        context.font = '600 12px Manrope, system-ui, sans-serif'
        context.fillStyle = 'rgba(255, 250, 235, 0.95)'
        const label = gaugePoint(markerDeg, gaugeRadius - bandWidth / 2 - (portrait ? radius * 0.36 : 44))
        context.fillText(`${pickedExitDeg.toFixed(1)}°`, label[0], label[1])
      }

      }

      // Words that name what is on screen.
      context.font = '500 12px Manrope, system-ui, sans-serif'
      context.fillStyle = 'rgba(206, 220, 236, 0.72)'
      context.textAlign = 'left'
      const sunLabel = toScreen(-3.7, sense * 1.16)
      context.fillText(tx('阳光'), clamp(sunLabel[0], 8, width - 60), clamp(sunLabel[1], 90, height - 16))
      const axisLabel = toScreen(-2.4, 0.16)
      context.fillText(tx('朝太阳的方向'), clamp(axisLabel[0], 8, width - 100), clamp(axisLabel[1], 16, height - 16))
      const eyeLabel = gaugePoint(GAUGE_MAX_DEG + 4, gaugeRadius + bandWidth / 2 + radius * 0.55)
      context.textAlign = 'center'
      context.fillText(tx('出射方向'), clamp(eyeLabel[0], 50, width - 50), clamp(eyeLabel[1], 16, height - 16))

      context.restore()
      return pickedExitDeg
    }

    // The story text lies over the sky on a phone and is longer in English: labels stay below it.
    let storyEnd = 0
    let storyAge = 0
    let sightKey = ''
    const drawSkyNotes = (camera: Camera, eye: Vec3, alpha: number) => {
      const overlay = notesRef.current
      const nc = overlay?.getContext('2d')
      if (!overlay || !nc) return
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      if (overlay.width !== Math.round(camera.width * dpr) || overlay.height !== Math.round(camera.height * dpr)) {
        overlay.width = Math.round(camera.width * dpr)
        overlay.height = Math.round(camera.height * dpr)
      }
      nc.setTransform(dpr, 0, 0, dpr, 0, 0)
      if (store.windowOpen && store.orbit > 0.99 && alpha > 0.95) {
        // The reticle is independent of moving rain. Repaint the high-DPI
        // overlay only when its measurements or its framing change.
        const key = [overlay.width, overlay.height, dpr, store.sunElevation, store.observed].join('/')
        if (key === sightKey) return
        sightKey = key
        const portrait = camera.height >= camera.width
        const root = overlay.parentElement
        const origin = overlay.getBoundingClientRect().top
        const title = portrait && root?.querySelector('.wk-title')?.getBoundingClientRect()
        const card = portrait && root?.querySelector('.wk-card')?.getBoundingClientRect()
        const top = title && title.height ? Math.min(camera.height * .31, title.bottom - origin) : 48
        const bottom = card && card.height ? card.top - origin - 3 : camera.height - (camera.height <= 510 ? 108 : 160)
        nc.clearRect(0, 0, camera.width, camera.height)
        drawSightGlass(nc, camera, eye, store.sunElevation, store.observed, top, bottom)
        return
      }
      sightKey = ''
      nc.clearRect(0, 0, camera.width, camera.height)
      if (!store.labels || alpha < 0.1 || store.orbit < 0.98 || store.profile.primaryDeg < 1) return
      const portrait = camera.height > camera.width
      if (portrait && storyAge-- <= 0) {
        storyAge = 20
        const copy = document.querySelector('.wk-title')?.getBoundingClientRect()
        storyEnd = copy?.height ? copy.bottom - overlay.getBoundingClientRect().top + 12 : 0
      }
      const notes: Array<[number, number, string, number]> = [
        [PRIMARY_DEG, -26, tx('主虹 · 外红内紫'), 34],
        ...(store.showSecondary ? [
          [SECONDARY_DEG, 24, tx('副虹 · 外紫内红'), -38],
          [46, 0, tx('两圈之间更暗'), 0],
        ] as Array<[number, number, string, number]> : []),
      ]
      nc.globalAlpha = alpha
      nc.font = '600 12.5px Manrope, system-ui, sans-serif'
      nc.textAlign = 'center'
      nc.textBaseline = 'middle'
      for (const [theta, phi, label, offset] of notes) {
        const point = bowPointOnCurtain(eye, store.sunElevation, theta, phi)
        if (!point || point[1] <= 0 || Math.abs(point[2]) >= CURTAIN_HALF_WIDTH_M) continue
        const at = camera.project(point)
        if (!at) continue
        const halfText = nc.measureText(label).width / 2 + 8
        const x = clamp(at[0], halfText, camera.width - halfText)
        const y = at[1] + offset
        if (y < (portrait ? Math.max(160, storyEnd) : 90) || y > camera.height * 0.72) continue
        nc.shadowColor = '#04080f'
        nc.shadowBlur = 9
        nc.fillStyle = 'rgba(246, 250, 255, 0.98)'
        nc.fillText(label, x, y)
        nc.fillText(label, x, y)
        nc.shadowBlur = 0
        if (offset) {
          nc.strokeStyle = 'rgba(232, 240, 250, 0.7)'
          nc.beginPath()
          nc.moveTo(x, y - Math.sign(offset) * 10)
          nc.lineTo(at[0], at[1] + Math.sign(offset) * 5)
          nc.stroke()
        }
      }

      // "You" in the scene: your own shadow points at the centre of the bow.
      if (!sketch && store.geometry < 0.1 && store.sunElevation > 2.5) {
        const shadow = headShadowPoint(eye, store.sunElevation, CURTAIN_X_M - 2 - eye[0])
        const head = camera.project(shadow)
        if (head && head[1] > 0 && head[1] < camera.height * (portrait ? 0.66 : 0.84)) {
          // Beside the shadow, not on it, with a short leader to its head.
          const x = Math.min(head[0] + (portrait ? 34 : 44), camera.width - 110)
          const y = head[1] + (portrait ? 26 : 30)
          nc.strokeStyle = 'rgba(255, 224, 168, 0.6)'
          nc.lineWidth = 1
          nc.beginPath()
          nc.moveTo(head[0] + 3, head[1] + 3)
          nc.lineTo(x - 5, y - 6)
          nc.stroke()
          nc.textAlign = 'left'
          nc.shadowColor = '#05080f'
          nc.shadowBlur = 10
          nc.font = `700 ${portrait ? 12 : 13}px Manrope, system-ui, sans-serif`
          nc.fillStyle = 'rgba(255, 232, 192, 1)'
          for (let k = 0; k < 2; k += 1) nc.fillText(tx('你的影子'), x, y)
          nc.font = '600 12px Manrope, system-ui, sans-serif'
          nc.fillStyle = 'rgba(240, 245, 252, 0.95)'
          for (let k = 0; k < 2; k += 1) nc.fillText(tx('太阳在你身后'), x, y + 16)
          nc.shadowBlur = 0
        }
      }
    }

    const frame = (now: number) => {
      try {
        const dt = frameSeconds(now, lastFrame)
        lastFrame = now
        const reduced = store.reducedMotion
        if (!reduced) clock += dt

        // Ease every continuous quantity towards its target.
        store.orbit = approach(store.orbit, store.orbitTarget, 1.7, dt, reduced)
        store.sunElevation = approach(store.sunElevation, store.sunTarget, 2.2, dt, reduced)
        store.geometry = approach(store.geometry, store.geometryTarget, 3, dt, reduced)
        store.rays = approach(store.rays, store.raysTarget, 2.6, dt, reduced)
        if (store.sweep < store.sweepTarget) {
          store.sweep = reduced ? store.sweepTarget : Math.min(store.sweep + dt / 4.5, store.sweepTarget)
        }
        store.magnify = approach(store.magnify, store.view === 'drop' ? 1 : 0, 2.4, dt, reduced)
        if (store.walk !== store.walkTarget) {
          const stepM = reduced ? Infinity : WALK_SPEED * dt
          store.walk = Math.abs(store.walkTarget - store.walk) <= stepM
            ? store.walkTarget
            : store.walk + Math.sign(store.walkTarget - store.walk) * stepM
        }
        if (store.side !== store.sideTarget) {
          const stepM = reduced ? Infinity : WALK_SPEED * dt
          store.side = Math.abs(store.sideTarget - store.side) <= stepM
            ? store.sideTarget
            : store.side + Math.sign(store.sideTarget - store.side) * stepM
        }

        const dpr = Math.min(window.devicePixelRatio || 1, 2)
        const width = canvas.clientWidth
        const height = canvas.clientHeight
        if (width <= 0 || height <= 0) {
          raf = requestAnimationFrame(frame)
          return
        }
        if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
          canvas.width = Math.round(width * dpr)
          canvas.height = Math.round(height * dpr)
        }
        // A frame that throws leaves save() unpaired; start every frame from a clean state.
        if (typeof context.reset === 'function') context.reset()
        else context.clearRect(0, 0, width, height)
        context.setTransform(dpr, 0, 0, dpr, 0, 0)
        context.globalAlpha = 1
        context.globalCompositeOperation = 'source-over'

        if (store.profile !== lastProfile) {
          lastProfile = store.profile
          profileSerial += 1
        }
        const eye = eyeOf()
        // Lock the eye on the opening experiment. Reframing to follow the
        // Sun would also move the 20° reference mark.
        const camera = buildCamera({ eye, orbit: store.orbit, sunElevationDeg: store.windowOpen ? START_SUN : store.sunElevation, width, height })
        const bowWeight = smoothstep(0.6, 1, store.orbit)
        film({ camera, store, delta: dt })

        if (Math.abs(store.walk - shownPosition[0]) > 0.3 || Math.abs(store.side - shownPosition[1]) > 0.3) {
          shownPosition = [store.walk, store.side]
          setPosition(shownPosition)
        }
        const sceneAlpha = 1 - smoothstep(0.15, 0.85, store.magnify)
        const nearEye = smoothstep(0.86, 1, store.orbit)
        // The magnified drop covers the whole sky: nothing to paint behind it.
        if (store.magnify < 0.999) {
          const weather = {
            camera, eye, sunElevation: store.sunElevation, bow: bowWeight, second: store.showSecondary, time: clock, still: reduced,
            drops: sceneAlpha * (1 - 0.78 * bowWeight), profile: store.profile,
          }
          sketch = !weatherRef.current?.draw(weather)
          if (sketch) {
            diagram ??= skyDiagram()
            context.drawImage(diagram(weather), 0, 0, width, height)
          }
        }
        drawSunbeams(camera, (1 - nearEye) * sceneAlpha)
        drawGeometry(camera, eye, store.geometry * sceneAlpha)
        drawReturnRays(camera, eye, store.rays * sceneAlpha)
        drawObserver(camera, eye, sceneAlpha)
        drawSkyNotes(camera, eye, sceneAlpha)

        // The magnified drop grows out of the top of the bow and shrinks back into it.
        if (store.magnify > 0.002) {
          const hero = bowPointOnCurtain(eye, store.sunElevation, PRIMARY_DEG, 0)
          const heroScreen = hero ? camera.project(hero) : null
          const portrait = height > width * 1.05
          const fullRadius = portrait ? Math.min(width * 0.2, height * 0.1) : Math.min(width * 0.115, height * 0.19)
          const fullCentre: [number, number] = portrait
            ? [width * 0.6, height * 0.43]
            : [width * 0.66, height * 0.36]
          const m = smoothstep(0, 1, store.magnify)
          const anchor: [number, number] = heroScreen ? [heroScreen[0], heroScreen[1]] : fullCentre
          const cx = lerp(anchor[0], fullCentre[0], m)
          const cy = lerp(anchor[1], fullCentre[1], m)
          const radius = Math.exp(lerp(Math.log(1.2), Math.log(fullRadius), m))
          // Slant of sunlight on screen, so the diagram agrees with the scene.
          const sun = sunlightDirection(store.sunElevation)
          const p0 = camera.project([CURTAIN_X_M - 20, 40, 0])
          const p1 = camera.project([CURTAIN_X_M - 20 + sun[0] * 10, 40 + sun[1] * 10, 0])
          const rotation = p0 && p1 ? Math.atan2(p1[1] - p0[1], p1[0] - p0[0]) : 0

          // Studio dark behind the diagram, so the ray fan is the only light in the room.
          const backdrop = context.createRadialGradient(cx, cy, radius * 0.5, cx, cy, Math.hypot(width, height) * 0.75)
          backdrop.addColorStop(0, rgba(9, 13, 20, 0.985 * m))
          backdrop.addColorStop(1, rgba(3, 5, 9, 0.99 * m))
          context.fillStyle = backdrop
          context.fillRect(0, 0, width, height)

          if (store.scanning && !reduced) {
            // Sweep the entry point across the drop and back again. The exit
            // angle it drags along the gauge is the whole lesson.
            const cycle = (clock * 0.13) % 1
            const triangle = cycle < 0.5 ? cycle * 2 : 2 - cycle * 2
            store.impact = 0.03 + 0.955 * triangle
            if (Math.abs(store.impact - shownImpact) > 0.004) {
              shownImpact = store.impact
              setImpact(store.impact)
            }
          }
          closeupRef.current = { cx, cy, radius, rotation }
          const exit = drawCloseup(cx, cy, radius, rotation, smoothstep(0.3, 0.75, store.magnify), width, height)
          if (exit !== undefined && Math.abs(exit - shownExit) > 0.05) {
            shownExit = exit
            setExitDeg(exit)
          }
        }
      } catch (error) {
        console.error('[rainbow] frame failed', error)
        return
      }
      raf = requestAnimationFrame(frame)
    }

    raf = requestAnimationFrame(frame)
    return () => {
      cancelAnimationFrame(raf)
      stopObservingMotion()
    }
  }, [tx])

  /** Move the observer by a step; the rain stays where it is. */
  const walkBy = useCallback((forwardM: number, rightM: number) => {
    const store = scene.current
    if (store.view !== 'sky') applyView('sky')
    store.walkTarget = clamp(store.walkTarget + forwardM, -70, 80)
    store.sideTarget = clamp(store.sideTarget + rightM, -150, 150)
  }, [applyView])

  const walkHome = useCallback(() => {
    const store = scene.current
    store.walk = store.walkTarget = 0
    store.side = store.sideTarget = 0
    setPosition([0, 0])
  }, [])

  // W, A, S, D and the up and down arrows walk; left and right belong to the steps.
  useEffect(() => {
    if (step !== 'walk') return
    const onKey = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return
      const target = event.target
      if (target instanceof Element && target.closest('input, textarea, select, [contenteditable="true"]')) return
      const pace = 8
      const moves: Record<string, [number, number]> = {
        ArrowUp: [pace, 0], w: [pace, 0], ArrowDown: [-pace, 0], s: [-pace, 0], a: [0, -pace], d: [0, pace],
      }
      const move = moves[event.key.length === 1 ? event.key.toLowerCase() : event.key]
      if (!move) return
      event.preventDefault()
      event.stopPropagation()
      walkBy(move[0], move[1])
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [step, walkBy])

  // --- pointer: pick a ray on the drop, or swing the camera round the scene --
  const drag = useRef<{ pointer: number; x: number; y: number; orbit: number; sun: number; camera?: Camera } | null>(null)
  const pickRay = useCallback((event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current
    if (!canvas) return
    const rect = canvas.getBoundingClientRect()
    const layout = closeupRef.current
    if (!layout) return
    const { cx, cy, radius, rotation } = layout
    const dx = event.clientX - rect.left - cx
    const dy = event.clientY - rect.top - cy
    // Local "height above the axis" in the drop frame, undoing the slant.
    const ly = (dx * Math.sin(rotation) - dy * Math.cos(rotation)) / radius
    applyImpact(clamp(Math.abs(ly), 0.03, 0.985))
  }, [applyImpact])

  const onPointerDown = useCallback((event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!event.isPrimary || event.button !== 0) return
    const box = event.currentTarget.getBoundingClientRect()
    const camera = step === 'aim' ? buildCamera({
      eye: [0, EYE_HEIGHT_M, 0], orbit: 1, sunElevationDeg: START_SUN, width: box.width, height: box.height,
    }) : undefined
    drag.current = { pointer: event.pointerId, x: event.clientX, y: event.clientY - box.top, orbit: scene.current.orbitTarget, sun: scene.current.sunTarget, camera }
    event.currentTarget.setPointerCapture(event.pointerId)
    if (view === 'drop') pickRay(event)
  }, [pickRay, view, step])

  const onPointerMove = useCallback((event: React.PointerEvent<HTMLCanvasElement>) => {
    if (drag.current?.pointer !== event.pointerId) return
    if (drag.current.camera) {
      const { camera, sun, y } = drag.current
      const current = event.clientY - event.currentTarget.getBoundingClientRect().top
      const next = dragSun(camera, sun, y, current)
      if (next !== scene.current.sunTarget) observeSun(next)
      return
    }
    if (view === 'drop') {
      pickRay(event)
      return
    }
    const width = canvasRef.current?.clientWidth || 1
    const next = clamp(drag.current.orbit + ((event.clientX - drag.current.x) / width) * 1.6, 0, 1)
    scene.current.orbitTarget = next
    setAside(next < 0.6)
  }, [pickRay, view, observeSun])

  const onPointerUp = useCallback((event: React.PointerEvent<HTMLCanvasElement>) => {
    if (drag.current?.pointer === event.pointerId) drag.current = null
  }, [])

  /** Every step starts from the same known state. */
  const settle = useCallback(() => {
    setDropRadiusMm(0.5)
    applySun(START_SUN)
    setObserved(null)
    stopCue()
    drag.current = null
    const store = scene.current
    store.windowOpen = false
    store.observed = false
    store.raysTarget = 0
    store.geometryTarget = 0
    setAside(false)
    setScanning(false)
    walkHome()
    store.labels = false
    store.scanning = false
    store.colourNotes = false
    store.dropDetail = 'rays'
    store.inspectOrder = 1
    store.sweep = 1
    store.sweepTarget = 1
  }, [applySun, stopCue, walkHome])

  const lookAside = (next: boolean) => {
    setAside(next)
    scene.current.orbitTarget = next ? 0.2 : 1
  }
  const applySize = (radiusMm: number) => {
    setDropRadiusMm(radiusMm)
    scene.current.labels = radiusMm >= 0.04
  }

  const chapterOf: Record<StepId, Chapter> = { bows: 'sky', once: 'drop', twice: 'drop', gap: 'drop', sun: 'change', aim: 'change', mist: 'change', walk: 'walk' }
  const words: Record<StepId, { title: string; text: string }> = {
    // The world's one question, in everyday words: the same line as the poster.
    bows: { title: tx('彩虹为什么会有两道？'), text: tx('里面那道更亮。外面那道更淡，颜色顺序还正好反过来。') },
    once: { title: tx('一道彩虹，一次反射'), text: tx('阳光进入水滴时分开颜色，在内壁反射一次，再折出水面。跟着亮点走：标着 1 的地方就是反射。许多光线集中在约 42° 的方向，形成主虹。') },
    twice: { title: tx('外面那道，多反射了一次'), text: tx('另一部分光在水滴里反射两次才出来。跟着亮点数 1、2：多一次反射，留下的光更少，亮边移到约 51°，颜色也反过来。这就是副虹。') },
    gap: { title: tx('两道彩虹，把暗带夹在中间'), text: tx('回到天空：主虹内侧和副虹外侧都有额外的雨滴散射光，两圈之间却少了这部分光，于是显得更暗。这圈较暗的天空叫亚历山大暗带，并不是完全没有光。') },
    sun: { title: tx('太阳升高，两道彩虹一起下沉'), text: tx('把太阳从 12° 升到 45°。主虹先落到地平线下，外圈还剩一小段。能不能看见彩虹，要看太阳有多高、那个方向有没有水滴，不能只看是不是正午。') },
    aim: {
      title: tx('把彩虹拖过窗线'),
      text: observed && sighting(sunElevation).crossing
        ? tx('换一道虹，方块和圆点谁在上面？')
        : tx('上下拖动彩虹，让弧顶穿过 20° 观察窗。'),
    },
    mist: { title: tx('雨滴变小，彩虹渐渐发白'), text: tx('把水滴缩到雾滴大小，光的波动效应让色带变宽、互相重叠，彩虹便淡成白色的雾虹。把水滴调大，颜色又会分开。') },
    walk: { title: tx('你走一步，换一批雨滴送光'), text: tx('从侧面看，彩虹围绕你的头影方向。你向前走，送光的雨滴换了，角度却几乎不变，所以总也走不到彩虹脚下。底部的方向键可以让你自己试。') },
  }
  const enter: Record<StepId, () => void> = {
    bows: () => { applyView('sky'); applySecondary(true); scene.current.labels = true },
    aim: () => {
      applyView('sky')
      applySecondary(true)
      // A replay must restore the observer as well as the Sun, even if
      // the previous chapter left the eye far beyond the rain curtain.
      Object.assign(scene.current, { windowOpen: true, sunElevation: START_SUN, orbit: 1, geometry: 0, rays: 0, magnify: 0 })
    },
    once: () => { applyView('drop'); applySecondary(false); applyImpact(CAUSTIC_IMPACT) },
    twice: () => { applyView('drop'); applySecondary(true); applyImpact(SECONDARY_IMPACT) },
    gap: () => { applyView('sky'); applySecondary(true); scene.current.labels = true },
    sun: () => { applyView('sky'); applySecondary(true); applySun(45) },
    mist: () => { applyView('sky'); applySecondary(false); setDropRadiusMm(0.01) },
    walk: () => {
      const store = scene.current
      applyView('sky')
      applySecondary(true)
      applyGeometry(true)
      setAside(true)
      store.orbitTarget = 0.2
      store.raysTarget = 1
      store.walkTarget = 10
    },
  }
  const go = (next: StepId) => {
    const store = scene.current
    settle()
    // Out of the drop the sky is seen from the ground again.
    orbitBeforeDrop.current = 1
    if (store.view === 'sky') store.orbitTarget = 1
    enter[next]()
    setStep(next)
  }
  // Set the picture up for the step a shared link names, and for its slider.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    go(step)
    if (step === 'aim') {
      const sun = readNumber(incoming, 'sun', NaN, { min: 0, max: MAX_SUN })
      if (Number.isFinite(sun)) observeSun(sun, 'shared')
    }
    if (step === 'sun') applySun(readNumber(incoming, 'sun', 45, { min: 0, max: 55 }))
    if (step === 'mist') setDropRadiusMm(readNumber(incoming, 'size', 0.01, { min: 0.005, max: 2 }))
  }, [])
  useShareableState({
    state: step === 'sun' || (step === 'aim' && observed)
      ? { step, sun: sunElevation }
      : step === 'mist' ? { step, size: dropRadiusMm } : { step },
  })

  const steps: Step<Chapter>[] = STEPS.map((id) => ({
    id, chapter: chapterOf[id], title: words[id].title, enter: () => go(id), seconds: 9,
    ...(id === 'aim' ? { show: () => observeSun(22, 'demo') } : {}),
  }))
  const bowTop = bowTopElevationDeg(sunElevation, PRIMARY_DEG)
  const rainDistance = CURTAIN_X_M - position[0]
  const toRain = position[0] > CURTAIN_X_M + 3 ? tx('已走出雨') : Math.abs(rainDistance) <= 3 ? tx('雨里') : `${tx('到雨幕')} ${Math.round(rainDistance)} m`
  const scan = () => {
    if (reducedMotion) {
      applyImpact(impact > 0.9 ? 0.1 : impact + 0.08)
      return
    }
    scene.current.scanning = !scanning
    setScanning(!scanning)
  }
  const table = worldPath('periodic-table', locale) + '?' + SHARE_STATE_PARAM + '=' + encodeShareState({ step: 'table' })

  return (
    <WorldStage id={WORLD_ID} label={tx('彩虹为什么会有两道？')} controls={controls} shade="side">
      <div className="rb-experience" data-view={view} data-step={step}>
        <canvas ref={skyRef} className="rb-sky" aria-hidden="true" />
        <canvas
          ref={canvasRef}
          className="rb-canvas"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onLostPointerCapture={onPointerUp}
        />
      </div>
      <canvas ref={notesRef} className="rb-notes" data-experience-overlay="true" aria-hidden="true" />

      <WorldTitle key={step} opening={step === 'bows'} title={words[step].title} text={words[step].text}
        more={step === 'aim' && observed ? <a className="rb-return" href={table}><ArrowLeft aria-hidden="true" />{tx('回到元素展柜')}</a> : undefined}>
        {step === 'gap' && <Action outline icon={showSecondary ? EyeSlash : Eye} onClick={() => applySecondary(!showSecondary)}>{tx(showSecondary ? '去掉外面那道' : '放回外面那道')}</Action>}
        {step === 'walk' && <Action outline icon={UserFocus} onClick={() => lookAside(!aside)}>{tx(aside ? '从自己眼里看' : '从侧面看')}</Action>}
      </WorldTitle>

      {step === 'aim' && (
        <SunWindow sun={sunElevation} observed={observed} change={observeSun} reset={() => go('aim')} />
      )}
      {(step === 'once' || step === 'twice') && (
        <Transport label={tx('入射位置')} value={Math.abs(impact)} min={0.03} max={0.985} step={0.005} start={tx('中心')} end={tx('边缘')}
          playing={scanning && !reducedMotion} onPlay={scan} playLabel={reducedMotion ? tx('换一条光线') : tx(scanning ? '暂停' : '从中心扫到边缘')}
          readout={`${exitDeg.toFixed(1)}°`} note={`${tx('右边是光出来的角度，最亮的地方在')} ${(step === 'twice' ? SECONDARY_DEG : PRIMARY_DEG).toFixed(1)}°`} onChange={applyImpact} />
      )}
      {step === 'sun' && (
        <Transport label={tx('太阳高度')} value={sunElevation} max={55} step={1} start={tx('太阳高度')} readout={`${sunElevation}°`}
          note={`${tx('彩虹顶')} ${bowTop > 0 ? `${bowTop.toFixed(0)}°` : tx('地平线下')}`} onChange={applySun} />
      )}
      {step === 'mist' && (
        <Transport label={tx('水滴半径')} value={Math.log10(dropRadiusMm)} min={-2.3} max={0.3} step={0.05} start={tx('雾滴')} end={tx('雨滴')}
          readout={dropRadiusMm >= 0.1 ? `${dropRadiusMm.toFixed(2)} mm` : `${Math.round(dropRadiusMm * 1000)} µm`} onChange={(value) => applySize(Number((10 ** value).toFixed(4)))} />
      )}
      {step === 'walk' && (
        <div className="wk-transport rb-walk" role="group" aria-label={tx('走动')} data-experience-overlay="true">
          <div className="wk-glass">
            <Tool icon={ArrowLeft} label={tx('往左走 8 米')} onClick={() => walkBy(0, -8)} />
            <Tool icon={ArrowUp} label={tx('往前走 8 米')} onClick={() => walkBy(8, 0)} />
            <Tool icon={ArrowDown} label={tx('往后退 8 米')} onClick={() => walkBy(-8, 0)} />
            <Tool icon={ArrowRight} label={tx('往右走 8 米')} onClick={() => walkBy(0, 8)} />
            <output>{toRain}</output>
            <Tool icon={ArrowCounterClockwise} label={tx('回到起点')} onClick={walkHome} />
          </div>
        </div>
      )}

      <StepBar world={WORLD_ID} shown={step === 'aim' && !!observed} label={tx('彩虹控制')} steps={steps} now={step} chapters={[
        { id: 'sky', label: tx('看彩虹'), icon: Bow },
        { id: 'drop', label: tx('进水滴'), icon: Drop },
        { id: 'change', label: tx('变一变'), icon: SlidersHorizontal },
        { id: 'walk', label: tx('走过去'), icon: PersonSimpleWalk },
      ]} />
      {step !== 'aim' && <Hint>{tx(view === 'drop' ? '拖动光线，换个地方照进去' : '左右拖动换个角度')}</Hint>}
    </WorldStage>
  )
}
