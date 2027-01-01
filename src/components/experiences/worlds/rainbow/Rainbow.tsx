import { useCollector } from '~/components/cabinet/collect'
import { observeWorldReducedMotion, useWorldReducedMotion, worldPrefersReducedMotion } from '~/lib/world-motion'
import './styles/Rainbow.css'

import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowCounterClockwise, ArrowDown, ArrowLeft, ArrowRight, ArrowUp, CloudRain, Drop, Eye, EyeSlash, PersonSimpleWalk, Rainbow as Bow, SlidersHorizontal, Sun, UserFocus } from '@phosphor-icons/react'

import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareableState } from '~/components/experiences/useShareableState'
import {
  buildRainbowProfile,
  rainbowAngleDeg,
  sampleGraded,
  traceDropRay,
  waterRefractiveIndex,
  type RainbowProfile,
} from '~/components/experiences/worlds/rainbow/rainbow-optics'
import {
  CURTAIN_DEPTH_M,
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
import { encodeShareState, readNumber, SHARE_STATE_PARAM } from '~/lib/share-state'
import { worldPath } from '~/lib/world-urls'
import { openGlass } from './drop/glass'
import { EDGE, FACE, faceImpact, leaves, strands, type Beam, type Order } from './drop/light'
import { drawNotes, drawPlain, type DropWords, type NoteBounds } from './drop/notes'
import { dragAcross, dropPlace } from './drop/place'
import { drawProbe, FIRST, pageAt, Painted, spotAt, type Spot } from './drop/probe'
import { dragSun, MAX_SUN, sighting, START_SUN, sunSetting } from './observation'
import { useRainCue } from './rain-cue'
import { drawSightGlass } from './sight-glass'
import { drawWalk, readStep, readWalk, STEPS, type StepId } from './walk'
import { skyDiagram } from './sky-diagram'
import { SunWindow, type Observation } from './SunWindow'

const WORLD_ID = 'rainbow'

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
const LOW = .03, HIGH = .985
/** The light has gone all the way through, in drop radii along its path. */
const THROUGH = 14
/** The drop is carried in the sky, down to the foot of the rain. */
const groundLine = (camera: Camera) => camera.project([CURTAIN_X_M, 3, 0])?.[1] ?? camera.height * .6
const inDrop = (step: StepId) => step === 'once' || step === 'angle' || step === 'twice'

type ViewId = 'drop' | 'sky'

const CHAPTERS = ['sky', 'drop', 'change', 'walk'] as const
type Chapter = (typeof CHAPTERS)[number]

type SceneStore = {
  step: StepId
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
  /** Where the light enters the big drop, from its middle (0) to its edge (1). */
  impact: number
  /** How often the light under the hand bounces inside. */
  order: Order
  /** The other bow's light beside it, 0..1. */
  beside: number
  besideTarget: number
  /** Light over the whole face of the drop: what is lit, and whether all of it should be. */
  face: Float32Array
  flood: boolean
  /** How far the light has come on its way in, in drop radii. */
  front: number
  /** The most extreme angle found by dragging. */
  found: number
  /** The drop carried across the sky, and how much of the bow shows without it. */
  probe: Spot | null
  reveal: number
  revealTarget: number
  painted: Painted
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
  const dropRef = useRef<HTMLCanvasElement>(null)
  const glassRef = useRef<ReturnType<typeof openGlass>>(null)
  const incoming = useIncomingShareState()
  const [step, setStep] = useState<StepId>(() => readStep(incoming))
  const [full, setFull] = useState(false)

  // It opens on the rainbow itself.
  const [view, setView] = useState<ViewId>('sky')
  const [sunElevation, setSunElevation] = useState(START_SUN)
  const [observed, setObserved] = useState<Observation>(null)
  const [dropRadiusMm, setDropRadiusMm] = useState(0.5)
  const [showSecondary, setShowSecondary] = useState(true)
  const [scanning, setScanning] = useState(false)
  const [flood, setFlood] = useState(false)
  const [whole, setWhole] = useState(true)
  const [spot, setSpot] = useState<Spot>(FIRST)
  /** Looking from beside the rain, or through the observer's own eyes. */
  const [aside, setAside] = useState(false)
  const bounds = useRef<NoteBounds[]>([])
  const [impact, setImpact] = useState(EDGE[1].impact)
  /** Observer position mirrored for the readout, metres forward and to the right. */
  const [position, setPosition] = useState<[number, number]>([0, 0])

  // In a moving fan, labels can cross the story or the slider. Read the available
  // space only on layout changes, never as part of tracing an individual beam.
  useEffect(() => {
    const canvas = canvasRef.current, stage = canvas?.closest('.wk')
    if (!inDrop(step) || !canvas || !stage) return
    const panels = [...stage.querySelectorAll('.wk-title, .wk-transport, .wk-steps')]
    const fit = () => {
      const box = canvas.getBoundingClientRect()
      bounds.current = panels.map(el => {
        const r = el.getBoundingClientRect()
        const isTitle = el.classList.contains('wk-title')
        return { left: r.left - box.left, right: r.right - box.left, top: r.top - box.top, bottom: isTitle ? r.bottom - box.top : box.height }
      })
    }
    const resize = new ResizeObserver(fit)
    for (const el of [canvas, ...panels]) resize.observe(el)
    fit()
    return () => resize.disconnect()
  }, [step, locale])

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

  const painted = useRef<Painted>(null!)
  painted.current ??= new Painted()
  /** Everything the animation loop reads. Story steps and controls both write here. */
  const scene = useRef<SceneStore>({
    step,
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
    impact: EDGE[1].impact,
    order: 1,
    beside: 0,
    besideTarget: 0,
    face: new Float32Array(FACE),
    flood: false,
    front: THROUGH,
    found: 0,
    probe: null,
    reveal: 1,
    revealTarget: 1,
    painted: painted.current,
    sweep: 1,
    sweepTarget: 1,
    profile,
    reducedMotion: false,
  })
  scene.current.profile = profile

  const applyView = useCallback((next: ViewId) => {
    setView(next)
    scene.current.view = next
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
  }, [])

  const applyGeometry = useCallback((next: boolean) => {
    setFull(next)
    scene.current.geometryTarget = scene.current.raysTarget = next ? 1 : 0
  }, [])

  const applyImpact = useCallback((next: number) => {
    const store = scene.current
    store.scanning = false
    store.impact = clamp(next, LOW, HIGH)
    setScanning(false)
    setImpact(store.impact)
  }, [])

  const collector = useCollector()
  const moveBeam = useCallback((next: number) => {
    const store = scene.current, before = store.impact
    applyImpact(next)
    if (store.step !== 'angle' || !collector.manual || before === store.impact) return
    const out = (nm: number) => traceDropRay(store.impact, waterRefractiveIndex(nm), store.order).scatterDeg
    if (Math.abs(out(400) - out(660)) >= 1) void collector.give({ id: 'rainbow' })
  }, [applyImpact, collector])

  /** Carry the drop to another place in the sky. The sky keeps the colours it has passed. */
  const carry = useCallback((next: Spot) => {
    const canvas = canvasRef.current, store = scene.current
    if (!canvas) return
    const width = canvas.clientWidth, height = canvas.clientHeight
    const camera = buildCamera({ eye: [0, EYE_HEIGHT_M, 0], orbit: 1, sunElevationDeg: START_SUN, width, height })
    const from = store.probe && pageAt(camera, START_SUN, store.probe), to = pageAt(camera, START_SUN, next)
    store.probe = next
    setSpot(next)
    if (!to) return
    store.painted.fit(width, height)
    const [ax, ay] = from ?? to
    store.painted.stroke(ax / width, ay / height, to[0] / width, to[1] / height, clamp(46 / width, .035, .1))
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
    if (dropRef.current) glassRef.current = openGlass(dropRef.current)
    return () => {
      glassRef.current?.close()
      glassRef.current = null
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

    /** What the weather looks like without its bow, kept small: the meadow behind the big drop. */
    const field = document.createElement('canvas')
    const names: DropWords = {
      sun: tx('阳光'), in: tx('折进去'), bounce: tx('弹回来'), again: tx('再弹一次'), out: tx('折出来'), back: tx('回太阳的方向'),
      eye: tx('去你的眼睛'), red: tx('红'), violet: tx('紫'), once: tx('弹一次'), twice: tx('弹两次'), most: tx('最大'), least: tx('最小'),
    }
    let strandKey = '', strandData: Float32Array = new Float32Array(0), faceVersion = 0
    let diagram: ReturnType<typeof skyDiagram> | undefined
    let sketch = false
    let raf = 0
    let clock = 0
    let shownImpact = -1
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
      if (labelAt && (store.step !== 'walk' || camera.height > 510)) {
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
      if (tag > .02 && store.step === 'walk' && store.geometry < .5) {
        // A leader above the head would cross the old ray as the person moves.
        context.globalAlpha = tag
        context.font = '700 13px Manrope, system-ui, sans-serif'
        context.fillStyle = '#fff3c9'
        context.textAlign = 'center'
        context.lineWidth = 3
        context.strokeStyle = '#11182899'
        context.strokeText(tx('你'), x, feet[1] + 17)
        context.fillText(tx('你'), x, feet[1] + 17)
      } else if (tag > 0.02) {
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
      // On a phone held sideways the words of the page fill the sky, and there is no room for names.
      if (camera.height < 511 && camera.width > camera.height) return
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
        store.orbit = approach(store.orbit, store.orbitTarget, store.step === 'walk' ? 3.5 : 1.7, dt, reduced)
        store.sunElevation = approach(store.sunElevation, store.sunTarget, 2.2, dt, reduced)
        store.geometry = approach(store.geometry, store.geometryTarget, 3, dt, reduced)
        store.rays = approach(store.rays, store.raysTarget, 2.6, dt, reduced)
        if (store.sweep < store.sweepTarget) {
          store.sweep = reduced ? store.sweepTarget : Math.min(store.sweep + dt / 4.5, store.sweepTarget)
        }
        store.magnify = approach(store.magnify, store.view === 'drop' ? 1 : 0, 2.6, dt, reduced)
        store.reveal = approach(store.reveal, store.revealTarget, store.revealTarget ? 2.2 : 9, dt, reduced)
        store.beside = approach(store.beside, store.besideTarget, 4, dt, reduced)
        if (store.magnify > 0.86) store.front = reduced ? THROUGH : Math.min(THROUGH, store.front + dt * 3.4)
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

        const eye = eyeOf()
        // Lock the eye on the opening experiment. Reframing to follow the
        // Sun would also move the 20° reference mark.
        const camera = buildCamera({ eye, orbit: store.orbit, profile: store.step === 'walk', sunElevationDeg: store.windowOpen ? START_SUN : store.sunElevation, width, height })
        const bowWeight = smoothstep(0.6, 1, store.orbit)
        film({ camera, store, delta: dt })

        if (Math.round(store.walk) !== shownPosition[0] || Math.round(store.side) !== shownPosition[1]) {
          shownPosition = [Math.round(store.walk), Math.round(store.side)]
          setPosition(shownPosition)
        }
        const sceneAlpha = 1 - smoothstep(0.15, 0.85, store.magnify)
        const nearEye = smoothstep(0.86, 1, store.orbit)
        // The magnified drop covers the whole sky: nothing to paint behind it, once it has its picture of the meadow.
        if (store.magnify < 0.999 || (store.view === 'drop' && glassRef.current?.wantsField)) {
          const weather = {
            camera, eye, sunElevation: store.sunElevation, bow: bowWeight, second: store.showSecondary, time: clock, still: reduced,
            drops: sceneAlpha * (1 - 0.78 * bowWeight), profile: store.profile, reveal: store.reveal, painted: store.painted,
          }
          // The drop needs the meadow behind it, without the bow: from the side there is none to see.
          if (store.view === 'drop' && glassRef.current?.wantsField && weatherRef.current?.draw({ ...weather, bow: 0, drops: 0, still: false })) {
            field.width = 1024
            field.height = Math.max(256, Math.round(1024 * Math.min(1, height / width)))
            field.getContext('2d')?.drawImage(skyRef.current!, 0, 0, field.width, field.height)
            glassRef.current.behind(field)
          }
          sketch = !weatherRef.current?.draw(weather)
          if (sketch) {
            diagram ??= skyDiagram()
            context.drawImage(diagram(weather), 0, 0, width, height)
          }
        }
        const walk = store.step === 'walk'
        if (walk) drawWalk(context, camera, eye, store.sunElevation, sceneAlpha * (1 - store.geometry) * smoothstep(.6, .24, store.orbit), tx('影子的方向'))
        drawSunbeams(camera, (1 - nearEye) * sceneAlpha * (walk ? store.geometry : 1))
        if (!walk || (eye[0] < CURTAIN_X_M && Math.abs(eye[2]) <= CURTAIN_HALF_WIDTH_M)) {
          drawGeometry(camera, eye, store.geometry * sceneAlpha)
          drawReturnRays(camera, eye, store.rays * sceneAlpha)
        }
        drawObserver(camera, eye, sceneAlpha)
        drawSkyNotes(camera, eye, sceneAlpha)

        if (store.probe && sceneAlpha > .01) {
          drawProbe(context, {
            camera, sun: store.sunElevation, spot: store.probe, profile: store.profile, alpha: sceneAlpha, still: reduced, time: clock, shadow: tx('你的影子'),
          })
        }

        // The big drop grows out of the top of the bow and shrinks back into it.
        const glass = dropRef.current
        if (glass) glass.style.visibility = store.magnify > 0.002 && glassRef.current ? 'visible' : 'hidden'
        if (store.magnify > 0.002) {
          const hero = bowPointOnCurtain(eye, store.sunElevation, PRIMARY_DEG, 0)
          const heroScreen = hero ? camera.project(hero) : null
          const full = dropPlace(width, height), m = smoothstep(0, 1, store.magnify)
          const place = {
            cx: lerp(heroScreen?.[0] ?? full.cx, full.cx, m),
            cy: lerp(heroScreen?.[1] ?? full.cy, full.cy, m),
            radius: Math.exp(lerp(Math.log(1.2), Math.log(full.radius), m)),
            sun: full.sun,
          }
          if (store.scanning && !reduced) {
            // From the middle to the edge and back again.
            const cycle = (clock * 0.1) % 1
            store.impact = LOW + (HIGH - LOW) * (cycle < 0.5 ? cycle * 2 : 2 - cycle * 2)
            if (Math.abs(store.impact - shownImpact) > 0.004) {
              shownImpact = store.impact
              setImpact(store.impact)
            }
          }
          if (store.step === 'angle') {
            // Light that has once passed leaves a trace, so the crowding at the edge builds up under the hand.
            const { face } = store, gain = store.flood ? 1 : 0
            let changed = false
            for (let i = 0; i < FACE; i += 1) {
              const near = Math.max(0, 1 - Math.abs(faceImpact(i) - store.impact) / .045)
              const goal = Math.max(face[i], near, gain)
              const next = store.flood && !reduced ? Math.min(goal, face[i] + dt * 1.3 * (1.2 - i / FACE)) : goal
              if (next !== face[i]) { face[i] = next; changed = true }
            }
            if (changed) faceVersion += 1
            const deg = leaves(store.impact, store.order)
            if (deg > store.found) store.found = deg
          } else if (store.step === 'twice') store.found = store.found ? Math.min(store.found, leaves(store.impact, 2)) : leaves(store.impact, 2)
          const key = [store.order, store.impact.toFixed(4), store.beside.toFixed(3), store.step === 'angle' ? faceVersion : '-', store.flood].join('/')
          if (key !== strandKey) {
            strandKey = key
            const beams: Beam[] = [{ order: store.order, impact: store.impact, gain: store.flood ? .5 : 1 }]
            if (store.beside > .01) beams.push({ order: 1, impact: EDGE[1].impact, gain: .5 * store.beside })
            strandData = strands({ beams, face: store.step === 'angle' ? { order: 1, level: store.face, gain: store.flood ? .4 : .26 } : undefined }, !!glassRef.current)
          }
          const veil = smoothstep(0.12, 0.7, store.magnify)
          const drawn = glassRef.current?.draw({ ...place, width, height, veil, strands: strandData, front: store.front, time: clock, still: reduced })
          if (!drawn) drawPlain(context, place, width, height, veil, strandData, store.front)
          drawNotes(context, {
            ...place, width, height, order: store.order, impact: store.impact, front: store.front, alpha: smoothstep(0.75, 0.98, store.magnify),
            show: store.step === 'once' ? 'path' : store.step === 'twice' ? 'both' : 'angle', found: store.found, words: names, bounds: bounds.current,
          })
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
    applyGeometry(false)
  }, [applyGeometry])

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

  // --- pointer: move the beam, carry the drop, lower a bow, or swing the camera round the scene --
  const drag = useRef<{ pointer: number; x: number; y: number; orbit: number; sun: number; impact: number; hold?: [number, number]; camera?: Camera } | null>(null)

  const onPointerDown = useCallback((event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!event.isPrimary || event.button !== 0) return
    const box = event.currentTarget.getBoundingClientRect(), store = scene.current
    const camera = step === 'aim' || step === 'paint' ? buildCamera({
      eye: [0, EYE_HEIGHT_M, 0], orbit: 1, sunElevationDeg: START_SUN, width: box.width, height: box.height,
    }) : undefined
    const x = event.clientX - box.left, y = event.clientY - box.top
    drag.current = { pointer: event.pointerId, x, y, orbit: store.orbitTarget, sun: store.sunTarget, impact: store.impact, camera }
    event.currentTarget.setPointerCapture(event.pointerId)
    if (step === 'paint' && camera && store.probe) {
      // Taken near the drop it stays under the finger. Pressed elsewhere, the drop comes there.
      const at = pageAt(camera, START_SUN, store.probe), near = at && Math.hypot(at[0] - x, at[1] - y) < 70
      drag.current.hold = near ? [at[0] - x, at[1] - y] : [0, 0]
      if (!near) {
        store.probe = null
        carry(spotAt(camera, START_SUN, x, Math.min(y, groundLine(camera))))
      }
    }
  }, [step, carry])

  const onPointerMove = useCallback((event: React.PointerEvent<HTMLCanvasElement>) => {
    const held = drag.current
    if (held?.pointer !== event.pointerId) return
    const box = event.currentTarget.getBoundingClientRect(), x = event.clientX - box.left, y = event.clientY - box.top
    if (step === 'paint' && held.camera && held.hold) {
      carry(spotAt(held.camera, START_SUN, clamp(x + held.hold[0], 24, box.width - 24), clamp(y + held.hold[1], 70, groundLine(held.camera))))
      return
    }
    if (held.camera) {
      const next = dragSun(held.camera, held.sun, held.y, y)
      if (next !== scene.current.sunTarget) observeSun(next)
      return
    }
    if (inDrop(step)) {
      const way = scene.current.order === 1 ? 1 : -1
      moveBeam(held.impact + way * dragAcross(dropPlace(box.width, box.height), x - held.x, y - held.y))
      return
    }
    const next = clamp(held.orbit + ((x - held.x) / (box.width || 1)) * 1.6, 0, 1)
    scene.current.orbitTarget = next
    if (next >= .6 && scene.current.geometryTarget) applyGeometry(false)
    setAside(next < 0.6)
  }, [step, observeSun, moveBeam, carry, applyGeometry])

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
    setScanning(false)
    walkHome()
    setAside(false)
    store.labels = false
    store.scanning = false
    store.flood = false
    store.face.fill(0)
    store.found = 0
    store.besideTarget = 0
    store.probe = null
    store.revealTarget = 1
    setFlood(false)
    setWhole(true)
    store.sweep = 1
    store.sweepTarget = 1
  }, [applySun, stopCue, walkHome])

  const lookAside = (next: boolean) => {
    setAside(next)
    if (!next) applyGeometry(false)
    scene.current.orbitTarget = next ? 0 : 1
  }
  const applySize = (radiusMm: number) => {
    setDropRadiusMm(radiusMm)
    scene.current.labels = radiusMm >= 0.04
  }

  const besideRain = Math.abs(position[1]) > CURTAIN_HALF_WIDTH_M
  const rainDistance = CURTAIN_X_M - position[0]
  const inRain = !besideRain && Math.abs(rainDistance) <= CURTAIN_DEPTH_M
  const outside = besideRain || rainDistance <= 0
  const moved = position[0] !== 0 || position[1] !== 0
  const chapterOf: Record<StepId, Chapter> = { bows: 'sky', once: 'drop', angle: 'drop', twice: 'drop', paint: 'drop', gap: 'drop', sun: 'change', aim: 'change', mist: 'change', walk: 'walk' }
  const words: Record<StepId, { title: string; text: string }> = {
    // The world's one question, in everyday words: the same line as the poster.
    bows: { title: tx('彩虹为什么会有两道？'), text: tx('里面那道更亮。外面那道更淡，颜色顺序还正好反过来。') },
    once: { title: tx('白光进去，颜色出来'), text: tx('这是一颗雨滴，从侧面看。阳光折进水里，在背面弹回来，再折出去。每种颜色折得不一样多，白光就散开了。') },
    angle: {
      title: tx('怎么拖，都过不了 42°'),
      text: flood
        ? tx('阳光照亮整颗雨滴时，很多条光挤在 42° 附近出来。这个方向最亮，彩虹就在这里。')
        : tx('把光从中间往边上拖，它出来的角度越来越大。到了 42° 就上不去了，再拖反而变小。'),
    },
    twice: { title: tx('多弹一次，颜色就反过来'), text: tx('从下面进来的光在里面弹两次，约 51° 才出来。看两把扇子：弹一次的，红在下面；弹两次的，红在上面。') },
    paint: {
      title: tx('拿着这颗雨滴，把彩虹画出来'),
      text: whole
        ? tx('满天雨滴都在送光。离你影子 42° 的，连成里面那道；51° 的，连成外面那道。')
        : tx('拖着它在天上走。一颗雨滴只送给你一种颜色，是哪种，要看它离你的影子有多少度。'),
    },
    gap: { title: tx('两道彩虹中间，天更暗'), text: tx('里圈的里面、外圈的外面，雨滴都多送来一点光。中间这一带没有，所以看上去更暗。它叫亚历山大暗带。') },
    sun: { title: tx('太阳升高，两道彩虹一起下沉'), text: tx('太阳越高，彩虹越低。升到 45°，里面那道已经沉到地平线下，外面那道还剩一小段。') },
    aim: {
      title: tx('把彩虹拖过窗线'),
      text: observed && sighting(sunElevation).crossing
        ? tx('换一道虹，方块和圆点谁在上面？')
        : tx('上下拖动彩虹，让弧顶穿过 20° 观察窗。'),
    },
    mist: { title: tx('雨滴变小，彩虹渐渐发白'), text: tx('雨滴小到像雾，每种颜色都会散得更宽，叠在一起就成了白色。这叫雾虹。把雨滴调大，颜色又会分开。') },
    walk: {
      title: tx('能走到彩虹脚下吗？'),
      text: outside
        ? tx('这里看不到刚才的虹顶了。回到起点，再看一眼。')
        : !aside || full
          ? tx('每走一步，都会换一批雨滴把光送到你眼里。')
          : moved
            ? tx('白线留在起点。送光的雨滴换了，角度没变，彩虹就跟着你走。')
            : tx('沿着影子的方向往上看约 42°，就是虹顶。按 ↑ 往前走。'),
    },
  }
  const intoDrop = (order: Order, at: number) => {
    const store = scene.current
    applyView('drop')
    applySecondary(true)
    store.order = order
    store.front = 0
    applyImpact(at)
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
    once: () => intoDrop(1, EDGE[1].impact),
    angle: () => intoDrop(1, .38),
    twice: () => { intoDrop(2, EDGE[2].impact); scene.current.besideTarget = 1 },
    paint: () => {
      const store = scene.current
      applyView('sky')
      applySecondary(true)
      setWhole(false)
      store.painted.clear()
      store.sunElevation = START_SUN
      store.reveal = store.revealTarget = 0
      carry(FIRST)
    },
    gap: () => { applyView('sky'); applySecondary(true); scene.current.labels = true },
    sun: () => { applyView('sky'); applySecondary(true); applySun(45) },
    mist: () => { applyView('sky'); applySecondary(false); setDropRadiusMm(0.01) },
    walk: () => {
      const store = scene.current
      applyView('sky')
      applySecondary(true)
      setAside(true)
      store.orbitTarget = 0
    },
  }
  const go = (next: StepId) => {
    const store = scene.current
    settle()
    store.orbitTarget = 1
    store.step = next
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
    if (step === 'walk') {
      const store = scene.current, saved = readWalk(incoming)
      store.walk = store.walkTarget = saved.forward
      store.side = store.sideTarget = saved.right
      applyGeometry(saved.full)
      lookAside(!saved.eye)
    }
    if (step === 'sun') applySun(readNumber(incoming, 'sun', 45, { min: 0, max: 55 }))
    if (step === 'mist') setDropRadiusMm(readNumber(incoming, 'size', 0.01, { min: 0.005, max: 2 }))
  }, [])
  useShareableState({
    state: step === 'sun' || (step === 'aim' && observed)
      ? { step, sun: sunElevation }
      : step === 'mist' ? { step, size: dropRadiusMm }
        : step === 'walk' ? { step, forward: position[0], right: position[1], full, eye: !aside }
          : { step },
  })

  /** Sunlight on the whole face of the drop, or back to the beam in the hand. */
  const floodDrop = () => {
    scene.current.flood = !flood
    scene.current.face.fill(0)
    if (!flood) applyImpact(EDGE[1].impact)
    setFlood(!flood)
  }
  /** Every drop in the sky shines at once, not only the one in the hand. */
  const allDrops = () => {
    scene.current.revealTarget = 1
    setWhole(true)
  }
  // The window is a stop for those who come from the display of elements; the way through the rainbow passes it by.
  const steps: Step<Chapter>[] = STEPS.filter(id => id !== 'aim' || step === 'aim').map((id) => ({
    id, chapter: chapterOf[id], title: words[id].title, enter: () => go(id), seconds: 9,
    ...(id === 'aim' ? { show: () => observeSun(22, 'demo') } : id === 'paint' ? { show: allDrops } : {}),
  }))
  const bowTop = bowTopElevationDeg(sunElevation, PRIMARY_DEG)
  const toRain = besideRain ? tx('前方无雨')
    : inRain ? tx('雨里')
      : rainDistance < 0 ? tx('已走出雨')
        : `${tx('到雨幕')} ${Math.round(rainDistance)} m`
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
        <canvas ref={dropRef} className="rb-drop" aria-hidden="true" />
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
        {step === 'angle' && <Action outline icon={flood ? ArrowCounterClockwise : Sun} onClick={floodDrop}>{tx(flood ? '只留一束光' : '照亮整颗雨滴')}</Action>}
        {step === 'paint' && <Action outline icon={whole ? ArrowCounterClockwise : CloudRain} onClick={whole ? () => go('paint') : allDrops}>{tx(whole ? '重新画一次' : '让满天雨滴都亮')}</Action>}
        {step === 'gap' && <Action outline icon={showSecondary ? EyeSlash : Eye} onClick={() => applySecondary(!showSecondary)}>{tx(showSecondary ? '去掉外面那道' : '放回外面那道')}</Action>}
        {step === 'walk' && <>
          <Action outline icon={UserFocus} onClick={() => lookAside(!aside)}>{tx(aside ? '抬头看' : '从侧面看')}</Action>
          {aside && !outside && (full || moved) && <Action icon={Bow} onClick={() => applyGeometry(!full)}>{tx(full ? '收起光路' : '看光路')}</Action>}
        </>}
      </WorldTitle>

      {step === 'aim' && (
        <SunWindow sun={sunElevation} observed={observed} change={observeSun} reset={() => go('aim')} />
      )}
      {inDrop(step) && (
        <Transport label={tx('光从哪里进去')} value={impact} min={LOW} max={HIGH} step={0.005} start={tx('中间')} end={tx('边上')}
          playing={scanning && !reducedMotion} onPlay={scan} playLabel={reducedMotion ? tx('换一条光线') : tx(scanning ? '暂停' : '从中间扫到边上')}
          readout={`${leaves(impact, step === 'twice' ? 2 : 1).toFixed(1)}°`} note={tx('颜色的夹角放大了 4 倍，弹回来的光也画亮了。')} onChange={moveBeam} />
      )}
      {step === 'paint' && (
        <Transport label={tx('离你的影子有多少度')} value={spot.deg} min={14} max={62} step={0.1} start={tx('离影子')}
          readout={`${spot.deg.toFixed(1)}°`} onChange={(deg) => carry({ deg, round: spot.round })} />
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
            <Tool icon={ArrowCounterClockwise} label={tx('回到起点')} onClick={() => { walkHome(); lookAside(true) }} />
          </div>
        </div>
      )}

      <StepBar world={WORLD_ID} shown={step === 'aim' ? !!observed : step === 'paint' && whole} label={tx('彩虹控制')} steps={steps} now={step} chapters={[
        { id: 'sky', label: tx('看彩虹'), icon: Bow },
        { id: 'drop', label: tx('进水滴'), icon: Drop },
        { id: 'change', label: tx('变一变'), icon: SlidersHorizontal },
        { id: 'walk', label: tx('走过去'), icon: PersonSimpleWalk },
      ]} />
      {step !== 'aim' && <Hint>{tx(view === 'drop' ? '上下拖动光束' : step === 'paint' ? '拖着雨滴走' : '左右拖动换个角度')}</Hint>}
    </WorldStage>
  )
}
