import './styles/Fourier.css'

import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { Pause, Play, ArrowCounterClockwise, Question, PencilLine, FilmStrip } from '@phosphor-icons/react'

import type { ExperienceControls } from '~/components/ExperienceShell'
import { Freebar } from '~/components/experiences/Freebar'
import { GhostHint } from '~/components/experiences/GhostHint'
import { GuideTour, replayGuide, type GuideStep } from '~/components/experiences/GuideTour'
import { useStoryFreeMode } from '~/components/experiences/useStoryFreeMode'
import { Action, Explain, Readout, WorldTitle } from '~/components/experiences/world-ui'
import { useExperienceI18n } from '~/i18n/experience'

import { TREX, TREX_CENTRE } from './trex'

type Harmonic = { freq: number; amp: number; phase: number }
type WaveKind = 'square' | 'sawtooth' | 'triangle'
/** 画一幅画（霸王龙、手绘），或者把笔尖的高低拉开成一条波。 */
type Kind = 'trex' | 'custom' | WaveKind
/** 一圈里转 freq 圈（负数是反着转）、半径 amp 的圆。 */
type Drawing = { centre: readonly [number, number]; circles: Array<Harmonic> }

const isWave = (kind: Kind): kind is WaveKind => kind !== 'trex' && kind !== 'custom'
const MAX_TERMS = 32
const MAX_CIRCLES = 100
/** 画一幅画时，一圈用的秒数。 */
const LOOP_SECONDS = 15
const SAMPLE_COUNT = 256
const PATH_STEPS = 900
const TAU = Math.PI * 2

const CYAN = '#4dd0e1'
const YELLOW = '#ffd166'
const PURPLE = '#b15cff'
const RED = '#ff6b6b'

/** 内置波形的解析傅里叶系数（基波周期 2π） */
function analyticHarmonics(kind: WaveKind, terms: number): Array<Harmonic> {
  const out: Array<Harmonic> = []
  for (let n = 1; out.length < terms && n <= 128; n++) {
    if (kind === 'square') {
      if (n % 2 === 0) continue
      out.push({ freq: n, amp: 4 / (Math.PI * n), phase: 0 })
    } else if (kind === 'sawtooth') {
      out.push({ freq: n, amp: (2 / (Math.PI * n)) * (n % 2 === 0 ? -1 : 1), phase: 0 })
    } else {
      // triangle：从谷底开始的余弦级数，奇次项，全部 −8/(π²n²)，与 targetValue 一致
      if (n % 2 === 0) continue
      out.push({ freq: n, amp: -8 / (Math.PI * Math.PI * n * n), phase: Math.PI / 2 })
    }
  }
  return out
}

function targetValue(kind: WaveKind, x: number) {
  const p = ((x % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)
  if (kind === 'square') return p < Math.PI ? 1 : -1
  // Σ (−1)ⁿ⁺¹·2/(πn)·sin(nx) = x/π on (−π, π): the drop sits at π
  if (kind === 'sawtooth') return p < Math.PI ? p / Math.PI : p / Math.PI - 2
  // triangle
  return p < Math.PI ? (2 / Math.PI) * p - 1 : 3 - (2 / Math.PI) * p
}

const drawingOf = (centre: readonly [number, number], terms: ReadonlyArray<readonly [number, number, number]>): Drawing =>
  ({ centre, circles: terms.map(([freq, re, im]) => ({ freq, amp: Math.hypot(re, im), phase: Math.atan2(im, re) })) })
const TREX_DRAWING = drawingOf(TREX_CENTRE, TREX)

/** 访客的一笔：首尾相连，沿线等距取点，做复数傅里叶变换，大圆在前。 */
function drawingFromStroke(stroke: ReadonlyArray<readonly [number, number]>): Drawing {
  const at = [0]
  for (let i = 1; i <= stroke.length; i++) {
    const a = stroke[i - 1], b = stroke[i % stroke.length]
    at.push(at[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]))
  }
  const N = 512, points: Array<[number, number]> = []
  for (let n = 0, i = 0; n < N; n++) {
    const here = (n / N) * at[stroke.length]
    while (at[i + 1] < here) i++
    const a = stroke[i], b = stroke[(i + 1) % stroke.length], mix = (here - at[i]) / (at[i + 1] - at[i] || 1)
    points.push([a[0] + (b[0] - a[0]) * mix, a[1] + (b[1] - a[1]) * mix])
  }
  const terms: Array<[number, number, number]> = []
  for (let k = -60; k <= 60; k++) {
    let re = 0, im = 0
    points.forEach(([x, y], n) => {
      const angle = (-TAU * k * n) / N
      re += (x * Math.cos(angle) - y * Math.sin(angle)) / N
      im += (x * Math.sin(angle) + y * Math.cos(angle)) / N
    })
    terms.push([k, re, im])
  }
  const [, x, y] = terms[60]
  return drawingOf([x, y], terms.filter(([k]) => k !== 0).sort((a, b) => Math.hypot(b[1], b[2]) - Math.hypot(a[1], a[2])).slice(0, MAX_CIRCLES))
}

/** 画的位置和大小：电脑上让开左上角的标题。 */
const pictureFrame = (w: number, h: number) => w < 720
  ? { x: w * 0.5, y: h * 0.5, scale: Math.min(w * 0.46, h * 0.4) }
  : { x: w * 0.56, y: h * 0.5, scale: Math.min(w * 0.33, h * 0.64) }

type Picture = { centre: readonly [number, number]; circles: Array<Harmonic>; path: Float32Array }

/** 一串圆和它画出的线：整幅画淡淡垫在下面，笔尖刚走过的一段最亮。 */
function drawPicture(ctx: CanvasRenderingContext2D, frame: { x: number; y: number; scale: number }, picture: Picture | null, phase: number, stroke: ReadonlyArray<readonly [number, number]>) {
  const px = (x: number) => frame.x + x * frame.scale
  const py = (y: number) => frame.y - y * frame.scale
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  if (stroke.length > 1) {
    ctx.beginPath()
    stroke.forEach(([x, y], i) => (i ? ctx.lineTo(px(x), py(y)) : ctx.moveTo(px(x), py(y))))
    ctx.strokeStyle = CYAN
    ctx.lineWidth = 3
    ctx.stroke()
  }
  if (!picture) return
  const { path } = picture
  const line = (from: number, to: number) => {
    ctx.beginPath()
    for (let i = from; i <= to; i++) {
      const at = ((i % PATH_STEPS) + PATH_STEPS) % PATH_STEPS
      if (i === from) ctx.moveTo(px(path[at * 2]), py(path[at * 2 + 1]))
      else ctx.lineTo(px(path[at * 2]), py(path[at * 2 + 1]))
    }
  }
  line(0, PATH_STEPS)
  ctx.fillStyle = 'rgba(112,92,255,0.13)'
  ctx.fill()
  ctx.strokeStyle = 'rgba(158,176,255,0.34)'
  ctx.lineWidth = 1.4
  ctx.stroke()

  // 从旧到新一段段画：紫变青，越新越亮
  const now = Math.floor((phase / TAU) * PATH_STEPS)
  const PIECES = 30, length = Math.floor(PATH_STEPS * 0.86)
  for (const [width, strength] of [[11, 0.12], [2.8, 1]]) {
    for (let k = 0; k < PIECES; k++) {
      const age = k / (PIECES - 1)
      line(now - length + Math.floor((k / PIECES) * length), now - length + Math.floor(((k + 1) / PIECES) * length))
      ctx.strokeStyle = `rgba(${Math.round(177 - 100 * age)},${Math.round(92 + 132 * age)},${Math.round(255 - 24 * age)},${strength * (0.25 + 0.75 * age)})`
      ctx.lineWidth = width
      ctx.stroke()
    }
  }

  let x = picture.centre[0], y = picture.centre[1]
  for (const { freq, amp, phase: start } of picture.circles) {
    const angle = freq * phase + start
    const nx = x + amp * Math.cos(angle), ny = y + amp * Math.sin(angle)
    if (amp * frame.scale > 1) {
      ctx.beginPath()
      ctx.arc(px(x), py(y), amp * frame.scale, 0, TAU)
      ctx.strokeStyle = 'rgba(206,176,255,0.4)'
      ctx.lineWidth = 1
      ctx.stroke()
    }
    ctx.beginPath()
    ctx.moveTo(px(x), py(y))
    ctx.lineTo(px(nx), py(ny))
    ctx.strokeStyle = 'rgba(255,209,102,0.92)'
    ctx.lineWidth = 1.5
    ctx.stroke()
    x = nx
    y = ny
  }
  const tip = ctx.createRadialGradient(px(x), py(y), 0, px(x), py(y), 20)
  tip.addColorStop(0, 'rgba(255,255,255,0.95)')
  tip.addColorStop(0.22, 'rgba(120,235,255,0.75)')
  tip.addColorStop(1, 'rgba(77,208,225,0)')
  ctx.fillStyle = tip
  ctx.beginPath()
  ctx.arc(px(x), py(y), 20, 0, TAU)
  ctx.fill()
}

export function Fourier({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const { storyMode, enterFree, enterStory } = useStoryFreeMode('fourier')
  const [terms, setTerms] = useState(80)
  const [kind, setKind] = useState<Kind>('trex')
  const [playing, setPlaying] = useState(true)
  const [whyOpen, setWhyOpen] = useState(false)
  const [sketch, setSketch] = useState<Drawing | null>(null)
  const [drawing, setDrawing] = useState(false)
  const [errorPct, setErrorPct] = useState(0)

  const stateRef = useRef({ terms, kind, playing, phase: 5.2, lastNow: 0 })
  stateRef.current.terms = terms
  stateRef.current.kind = kind
  stateRef.current.playing = playing

  useEffect(() => {
    controls.completeOnboarding()
  }, [controls])

  // 当前谐波表
  const harmonics = useMemo(() => (isWave(kind) ? analyticHarmonics(kind, terms) : []), [kind, terms])
  const harmonicsRef = useRef(harmonics)
  harmonicsRef.current = harmonics

  // 画：用前 terms 个圆转一整圈，得到笔尖走过的线
  const picture = useMemo(() => {
    const source = kind === 'trex' ? TREX_DRAWING : kind === 'custom' ? sketch : null
    if (!source) return null
    const circles = source.circles.slice(0, terms)
    const path = new Float32Array((PATH_STEPS + 1) * 2)
    for (let i = 0; i <= PATH_STEPS; i++) {
      let [x, y] = source.centre
      for (const circle of circles) {
        const angle = (circle.freq * TAU * i) / PATH_STEPS + circle.phase
        x += circle.amp * Math.cos(angle)
        y += circle.amp * Math.sin(angle)
      }
      path[i * 2] = x
      path[i * 2 + 1] = y
    }
    return { centre: source.centre, circles, path }
  }, [kind, terms, sketch])
  const pictureRef = useRef(picture)
  pictureRef.current = picture

  // 目标波形采样（用于误差与绘制）
  const targetSamples = useMemo(() => {
    const out = new Float32Array(SAMPLE_COUNT)
    if (isWave(kind)) for (let i = 0; i < SAMPLE_COUNT; i++) out[i] = targetValue(kind, (i / SAMPLE_COUNT) * TAU)
    return out
  }, [kind])
  const targetRef = useRef(targetSamples)
  targetRef.current = targetSamples

  // 拟合误差：纯函数，随谐波/目标即时计算（不依赖动画帧）
  const computedError = useMemo(() => {
    if (harmonics.length === 0) return 0
    let se = 0
    let ss = 0
    for (let i = 0; i < SAMPLE_COUNT; i++) {
      const phase = (i / SAMPLE_COUNT) * Math.PI * 2
      let y = 0
      for (const hm of harmonics) y += hm.amp * Math.sin(hm.freq * phase + hm.phase)
      const diff = y - targetSamples[i]
      se += diff * diff
      ss += targetSamples[i] * targetSamples[i]
    }
    return ss > 1e-6 ? Math.sqrt(se / ss) * 100 : 0
  }, [harmonics, targetSamples])

  useEffect(() => {
    setErrorPct(computedError)
  }, [computedError])

  /** 手绘时手指走过的点，松手前先直接画出来。 */
  const strokeRef = useRef<Array<[number, number]>>([])

  // 主渲染循环
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')!
    let raf = 0

    const frame = (now: number) => {
      const st = stateRef.current
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const w = canvas.clientWidth
      const h = canvas.clientHeight
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr)
        canvas.height = Math.round(h * dpr)
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

      // 推进相位
      const dt = st.lastNow ? Math.min((now - st.lastNow) / 1000, 0.1) : 0
      st.lastNow = now
      if (st.playing) st.phase += dt * (isWave(st.kind) ? 0.9 : TAU / LOOP_SECONDS)
      const cyclePhase = st.phase % TAU

      // 背景
      ctx.fillStyle = '#05070f'
      ctx.fillRect(0, 0, w, h)
      const grad = ctx.createRadialGradient(w * 0.26, h * 0.48, 10, w * 0.26, h * 0.48, h * 0.75)
      grad.addColorStop(0, 'rgba(177,92,255,0.07)')
      grad.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = grad
      ctx.fillRect(0, 0, w, h)

      if (!isWave(st.kind)) {
        drawPicture(ctx, pictureFrame(w, h), pictureRef.current, cyclePhase, strokeRef.current)
        raf = requestAnimationFrame(frame)
        return
      }

      const mobile = w < 720
      // Phone story chapters keep their caption in the top band, so the circle chain sits lower and a little smaller.
      const cycX = mobile ? w * 0.5 : w * 0.23
      const cycY = mobile ? h * 0.4 : h * 0.46
      const baseR = mobile ? Math.min(w * 0.2, h * 0.09) : Math.min(w * 0.14, h * 0.16)
      const waveLeft = mobile ? w * 0.07 : w * 0.46
      const waveRight = w * 0.96
      const waveMidY = mobile ? h * 0.69 : h * 0.46 // 桌面端与圆链同一条水平基线
      const waveAmpPx = baseR // 振幅像素严格 1:1 —— 圆的高度就是波的高度
      const hs = harmonicsRef.current
      const target = targetRef.current

      // 级数合成值 f(phase)
      const synth = (phase: number) => {
        let y = 0
        for (const hm of hs) y += hm.amp * Math.sin(hm.freq * phase + hm.phase)
        return y
      }

      // 共享基线（圆与波的同一条水平参考线）
      ctx.strokeStyle = 'rgba(255,255,255,0.1)'
      ctx.setLineDash([3, 6])
      ctx.beginPath()
      ctx.moveTo(cycX - baseR * 1.9, cycY)
      ctx.lineTo(waveRight, waveMidY)
      ctx.stroke()
      ctx.setLineDash([])

      // ===== 左：圆链（y 取数学向上，末端高度 = 合成值 × baseR） =====
      let cx = cycX
      let cy = cycY
      ctx.lineWidth = 1
      for (let i = 0; i < hs.length; i++) {
        const hm = hs[i]
        const r = hm.amp * baseR
        const angle = hm.freq * cyclePhase + hm.phase
        const nx = cx + r * Math.cos(angle)
        const ny = cy - r * Math.sin(angle)
        // 圆
        ctx.beginPath()
        ctx.strokeStyle = `rgba(177,92,255,${i === 0 ? 0.55 : 0.28})`
        ctx.arc(cx, cy, Math.abs(r), 0, TAU)
        ctx.stroke()
        // 半径臂
        ctx.beginPath()
        ctx.strokeStyle = i === hs.length - 1 ? YELLOW : 'rgba(255,255,255,0.5)'
        ctx.lineWidth = i === hs.length - 1 ? 1.8 : 1
        ctx.moveTo(cx, cy)
        ctx.lineTo(nx, ny)
        ctx.stroke()
        ctx.lineWidth = 1
        cx = nx
        cy = ny
      }
      // 末端光点
      ctx.beginPath()
      ctx.fillStyle = CYAN
      ctx.shadowColor = CYAN
      ctx.shadowBlur = 12
      ctx.arc(cx, cy, 4.5, 0, Math.PI * 2)
      ctx.fill()
      ctx.shadowBlur = 0

      // ===== 右：波形展开（前沿与圆链末端严格同高） =====
      const waveWidth = waveRight - waveLeft
      const frontX = waveLeft + waveWidth * 0.72
      const WINDOW = TAU * 1.4
      const pxPerRad = waveWidth / WINDOW

      // 目标波形（灰白虚线，全周期参考）
      {
        ctx.beginPath()
        ctx.strokeStyle = 'rgba(255,255,255,0.18)'
        ctx.setLineDash([4, 5])
        for (let i = 0; i <= SAMPLE_COUNT; i++) {
          const idx = i % SAMPLE_COUNT
          const px = waveLeft + (i / SAMPLE_COUNT) * waveWidth
          const py = waveMidY - target[idx] * waveAmpPx
          if (i === 0) ctx.moveTo(px, py)
          else ctx.lineTo(px, py)
        }
        ctx.stroke()
        ctx.setLineDash([])
      }

      // 当前波形的可见窗口（亮青，随相位持续向左流动）。
      // 每帧都按最新谐波重算，避免参数变化后把旧轨迹叠在新波形上。
      if (hs.length > 0) {
        ctx.beginPath()
        ctx.strokeStyle = CYAN
        ctx.lineWidth = 2.4
        ctx.shadowColor = 'rgba(77,208,225,0.65)'
        ctx.shadowBlur = 8
        const visibleSamples = Math.max(SAMPLE_COUNT, Math.ceil(frontX - waveLeft))
        for (let i = 0; i <= visibleSamples; i++) {
          const px = waveLeft + (i / visibleSamples) * (frontX - waveLeft)
          const phase = cyclePhase - (frontX - px) / pxPerRad
          const py = waveMidY - synth(phase) * waveAmpPx
          if (i === 0) ctx.moveTo(px, py)
          else ctx.lineTo(px, py)
        }
        ctx.stroke()
        ctx.shadowBlur = 0
        ctx.lineWidth = 1
      }

      // 水平连接线：圆链末端 → 波前沿（辅助参考线，两端实、中间淡出，避免误读为数据）
      if (hs.length > 0) {
        const fade = ctx.createLinearGradient(cx, 0, frontX, 0)
        fade.addColorStop(0, 'rgba(77,208,225,0.85)')
        fade.addColorStop(0.25, 'rgba(77,208,225,0.18)')
        fade.addColorStop(0.75, 'rgba(77,208,225,0.18)')
        fade.addColorStop(1, 'rgba(77,208,225,0.85)')
        ctx.strokeStyle = fade
        ctx.lineWidth = 1.2
        ctx.beginPath()
        ctx.moveTo(cx, cy)
        ctx.lineTo(frontX, cy)
        ctx.stroke()
        ctx.lineWidth = 1
        // 前沿光点（与末端同高）
        ctx.beginPath()
        ctx.fillStyle = CYAN
        ctx.shadowColor = CYAN
        ctx.shadowBlur = 12
        ctx.arc(frontX, cy, 4.5, 0, Math.PI * 2)
        ctx.fill()
        ctx.shadowBlur = 0
      }

      // 吉布斯过冲标注（有跳变且项数较高时）
      const isDiscontinuous = st.kind === 'square' || st.kind === 'sawtooth'
      if (isDiscontinuous && st.terms >= 8) {
        // The first overshoot peaks π/2N past a jump for the square wave, π/(N+1) before it for the sawtooth.
        const near = Math.PI / (2 * st.terms)
        const peaks = st.kind === 'square' ? [near, Math.PI - near] : [Math.PI - Math.PI / (st.terms + 1)]
        ctx.fillStyle = RED
        ctx.font = '12px sans-serif'
        for (const peak of peaks) {
          const px = waveLeft + (peak / (Math.PI * 2)) * waveWidth
          const over = waveMidY - 1.18 * waveAmpPx
          ctx.beginPath()
          ctx.arc(px, over, 3, 0, Math.PI * 2)
          ctx.fill()
        }
        const labelPx = waveLeft + 0.04 * waveWidth
        ctx.fillText(tx('吉布斯过冲 ≈9%（再多项也不会消失）'), labelPx, waveMidY - 1.18 * waveAmpPx - 9)
      }

      // 高度标注：两侧同一条基线的含义
      ctx.fillStyle = 'rgba(255,255,255,0.4)'
      ctx.font = '12px sans-serif'
      // The readings stand at the left edge, so the note stands under the middle of the circle.
      if (!mobile) ctx.textAlign = 'center'
      ctx.fillText(tx('圆链末端的高度'), mobile ? cycX - baseR * 1.6 : cycX, cycY + baseR * (mobile ? 1.45 : 1.75) + 16)
      ctx.textAlign = 'left'
      ctx.fillText(tx('= 波形前沿的高度'), waveLeft + 10, waveMidY + (mobile ? 90 : baseR * 1.75 + 16))

      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // 手绘：一笔画完，松手就拆成圆
  const onDrawStart = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current
    if (kind !== 'custom' || !canvas || e.button !== 0) return
    const rect = canvas.getBoundingClientRect()
    const frame = pictureFrame(rect.width, rect.height)
    const put = (event: { clientX: number; clientY: number }) => {
      strokeRef.current.push([(event.clientX - rect.left - frame.x) / frame.scale, (frame.y - (event.clientY - rect.top)) / frame.scale])
    }
    controls.registerInteraction()
    setDrawing(true)
    setSketch(null)
    strokeRef.current = []
    put(e)
    const up = () => {
      window.removeEventListener('pointermove', put)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
      if (strokeRef.current.length > 8) {
        setSketch(drawingFromStroke(strokeRef.current))
        stateRef.current.phase = 0
      }
      strokeRef.current = []
      setDrawing(false)
    }
    window.addEventListener('pointermove', put)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
  }

  const waveButtons: Array<{ id: Kind; label: string }> = [
    { id: 'trex', label: '霸王龙' },
    { id: 'custom', label: '手绘' },
    { id: 'square', label: '方波' },
    { id: 'sawtooth', label: '锯齿' },
    { id: 'triangle', label: '三角' },
  ]

  const growTimer = useRef(0)
  /** 圆从少到多，一档一档加回去。 */
  const growCircles = (stops: ReadonlyArray<number>) => {
    window.clearInterval(growTimer.current)
    let at = 0
    setTerms(stops[0])
    growTimer.current = window.setInterval(() => {
      at += 1
      setTerms(stops[at])
      if (at >= stops.length - 1) window.clearInterval(growTimer.current)
    }, 1100)
  }
  const show = (next: Kind) => {
    window.clearInterval(growTimer.current)
    setKind(next)
    setTerms(count => (isWave(next) ? (isWave(kind) ? count : 12) : isWave(kind) ? 80 : count))
  }
  const growTerms = (from: number, to: number) => {
    window.clearInterval(growTimer.current)
    setTerms(from)
    let next = from
    if (to > from) growTimer.current = window.setInterval(() => {
      next += 1
      setTerms(next)
      if (next >= to) window.clearInterval(growTimer.current)
    }, 420)
  }
  useEffect(() => () => window.clearInterval(growTimer.current), [])

  const guideSteps: Array<GuideStep> = [
    {
      title: '一串圆圈，画出一只霸王龙',
      body: '每个圆都匀速转，一个架在另一个的边上。笔尖在最后那个圆上，转完一圈，就画完一只。',
      action: () => {
        window.clearInterval(growTimer.current)
        setKind('trex')
        setTerms(80)
        setPlaying(true)
      },
    },
    {
      title: '只剩 3 个圆呢？',
      body: '只是一团弯线。圆一批批加回去：大圆定身子，小圆修出嘴和爪子。',
      action: () => {
        setKind('trex')
        growCircles([3, 5, 8, 12, 20, 35, 80])
      },
    },
    {
      title: '拉开来看，就是一条波',
      body: '只看笔尖的高低，再往右拉开，就成了波。圆加到 12 个，方波的平顶和棱角就出来了。MP3 和 JPEG 压缩，用的就是它的近亲。',
      action: () => {
        setKind('square')
        growTerms(1, 12)
      },
    },
    {
      title: '有个小尖，怎么也磨不掉',
      body: '圆加到 24 个，跳变的地方还是会冲过头，大约 9%。再加多少圆它都在，这叫吉布斯现象。',
      action: () => {
        growTerms(24, 24)
        setKind('square')
      },
    },
  ]

  return (
    <div className={`oss-experience fourier-experience${storyMode ? ' is-story' : ' is-free'}`}>
      <canvas
        ref={canvasRef}
        className="fourier-canvas"
        style={{ touchAction: kind === 'custom' ? 'none' : 'pan-y', cursor: kind === 'custom' ? 'crosshair' : 'default' }}
        onPointerDown={onDrawStart}
      />

      {!storyMode && <WorldTitle
        title={tx('一串旋转的圆，能画出任何曲线？')}
        text={tx('每个圆都匀速转，一个架在另一个的边上。笔尖能画出恐龙、方波，还有你随手画的一笔。')}
      >
        <Action icon={Question} onClick={() => setWhyOpen(true)}>{tx('为什么')}</Action>
      </WorldTitle>}

      <Readout
        rows={[[tx('圆的个数'), terms], isWave(kind) && [tx('拟合误差'), `${errorPct.toFixed(1)}%`]]}
        note={isWave(kind) && errorPct > 0 && errorPct < 5 && tx('误差低于 5%，肉眼几乎分不出差别')}
      />

      {kind === 'custom' && !sketch && !drawing && (
        <div className="fourier-draw-hint" data-experience-overlay="true">
          <PencilLine weight="bold" />
          <span>{tx('按住拖动，一笔画个东西')}</span>
        </div>
      )}

      {!storyMode && (
        <Freebar
          className="fourier-freebar"
          mainClassName="fourier-freebar-main"
          ariaLabel={tx('参数')}
          primaryControlBudget={5}
          secondaryDefault="auto"
          secondary={(
            <div className="fourier-tray">
              <div className="fourier-chip-rail experience-freebar-chips" role="group" aria-label={tx('次级工具')}>
                <button
                  type="button"
                  className="experience-freebar-reset"
                  aria-label={tx('重置')}
                  onClick={() => {
                    controls.registerInteraction()
                    window.clearInterval(growTimer.current)
                    setTerms(80)
                    setKind('trex')
                    setSketch(null)
                    setPlaying(true)
                  }}
                >
                  <ArrowCounterClockwise weight="bold" aria-hidden="true" />
                  <span>{tx('重置')}</span>
                </button>
                <button
                  type="button"
                  className="experience-freebar-story"
                  onClick={() => {
                    controls.registerInteraction()
                    enterStory()
                    replayGuide('fourier')
                  }}
                  aria-label={tx('重播故事')}
                >
                  <FilmStrip weight="fill" aria-hidden="true" />
                  <span>{tx('故事')}</span>
                </button>
              </div>
              <div className="experience-freebar-field fourier-param-terms">
                <div>
                  <span>{tx('圆的个数')}</span>
                  <strong>{tx(terms)}</strong>
                </div>
                <input
                  type="range"
                  min={1}
                  max={isWave(kind) ? MAX_TERMS : MAX_CIRCLES}
                  step={1}
                  value={terms}
                  onChange={(e) => {
                    controls.registerInteraction()
                    window.clearInterval(growTimer.current)
                    setTerms(Number(e.target.value))
                  }}
                  aria-label={tx('圆的个数')}
                />
              </div>
            </div>
          )}
        >
          <button
            type="button"
            className="experience-freebar-play"
            data-playing={playing ? 'true' : 'false'}
            onClick={() => setPlaying((p) => !p)}
            aria-label={tx(playing ? '暂停' : '播放')}
          >
            {playing ? <Pause weight="fill" aria-hidden="true" /> : <Play weight="fill" aria-hidden="true" />}
          </button>

          <div className="fourier-waves experience-freebar-chips experience-freebar-seg" role="group" aria-label={tx('波形')}>
            {waveButtons.map((b) => (
              <button
                key={b.id}
                type="button"
                className={b.id === kind ? 'is-active' : undefined}
                onClick={() => {
                  controls.registerInteraction()
                  show(b.id)
                  if (b.id === 'custom') setSketch(null)
                }}
              >
                {tx(b.label)}
              </button>
            ))}
          </div>
        </Freebar>
      )}

      {whyOpen && (
        <Explain title={tx("圆为什么会画画？")} closeLabel={tx('关闭')} onClose={() => setWhyOpen(false)}>
          <p>
            {tx("一个匀速转动的圆，它的末端在纵轴上的投影就是正弦波。把第 2 个圆架在第 1 个圆的末端、转速加倍， 第 3 个再架上去、转速 3 倍……末端点的轨迹就是一串正弦波的叠加：")}<strong> f(x) ≈ Σ Aₖ·sin(kx + φₖ)</strong>。
          </p>
          <p>
            {tx("傅里叶在 1822 年指出：")}<strong>{tx("任何周期曲线都能唯一分解成这样的正弦分量")}</strong>（
            <strong>{tx("紫色圆")}</strong>{tx("），每个分量的频率是基波的整数倍，幅度 Aₖ 由曲线形状决定。 方波只含奇次谐波、幅度按 1/k 衰减——所以前几个圆就搭出了轮廓，后面的圆只负责修棱角。")}</p>
          <p>
            {tx("项数再多，跳变处仍会出现约 9% 的过冲（")}<strong>{tx("吉布斯现象")}</strong>{tx("）： 它不会消失，只会被挤到越来越窄的区间里。这不是画错了，而是无穷级数在不连续点的本性。")}</p>
          <small>{tx("假设：周期信号满足 Dirichlet 条件；手绘的一笔首尾相连，取 512 个点做变换。吉布斯过冲幅度约为跳变量的 8.95%。")}</small>
        </Explain>
      )}

      <GuideTour
        worldId="fourier"
        steps={guideSteps}
        defaultOpen={storyMode}
        placement="stage"
        stagePlan={[
          { position: 'top-left', mobilePosition: 'top-center', motion: 'rise', width: 'normal', treatment: 'editorial', cue: 'right' },
          { position: 'bottom-left', mobilePosition: 'top-center', motion: 'drift-right', width: 'normal', treatment: 'caption', cue: 'right' },
          { position: 'top-right', mobilePosition: 'top-center', motion: 'fade', width: 'normal', treatment: 'annotation', cue: 'left' },
          { position: 'bottom-right', mobilePosition: 'top-center', motion: 'scale', width: 'wide', treatment: 'monumental', cue: 'up' },
        ]}
        onExit={() => {
          show('trex')
          setTerms(80)
          enterFree()
        }}
      />
      {!storyMode && (
        <GhostHint worldId="fourier" gesture={{ type: 'scrub', target: '.fourier-param-terms input', label: '加减圆的个数' }} />
      )}
    </div>
  )
}
