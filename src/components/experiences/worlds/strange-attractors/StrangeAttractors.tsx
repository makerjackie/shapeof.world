import './styles/StrangeAttractors.css'

import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { ArrowRight, Question, FilmStrip } from '@phosphor-icons/react'

import type { ExperienceControls } from '~/components/ExperienceShell'
import { Freebar } from '~/components/experiences/Freebar'
import { GhostHint } from '~/components/experiences/GhostHint'
import { GuideTour, replayGuide, type GuideStep } from '~/components/experiences/GuideTour'
import { useStoryFreeMode } from '~/components/experiences/useStoryFreeMode'
import { Action, Explain, Readout, WorldTitle } from '~/components/experiences/world-ui'
import { useI18n } from '~/i18n/index'
import { useExperienceI18n } from '~/i18n/experience'
import { worldPath } from '~/lib/world-urls'

/* ============================================================
   Attractor definitions
   ============================================================ */

type AttractorDef = {
  id: string
  name: string
  nameEn: string
  note: string
  noteEn: string
  equations: Array<string>
  accent: [number, number, number]
  params: Array<{ key: string; label: string; min: number; max: number; step: number; default: number }>
  deriv: (x: number, y: number, z: number, p: Record<string, number>, out: Float64Array) => void
  dt: number
  scale: number
  initSpread: number
  center: [number, number, number]
  view: [number, number]
  /** Draws z upwards, the way this shape is usually shown. */
  zUp?: boolean
  stepsPerFrame: number
}

const ATTRACTORS: Array<AttractorDef> = [
  {
    id: 'lorenz',
    name: '洛伦兹',
    nameEn: 'Lorenz',
    note: '1963 年，从天气里算出来的',
    noteEn: 'Found in 1963, in the weather',
    equations: ['ẋ = σ(y − x)', 'ẏ = x(ρ − z) − y', 'ż = xy − βz'],
    accent: [174, 105, 255],
    params: [
      { key: 'sigma', label: 'σ', min: 5, max: 20, step: 0.1, default: 10 },
      { key: 'rho', label: 'ρ', min: 15, max: 40, step: 0.1, default: 28 },
      { key: 'beta', label: 'β', min: 1, max: 5, step: 0.01, default: 2.67 },
    ],
    deriv: (x, y, z, p, out) => {
      out[0] = p.sigma * (y - x)
      out[1] = x * (p.rho - z) - y
      out[2] = x * y - p.beta * z
    },
    dt: 0.003,
    scale: 4.9,
    initSpread: 15,
    center: [0, 0, 25],
    view: [0.12, -0.5],
    zUp: true,
    stepsPerFrame: 4,
  },
  {
    id: 'rossler',
    name: '罗斯勒',
    nameEn: 'Rössler',
    note: '单条螺旋带 · 一次拉伸再折回留下的痕迹',
    noteEn: 'A single spiral band · the trace of one stretch-and-fold cycle',
    equations: ['ẋ = −y − z', 'ẏ = x + ay', 'ż = b + z(x − c)'],
    accent: [75, 211, 238],
    params: [
      { key: 'a', label: 'a', min: 0.1, max: 0.4, step: 0.005, default: 0.2 },
      { key: 'b', label: 'b', min: 0.1, max: 0.5, step: 0.005, default: 0.2 },
      { key: 'c', label: 'c', min: 2, max: 8, step: 0.1, default: 5.7 },
    ],
    deriv: (x, y, z, p, out) => {
      out[0] = -(y + z)
      out[1] = x + p.a * y
      out[2] = p.b + z * (x - p.c)
    },
    dt: 0.008,
    scale: 10.2,
    initSpread: 0.4,
    center: [0, 0, 3],
    view: [0.1, 0],
    stepsPerFrame: 3,
  },
  {
    id: 'halvorsen',
    name: '哈尔沃森',
    nameEn: 'Halvorsen',
    note: '三支旋臂 · 循环对称方程织出的图案',
    noteEn: 'Three spiral arms · woven by a cyclically symmetric equation',
    equations: [
      'ẋ = −ax − 4y − 4z − y²',
      'ẏ = −ay − 4z − 4x − z²',
      'ż = −az − 4x − 4y − x²',
    ],
    accent: [255, 132, 102],
    params: [
      { key: 'a', label: 'a', min: 1, max: 2.5, step: 0.01, default: 1.4 },
    ],
    deriv: (x, y, z, p, out) => {
      out[0] = -p.a * x - 4 * y - 4 * z - y * y
      out[1] = -p.a * y - 4 * z - 4 * x - z * z
      out[2] = -p.a * z - 4 * x - 4 * y - x * x
    },
    dt: 0.004,
    scale: 11.8,
    initSpread: 6,
    center: [-2, -2, -2],
    view: [-0.55, 0.65],
    stepsPerFrame: 4,
  },
  {
    id: 'aizawa',
    name: '朗福德',
    nameEn: 'Langford',
    note: '空心球壳 · 方程把状态绕成一层薄壳',
    noteEn: 'A hollow shell · the equation wraps states into a thin sphere',
    equations: [
      'ẋ = (z − b)x − dy',
      'ẏ = dx + (z − b)y',
      'ż = c + az − z³/3 − (x² + y²)(1 + ez) + fzx³',
    ],
    accent: [151, 117, 255],
    params: [
      { key: 'a', label: 'a', min: 0.5, max: 1.2, step: 0.01, default: 0.95 },
      { key: 'b', label: 'b', min: 0.5, max: 1.0, step: 0.01, default: 0.7 },
      { key: 'c', label: 'c', min: 0.1, max: 1.0, step: 0.01, default: 0.6 },
    ],
    deriv: (x, y, z, p, out) => {
      const d = 3.5
      const e = 0.25
      const f = 0.1
      out[0] = (z - p.b) * x - d * y
      out[1] = d * x + (z - p.b) * y
      out[2] = p.c + p.a * z - (z * z * z) / 3 - (x * x + y * y) * (1 + e * z) + f * z * x * x * x
    },
    dt: 0.006,
    scale: 112,
    initSpread: 0.1,
    center: [0, 0, 0],
    view: [0.15, 0],
    stepsPerFrame: 4,
  },
  {
    id: 'thomas',
    name: '托马斯',
    nameEn: 'Thomas',
    note: '三向波纹 · 正弦反馈织出的循环结构',
    noteEn: 'Three-way ripples · a loop woven by sine feedback',
    equations: ['ẋ = sin(y) − bx', 'ẏ = sin(z) − by', 'ż = sin(x) − bz'],
    accent: [91, 224, 185],
    params: [
      { key: 'b', label: 'b', min: 0.1, max: 0.3, step: 0.002, default: 0.19 },
    ],
    deriv: (x, y, z, p, out) => {
      out[0] = Math.sin(y) - p.b * x
      out[1] = Math.sin(z) - p.b * y
      out[2] = Math.sin(x) - p.b * z
    },
    dt: 0.02,
    scale: 36,
    initSpread: 1.0,
    center: [0, 0, 0],
    view: [-0.7, 0.45],
    stepsPerFrame: 3,
  },
  {
    id: 'dadras',
    name: '达德拉斯',
    nameEn: 'Dadras',
    note: '双卷涡旋 · 交叉耦合方程留下的双环',
    noteEn: 'Double scroll · twin loops from cross-coupled equations',
    equations: ['ẋ = y − ax + byz', 'ẏ = cy − xz + z', 'ż = 2xy − 9z'],
    accent: [255, 188, 86],
    params: [
      { key: 'a', label: 'a', min: 1, max: 4, step: 0.05, default: 3 },
      { key: 'b', label: 'b', min: 2, max: 4, step: 0.05, default: 2.7 },
      { key: 'c', label: 'c', min: 1, max: 2.5, step: 0.05, default: 1.7 },
    ],
    deriv: (x, y, z, p, out) => {
      const d = 2
      const e = 9
      out[0] = y - p.a * x + p.b * y * z
      out[1] = p.c * y - x * z + z
      out[2] = d * x * y - e * z
    },
    dt: 0.004,
    scale: 13,
    initSpread: 0.5,
    center: [0, 0, 0],
    view: [-0.4, 0.55],
    stepsPerFrame: 4,
  },
]

/* ============================================================
   Particle system types
   ============================================================ */

type Particle = {
  x: number
  y: number
  z: number
  trail: Float32Array
  trailHead: number
  trailCount: number
}

const TRAIL_LENGTH = 22
const DRAW_BUCKETS = 12
const TRAIL_AGE_BUCKETS = 5
const WARMUP_STEPS = 1_600
const SEED_STREAMS = 48
const SEED_SPACING_STEPS = 3
const FOV = 600
const CAM_DIST = 220

/* ============================================================
   Component
   ============================================================ */

export function StrangeAttractors({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n()
  const { locale } = useI18n()
  const { storyMode, enterFree, enterStory } = useStoryFreeMode('strange-attractors')
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [activeIdx, setActiveIdx] = useState(0)
  const [whyOpen, setWhyOpen] = useState(false)
  const [paramValues, setParamValues] = useState<Record<string, number>>(() => {
    const vals: Record<string, number> = {}
    for (const a of ATTRACTORS) {
      for (const p of a.params) vals[`${a.id}.${p.key}`] = p.default
    }
    return vals
  })

  const interactedRef = useRef(false)
  const activeIdxRef = useRef(0)
  const storyModeRef = useRef(storyMode)
  const paramRef = useRef(paramValues)
  const rotRef = useRef({ rx: ATTRACTORS[0].view[0], ry: ATTRACTORS[0].view[1], autoRy: 0, dragging: false, lastX: 0, lastY: 0 })
  const particlesRef = useRef<Array<Particle>>([])

  activeIdxRef.current = activeIdx
  storyModeRef.current = storyMode
  paramRef.current = paramValues

  /* ---- Initialize particles ---- */
  const initParticles = useCallback((def: AttractorDef) => {
    const canvas = canvasRef.current
    const width = canvas?.clientWidth ?? window.innerWidth
    const height = canvas?.clientHeight ?? window.innerHeight
    const reducedMotion = false
    const particleCount = reducedMotion
      ? 900
      : width < 720
        ? 2_400
        : Math.max(3_600, Math.min(4_600, Math.round((width * height) / 320)))
    const values = Object.fromEntries(
      def.params.map((param) => [
        param.key,
        paramRef.current[`${def.id}.${param.key}`] ?? param.default,
      ]),
    )
    const delta = new Float64Array(3)
    const particles: Array<Particle> = []
    const streamCount = reducedMotion ? 20 : SEED_STREAMS
    const streams = new Float64Array(streamCount * 3)
    const seedSpread = Math.max(0.04, def.initSpread * 0.7)
    let randomState = 0x9e3779b9 ^ def.id.split('').reduce((sum, char) => sum + char.charCodeAt(0), 0)
    const random = () => {
      randomState |= 0
      randomState = (randomState + 0x6d2b79f5) | 0
      let value = Math.imul(randomState ^ (randomState >>> 15), 1 | randomState)
      value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value
      return ((value ^ (value >>> 14)) >>> 0) / 4294967296
    }
    const resetStream = (stream: number) => {
      const offset = stream * 3
      streams[offset] = def.center[0] + (random() - 0.5) * seedSpread * 2
      streams[offset + 1] = def.center[1] + (random() - 0.5) * seedSpread * 2
      streams[offset + 2] = def.center[2] + (random() - 0.5) * seedSpread * 2
    }
    const advanceStream = (stream: number) => {
      const offset = stream * 3
      const x = streams[offset]
      const y = streams[offset + 1]
      const z = streams[offset + 2]
      def.deriv(x, y, z, values, delta)
      const nextX = x + delta[0] * def.dt
      const nextY = y + delta[1] * def.dt
      const nextZ = z + delta[2] * def.dt
      if (!Number.isFinite(nextX + nextY + nextZ) || Math.max(Math.abs(nextX), Math.abs(nextY), Math.abs(nextZ)) > 200) {
        resetStream(stream)
        return
      }
      streams[offset] = nextX
      streams[offset + 1] = nextY
      streams[offset + 2] = nextZ
    }

    const warmupSteps = def.id === 'rossler' ? WARMUP_STEPS * 2 : WARMUP_STEPS
    for (let stream = 0; stream < streamCount; stream++) {
      resetStream(stream)
      for (let step = 0; step < warmupSteps + stream * 11; step++) advanceStream(stream)
    }

    for (let i = 0; i < particleCount; i++) {
      const stream = i % streamCount
      for (let step = 0; step < SEED_SPACING_STEPS + (i % 3); step++) advanceStream(stream)
      const offset = stream * 3
      const jitter = Math.max(0.00002, def.initSpread * 0.00035)
      particles.push({
        x: streams[offset] + (random() - 0.5) * jitter,
        y: streams[offset + 1] + (random() - 0.5) * jitter,
        z: streams[offset + 2] + (random() - 0.5) * jitter,
        trail: new Float32Array(TRAIL_LENGTH * 3),
        trailHead: 0,
        trailCount: 0,
      })
    }
    particlesRef.current = particles
  }, [])

  /* ---- Switch attractor with morph ---- */
  const switchAttractor = useCallback((idx: number) => {
    if (idx === activeIdxRef.current) return
    setActiveIdx(idx)
    activeIdxRef.current = idx
    const def = ATTRACTORS[idx]
    rotRef.current.rx = def.view[0]
    rotRef.current.ry = def.view[1]
    rotRef.current.autoRy = 0
    initParticles(def)
  }, [initParticles])

  /* ---- Mount: complete onboarding, init particles ---- */
  useEffect(() => {
    controls.completeOnboarding()
    initParticles(ATTRACTORS[0])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [controls])

  /* ---- Register interaction helper ---- */
  const registerOnce = useCallback(() => {
    if (!interactedRef.current) {
      interactedRef.current = true
      controls.registerInteraction()
    }
  }, [controls])

  /* ---- Main render loop ---- */
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')!
    const reducedMotion = false
    const delta = new Float64Array(3)
    let raf = 0
    let w = 0
    let h = 0
    let dpr = 1
    let backgroundGradient: CanvasGradient | null = null
    let averageFrameCost = 16
    /**
     * Pressure and recovery are measured in milliseconds, not frames.
     *
     * Counting frames made the relief arrive slowest exactly where it was
     * needed most: ninety frames is a second and a half at 60fps, but well
     * over two minutes on a device managing one frame a second. Anyone on
     * hardware that struggles had left long before the thinning began.
     */
    let pressureMs = 0
    let recoveryMs = 0
    let reducedDensity = false
    const PRESSURE_BEFORE_THINNING_MS = 1_500
    const CALM_BEFORE_RESTORING_MS = 4_000

    const resize = () => {
      w = canvas.clientWidth
      h = canvas.clientHeight
      dpr = Math.min(window.devicePixelRatio || 1, w < 720 ? 1.15 : 1.35)
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
      backgroundGradient = ctx.createRadialGradient(
        w * 0.5,
        h * 0.44,
        0,
        w * 0.5,
        h * 0.44,
        Math.max(w, h) * 0.58,
      )
      backgroundGradient.addColorStop(0, '#090713')
      backgroundGradient.addColorStop(0.42, '#04050a')
      backgroundGradient.addColorStop(1, '#010205')
    }

    const resizeObserver = new ResizeObserver(resize)
    resizeObserver.observe(canvas)
    resize()

    const frame = () => {
      const frameStartedAt = performance.now()
      const rot = rotRef.current
      if (!rot.dragging && !reducedMotion) {
        rot.autoRy += 0.0012
      }
      // The butterfly rocks so both wings stay in view; the others turn all the way round.
      const ry = rot.ry + (ATTRACTORS[activeIdxRef.current].zUp ? Math.sin(rot.autoRy * 2) * 0.4 : rot.autoRy)
      const rx = rot.rx

      const cosRy = Math.cos(ry)
      const sinRy = Math.sin(ry)
      const cosRx = Math.cos(rx)
      const sinRx = Math.sin(rx)

      const def = ATTRACTORS[activeIdxRef.current]
      const params: Record<string, number> = {}
      for (const p of def.params) {
        params[p.key] = paramRef.current[`${def.id}.${p.key}`] ?? p.default
      }

      const particles = particlesRef.current
      const dt = def.dt
      // On phones in story mode the caption owns the top third, so the figure is a little smaller and sits lower.
      const phoneStory = w < 720 && storyModeRef.current
      const stageScale = w < 720
        ? (phoneStory ? 0.55 : 0.6)
        : Math.max(0.84, Math.min(1, h / 900))
      // The Langford shell is wide; keep it inside the phone frame below the caption.
      const scale = def.scale * stageScale * (phoneStory && def.id === 'aizawa' ? 0.72 : 1)

      /* -- Physics step. Reuse one derivative buffer and ring-buffer trails. -- */
      const stepCount = reducedMotion ? 1 : def.stepsPerFrame
      for (let step = 0; step < stepCount; step++) {
        for (let i = 0; i < particles.length; i++) {
          const p = particles[i]
          def.deriv(p.x, p.y, p.z, params, delta)
          p.x += delta[0] * dt
          p.y += delta[1] * dt
          p.z += delta[2] * dt

          if (!isFinite(p.x) || !isFinite(p.y) || !isFinite(p.z) ||
              Math.abs(p.x) > 200 || Math.abs(p.y) > 200 || Math.abs(p.z) > 200) {
            p.x = def.center[0] + (Math.random() - 0.5) * def.initSpread * 2
            p.y = def.center[1] + (Math.random() - 0.5) * def.initSpread * 2
            p.z = def.center[2] + (Math.random() - 0.5) * def.initSpread * 2
            p.trailHead = 0
            p.trailCount = 0
            continue
          }

          if (step === stepCount - 1) {
            const offset = p.trailHead * 3
            p.trail[offset] = p.x
            p.trail[offset + 1] = p.y
            p.trail[offset + 2] = p.z
            p.trailHead = (p.trailHead + 1) % TRAIL_LENGTH
            p.trailCount = Math.min(TRAIL_LENGTH, p.trailCount + 1)
          }
        }
      }

      /* -- Clear -- */
      ctx.fillStyle = backgroundGradient ?? '#030508'
      ctx.fillRect(0, 0, w, h)

      /* -- Keep the original luminous density while batching tens of
             thousands of trail segments by age, depth, and velocity. -- */
      // On a wide screen the words are on the left, so the figure sits right of centre.
      const cx = w * (w < 720 ? 0.5 : 0.62)
      const cy = h * (w < 720 ? (phoneStory ? 0.63 : 0.52) : 0.45)
      const minDepth = CAM_DIST - 150
      const maxDepth = CAM_DIST + 150
      const trailPaths = Array.from(
        { length: DRAW_BUCKETS * TRAIL_AGE_BUCKETS },
        () => new Path2D(),
      )
      const headPaths = Array.from({ length: DRAW_BUCKETS }, () => new Path2D())

      for (let i = 0; i < particles.length; i++) {
        // Keep the full simulation state, but on a persistently slow device
        // omit one in four draws. This is gentler than shortening every trail
        // or collapsing the attractor to one sparse orbit.
        if (reducedDensity && i % 4 === 0) continue
        const p = particles[i]
        const sx3 = (p.x - def.center[0]) * scale
        const sy3 = (def.zUp ? def.center[2] - p.z : p.y - def.center[1]) * scale
        const sz3 = (def.zUp ? p.y - def.center[1] : p.z - def.center[2]) * scale

        const rx1 = sx3 * cosRy - sz3 * sinRy
        const rz1 = sx3 * sinRy + sz3 * cosRy
        const ry1 = sy3 * cosRx - rz1 * sinRx
        const rz2 = sy3 * sinRx + rz1 * cosRx

        const depth = rz2 + CAM_DIST
        if (depth < 10) continue
        const persp = FOV / depth
        const screenX = cx + rx1 * persp
        const screenY = cy + ry1 * persp

        let vel = 0
        if (p.trailCount >= 2) {
          const last = (p.trailHead - 1 + TRAIL_LENGTH) % TRAIL_LENGTH
          const prev = (p.trailHead - 2 + TRAIL_LENGTH) % TRAIL_LENGTH
          const lastOffset = last * 3
          const prevOffset = prev * 3
          vel = Math.hypot(
            p.trail[lastOffset] - p.trail[prevOffset],
            p.trail[lastOffset + 1] - p.trail[prevOffset + 1],
            p.trail[lastOffset + 2] - p.trail[prevOffset + 2],
          )
        }

        const depthNorm = Math.max(0, Math.min(1, (depth - minDepth) / (maxDepth - minDepth)))
        const brightness = 0.15 + 0.85 * (1 - depthNorm)
        const velocity = Math.min(1, vel * 8)
        const headBucket = Math.min(
          DRAW_BUCKETS - 1,
          Math.floor((brightness * 0.62 + velocity * 0.38) * DRAW_BUCKETS),
        )

        let hasPreviousPoint = false
        let previousX = 0
        let previousY = 0
        const oldest = (p.trailHead - p.trailCount + TRAIL_LENGTH) % TRAIL_LENGTH
        for (let t = 0; t < p.trailCount; t++) {
          const trailIndex = (oldest + t) % TRAIL_LENGTH
          const trailOffset = trailIndex * 3
          const tx3 = (p.trail[trailOffset] - def.center[0]) * scale
          const trailY3 = p.trail[trailOffset + 1] - def.center[1]
          const trailZ3 = p.trail[trailOffset + 2] - def.center[2]
          const ty3 = (def.zUp ? -trailZ3 : trailY3) * scale
          const tz3 = (def.zUp ? trailY3 : trailZ3) * scale
          const trx = tx3 * cosRy - tz3 * sinRy
          const trz = tx3 * sinRy + tz3 * cosRy
          const try_ = ty3 * cosRx - trz * sinRx
          const trz2 = ty3 * sinRx + trz * cosRx
          const td = trz2 + CAM_DIST
          if (td < 10) continue
          const trailPerspective = FOV / td
          const trailX = cx + trx * trailPerspective
          const trailY = cy + try_ * trailPerspective

          if (hasPreviousPoint) {
            const trailDepthNorm = Math.max(0, Math.min(1, (td - minDepth) / (maxDepth - minDepth)))
            const trailBrightness = 0.12 + 0.88 * (1 - trailDepthNorm)
            const trailBucket = Math.min(
              DRAW_BUCKETS - 1,
              Math.floor((trailBrightness * 0.68 + velocity * 0.32) * DRAW_BUCKETS),
            )
            const age = t / Math.max(1, p.trailCount - 1)
            const ageBucket = Math.min(
              TRAIL_AGE_BUCKETS - 1,
              Math.floor(age * TRAIL_AGE_BUCKETS),
            )
            const path = trailPaths[ageBucket * DRAW_BUCKETS + trailBucket]
            path.moveTo(previousX, previousY)
            path.lineTo(trailX, trailY)
          }
          previousX = trailX
          previousY = trailY
          hasPreviousPoint = true
        }

        const size = Math.max(0.5, 1.8 * brightness)
        const headPath = headPaths[headBucket]
        headPath.moveTo(screenX + size, screenY)
        headPath.arc(screenX, screenY, size, 0, Math.PI * 2)
      }

      ctx.globalCompositeOperation = 'lighter'
      for (let ageBucket = 0; ageBucket < TRAIL_AGE_BUCKETS; ageBucket++) {
        const age = (ageBucket + 1) / TRAIL_AGE_BUCKETS
        for (let bucket = 0; bucket < DRAW_BUCKETS; bucket++) {
          const intensity = (bucket + 0.5) / DRAW_BUCKETS
          const whiten = 0.2 + intensity * 0.72
          const r = Math.round(def.accent[0] + (255 - def.accent[0]) * whiten)
          const g = Math.round(def.accent[1] + (255 - def.accent[1]) * whiten)
          const b = Math.round(def.accent[2] + (255 - def.accent[2]) * whiten)
          const path = trailPaths[ageBucket * DRAW_BUCKETS + bucket]

          // The broad halo matters most around the recent bright segment.
          // The old trail keeps its fine line, avoiding an expensive full
          // canvas overdraw while preserving the shape and information.
          if (ageBucket >= TRAIL_AGE_BUCKETS - 2) {
            ctx.strokeStyle = `rgba(${r},${g},${b},${(0.018 + intensity * 0.064) * age})`
            ctx.lineWidth = 1.8 + intensity * 1.55
            ctx.stroke(path)
          }

          ctx.strokeStyle = `rgba(${r},${g},${b},${(0.055 + intensity * 0.23) * age})`
          ctx.lineWidth = 0.42 + intensity * 0.78
          ctx.stroke(path)
        }
      }

      for (let bucket = 0; bucket < DRAW_BUCKETS; bucket++) {
        const intensity = (bucket + 0.5) / DRAW_BUCKETS
        const whiten = 0.38 + intensity * 0.6
        const r = Math.round(def.accent[0] + (255 - def.accent[0]) * whiten)
        const g = Math.round(def.accent[1] + (255 - def.accent[1]) * whiten)
        const b = Math.round(def.accent[2] + (255 - def.accent[2]) * whiten)
        ctx.fillStyle = `rgba(${r},${g},${b},${0.22 + intensity * 0.72})`
        ctx.fill(headPaths[bucket])
      }

      ctx.globalCompositeOperation = 'source-over'

      const frameCost = performance.now() - frameStartedAt
      averageFrameCost = averageFrameCost * 0.96 + frameCost * 0.04
      if (!reducedMotion && averageFrameCost > 30) {
        pressureMs += frameCost
        recoveryMs = 0
        if (pressureMs > PRESSURE_BEFORE_THINNING_MS) reducedDensity = true
      } else if (reducedDensity && averageFrameCost < 21) {
        recoveryMs += frameCost
        pressureMs = 0
        if (recoveryMs > CALM_BEFORE_RESTORING_MS) reducedDensity = false
      } else {
        pressureMs = Math.max(0, pressureMs - frameCost)
        recoveryMs = Math.max(0, recoveryMs - frameCost)
      }

      raf = requestAnimationFrame(frame)
    }

    raf = requestAnimationFrame(frame)
    return () => {
      resizeObserver.disconnect()
      cancelAnimationFrame(raf)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  /* ---- Pointer handlers for orbit ---- */
  const onPointerDown = useCallback((e: ReactPointerEvent<HTMLCanvasElement>) => {
    registerOnce()
    const rot = rotRef.current
    rot.dragging = true
    rot.lastX = e.clientX
    rot.lastY = e.clientY
    canvasRef.current?.setPointerCapture(e.pointerId)
  }, [registerOnce])

  const onPointerMove = useCallback((e: ReactPointerEvent<HTMLCanvasElement>) => {
    const rot = rotRef.current
    if (!rot.dragging) return
    const dx = e.clientX - rot.lastX
    const dy = e.clientY - rot.lastY
    rot.ry += dx * 0.005
    rot.rx += dy * 0.005
    rot.rx = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, rot.rx))
    rot.lastX = e.clientX
    rot.lastY = e.clientY
  }, [])

  const onPointerUp = useCallback(() => {
    rotRef.current.dragging = false
  }, [])

  /* ---- Param change ---- */
  const onParamChange = useCallback((key: string, value: number) => {
    registerOnce()
    setParamValues((prev) => ({ ...prev, [key]: value }))
  }, [registerOnce])

  /* ---- Guide steps ---- */
  const guideSteps: Array<GuideStep> = [
    {
      title: tx('这只蝴蝶，是从天气里算出来的'),
      body: tx('1963 年，气象学家洛伦兹想弄明白天气为什么难报。他把空气受热翻滚的过程简化成三条算式，一步步往下算，画出来就是这个样子。'),
      action: () => switchAttractor(0),
      durationMs: 8000,
    },
    {
      title: tx('一个光点，就是某一刻的三个数'),
      body: tx('空气翻滚得多快，上升和下沉的两股气差几度，上下的温度偏了多少。算式管的是下一刻这三个数变成多少，光点就往那儿挪一步。'),
      action: () => switchAttractor(0),
      durationMs: 8000,
    },
    {
      title: tx('一直在绕，却没有一圈重样'),
      body: tx('左边绕几圈，再到右边绕几圈，没有规律。跑多久都不出这个范围，也不会回到走过的路上。这种形状叫奇异吸引子。'),
      action: () => switchAttractor(0),
      durationMs: 7500,
    },
    {
      title: tx('换三条算式，就换一个样子'),
      body: tx('1976 年，罗斯勒找到一套更简单的，画出来是一条折起来的带子。这里一共六套，每套都有自己的形状。'),
      action: () => switchAttractor(1),
      durationMs: 6500,
    },
    {
      title: tx('拉开，再折回来'),
      body: tx('为什么不重样？靠得很近的两个点会被拉开，又被折回来，像揉面。真实的天气也这样，所以两周以后的就报不准了。'),
      action: () => switchAttractor(0),
      durationMs: 7000,
    },
  ]

  const activeDef = ATTRACTORS[activeIdx]
  const isEnglish = locale === 'en'

  return (
    <div className={`oss-experience sa-experience${storyMode ? ' is-story' : ' is-free'}`}>
      <canvas
        ref={canvasRef}
        className="sa-canvas"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      />

      {!storyMode && <WorldTitle title={tx('算式跑出来的形状')} text={tx('光点照着三条算式一步步挪，跑久了就是这个样子。底下换一套，拖动转着看。')}>
        <Action icon={Question} onClick={() => setWhyOpen(true)}>{tx('看懂')}</Action>
        <Action icon={ArrowRight} onClick={() => window.location.assign(worldPath('butterfly-effect', isEnglish ? 'en' : 'zh'))}>{tx('差一点点会怎样')}</Action>
      </WorldTitle>}

      <Readout note={isEnglish ? activeDef.noteEn : activeDef.note}>
        <strong>{isEnglish ? activeDef.nameEn : activeDef.name}</strong>
        {activeDef.equations.map((equation) => <code key={equation}>{equation}</code>)}
      </Readout>

      {!storyMode && (
        <Freebar
          className="sa-freebar"
          mainClassName="sa-freebar-main"
          ariaLabel={tx('参数')}
          primaryControlBudget={1}
          secondaryDefault="closed"
          secondary={(
            <div className="sa-params">
              {activeDef.params.map((p) => {
                const key = `${activeDef.id}.${p.key}`
                const val = paramValues[key] ?? p.default
                return (
                  <label className="sa-param-row experience-freebar-field" key={key}>
                    <span>
                      <i>{p.label}</i>
                      <strong className="sa-param-val">{val.toFixed(2)}</strong>
                    </span>
                    <input
                      type="range"
                      min={p.min}
                      max={p.max}
                      step={p.step}
                      value={val}
                      aria-label={`${isEnglish ? activeDef.nameEn : activeDef.name} ${p.label}`}
                      onChange={(e) => onParamChange(key, Number(e.target.value))}
                    />
                  </label>
                )
              })}
            </div>
          )}
        >
          <nav className="sa-selector experience-freebar-rail" aria-label={tx('选择一种奇异吸引子')}>
            {ATTRACTORS.map((a, idx) => (
              <button
                key={a.id}
                type="button"
                className={`sa-pill${idx === activeIdx ? ' is-active' : ''}`}
                onClick={() => {
                  registerOnce()
                  switchAttractor(idx)
                }}
              >
                {isEnglish ? a.nameEn : a.name}
              </button>
            ))}
            <button
              type="button"
              className="experience-freebar-story"
              onClick={() => {
                registerOnce()
                enterStory()
                replayGuide('strange-attractors')
              }}
              aria-label={tx('重播故事')}
            >
              <FilmStrip weight="fill" aria-hidden="true" />
              <span>{tx('故事')}</span>
            </button>
          </nav>
        </Freebar>
      )}

      {whyOpen && (
        <Explain title={tx('图形是怎么画出来的？')} closeLabel={tx('关闭')} onClose={() => setWhyOpen(false)}>
          <p>
            {tx('每一套都是三条算式，只回答一件事：这三个数，下一刻变成多少。从一个起点开始，一小步一小步往前算，把走过的地方连起来，跑久了就是你看到的双翼、带子或空心球。')}
          </p>
          <p>
            <strong>{tx('为什么叫「吸引子」？')}</strong>
            {tx('从许多不同的地方出发，过一会儿都会被带到同一片区域。它被吸在那里，却不会停下，也不会画出一模一样的一圈。')}
          </p>
          <p>
            <strong>{tx('这和天气有什么关系？')}</strong>
            {tx('洛伦兹的三条算式，是把一层空气底下热、上面冷、来回翻滚的过程简化到不能再简。算式里没有一点随机，算久了却还是说不准：起点差一丝，后来可能一个在左边，一个在右边。这一段在「蝴蝶效应」里专门讲。')}
          </p>
          <p>
            <strong>{isEnglish ? activeDef.nameEn : activeDef.name}</strong>
            {activeDef.equations.map((equation) => <code key={equation}>{equation}</code>)}
          </p>
          <small>{tx('光点是照着算式一步步算出来的，不是画好的动画；它只是三个数的走法，不是在预报天气。')}</small>
        </Explain>
      )}

      <GuideTour
        worldId="strange-attractors"
        steps={guideSteps}
        defaultOpen={storyMode}
        placement="stage"
        stagePlan={[
          { position: 'top-left', mobilePosition: 'top-left', treatment: 'monumental' },
          { position: 'top-left', mobilePosition: 'top-left', treatment: 'editorial' },
          { position: 'top-left', mobilePosition: 'top-left', treatment: 'editorial' },
          { position: 'top-left', mobilePosition: 'top-left', treatment: 'editorial' },
          { position: 'top-left', mobilePosition: 'top-left', treatment: 'monumental' },
        ]}
        showReplayChip={false}
        onExit={enterFree}
      />
      {!storyMode && (
        <GhostHint
          worldId="strange-attractors"
          gesture={{ type: 'drag', target: '.sa-canvas', dx: 80, dy: -30, label: tx('拖拽旋转') }}
        />
      )}
    </div>
  )
}
