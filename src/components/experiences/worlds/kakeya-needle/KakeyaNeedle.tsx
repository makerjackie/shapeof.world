import './styles/KakeyaNeedle.css'

import { haptic } from '~/lib/app-bridge'
import { useWorldSounds } from '~/lib/use-world-sounds'
import { recordings } from './recordings'
import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import { ArrowsClockwise, HandGrabbing, Info, Scissors, Triangle } from '@phosphor-icons/react'

import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareableState, useShareCapture } from '~/components/experiences/useShareableState'
import { StepBar, Tool, Tools, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { Explain } from '~/components/experiences/world-ui'
import { useI18n } from '~/i18n'
import { useExperienceI18n } from '~/i18n/experience'
import { readOption } from '~/lib/share-state'
import { worldPrefersReducedMotion } from '~/lib/world-motion'

import { alongTheCurve, Chart, corners, curveAt, HEAPS, onTheSpot, pullInSteps, strips, STRIP_TENTHS, type Pose, type Vec } from './needle'
import { fallSnow, sweptCorners, type Camera } from './snow'

/* ============================================================
   Turning a long pole end for end in fresh snow, and clearing as little of it as possible.
   The visitor moves the pole; the page then shows two better ways.
   ============================================================ */

const WORLD_ID = 'kakeya-needle'
const STEPS = ['snow', 'try', 'curve', 'strips', 'finer'] as const
type StepId = (typeof STEPS)[number]
type Chapter = 'try' | 'curve' | 'strips'

const HALF_WIDTH = 0.0165
/** Seconds: one half turn, the wait before the snow comes back, new snow filling everything in. */
const TURN = 7, WAIT = 3.4, SNOWFALL = 1.6
/** Strips step: seconds for one round of cutting and sliding, and how many times each heap is cut. */
const ROUND = 1.25
const CUTS = { strips: 6, finer: 10 } as const
const TICK = 1 / 60

const ease = (t: number) => t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t)

/** Leaves the words their corner on a wide page, and the top of an upright one. */
function cameraFor(width: number, height: number, step: StepId): Camera {
  const upright = width / height < 0.9, low = height < 510
  // One scale for every step, so that the shapes can be compared: the curve is widest, the strips highest.
  const free = upright
    ? { left: 14, right: width - 14, top: height * (height < 700 ? 0.37 : 0.3), bottom: height - 118 }
    : low ? { left: width * 0.34, right: width - 14, top: 48, bottom: height - 50 }
      : { left: width * 0.34, right: width - 40, top: 74, bottom: height - 122 }
  const scale = Math.min((free.right - free.left) / 1.36, (free.bottom - free.top) / 1.28)
  const x = 0, y = step === 'curve' ? 0.18 : step === 'strips' || step === 'finer' ? 0.04 : 0
  return {
    scale,
    x: x - ((free.left + free.right) / 2 - width / 2) / scale,
    y: y + ((free.top + free.bottom) / 2 - height / 2) / scale,
  }
}

/** The strips of all heaps, part of the way from one round of cutting to the next. */
function heapCorners(cuts: number, part: number): Float32Array {
  const now = strips(cuts), before = cuts > 0 ? strips(cuts - 1) : now, out = new Float32Array(now.length * HEAPS * 6)
  let at = 0
  for (let heap = 0; heap < HEAPS; heap++) now.forEach((strip, i) => {
    // Each strip starts where the strip it was cut from lay.
    const old = cuts > 0 ? before[i >> 1] : strip
    const move = cuts > 0 ? (old.tip - strip.tip) * (1 - part) : 0
    for (const { x, y } of corners({ low: strip.low + move, high: strip.high + move, tip: strip.tip + move }, heap)) { out[at++] = x; out[at++] = y }
  })
  return out
}

const outline = (points: Vec[], half: number) => new Float32Array(points.flatMap((p, i) => {
  const q = points[(i + 1) % points.length], d = Math.hypot(q.x - p.x, q.y - p.y) || 1, nx = (-(q.y - p.y) / d) * half, ny = ((q.x - p.x) / d) * half
  return [p.x + nx, p.y + ny, p.x - nx, p.y - ny, q.x - nx, q.y - ny, p.x + nx, p.y + ny, q.x - nx, q.y - ny, q.x + nx, q.y + ny]
}))
const CURVE = Array.from({ length: 180 }, (_, i) => curveAt((i / 180) * Math.PI * 2))
const RING = Array.from({ length: 120 }, (_, i) => ({ x: Math.cos((i / 120) * Math.PI * 2) / 2, y: Math.sin((i / 120) * Math.PI * 2) / 2 }))

export function KakeyaNeedle({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n()
  const { locale } = useI18n()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const incoming = useIncomingShareState()
  const [step, setStep] = useState<StepId>(() => readOption(incoming, 'step', STEPS, 'snow'))
  /** Snow cleared so far, in tenths of the full circle. */
  const [tenths, setTenths] = useState(0)
  /** At the hands-on step: the snow it took, once the pole has been turned end for end. */
  const [result, setResult] = useState<{ tenths: number; shown: boolean } | null>(null)
  const [why, setWhy] = useState(false)
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading')
  const orders = useRef<Array<StepId | 'show'>>([])
  const stepRef = useRef(step)
  const redraw = useRef<(() => void) | null>(null)

  const sounds = useWorldSounds(recordings)
  useEffect(() => { controls.completeOnboarding() }, [controls])
  useShareableState({ state: { step } })
  useShareCapture(useCallback(() => {
    redraw.current?.()
    return redraw.current ? canvasRef.current?.toDataURL('image/jpeg', 0.92) ?? null : null
  }, []))

  const go = useCallback((next: StepId) => {
    stepRef.current = next
    setStep(next)
    setResult(null)
    setWhy(false)
    orders.current.push(next)
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const snow = fallSnow(canvas)
    if (!snow) { setStatus('failed'); return }

    let width = 0, height = 0, ratio = 1, camera = cameraFor(1, 1, 'snow'), raf = 0, last = performance.now(), clock = 0
    let pose: Pose = onTheSpot(0)
    let there = 1, fresh = 0
    /** Seconds into this step, or into the current round of a turn that repeats. */
    let t = 0
    let demo = false, done = false, turned = 0, drawnCuts = -9, said = -1
    const chart = new Chart()
    /** Everything cleared since the last snowfall, to draw again when the page changes size. */
    let track: number[] = []
    const hand = { id: -1, grip: 0 }

    const say = (value: number) => { const next = Math.round(value * 10) / 10; if (next !== said) { said = next; setTenths(next) } }

    function measure() {
      const w = Math.max(1, canvas!.clientWidth), h = Math.max(1, canvas!.clientHeight), dpr = Math.min(window.devicePixelRatio || 1, 2)
      if (w === width && h === height && dpr === ratio) return false
      width = w; height = h; ratio = dpr
      return true
    }
    function look() {
      camera = cameraFor(width, height, stepRef.current)
      snow!.look(width, height, ratio, camera)
      repaint()
    }
    function repaint() {
      snow!.smooth()
      drawnCuts = -9
      if (stepRef.current === 'curve') snow!.clear(outline(CURVE, 0.006), true)
      if (stepRef.current === 'try' || stepRef.current === 'snow') snow!.clear(outline(RING, 0.006), true)
      snow!.clear(new Float32Array(track))
    }
    function wipe() {
      track = []
      chart.clear()
      repaint()
      say(0)
    }
    function to(next: Pose, count = true) {
      const cut = sweptCorners(pose, next, HALF_WIDTH)
      if (count) chart.sweep(pose, next)
      track.push(...cut)
      snow!.clear(new Float32Array(cut))
      pose = next
    }

    function begin(at: StepId) {
      t = 0; fresh = 0; there = 1; demo = false; done = false; turned = 0
      hand.id = -1
      pose = at === 'curve' ? alongTheCurve(0) : onTheSpot(0)
      look()
      wipe()
      if (at === 'strips' || at === 'finer') there = 0
      else { to(pose); say(0) }
      // Without motion the finished picture is there at once.
      if (worldPrefersReducedMotion()) {
        if (at === 'snow' || at === 'curve') { turn(at === 'curve' ? alongTheCurve : onTheSpot, 1); t = TURN }
        if (at === 'strips' || at === 'finer') t = 60
      }
    }

    /** Take the pole along a way of turning, up to `u`, in steps the chart can follow. */
    let reached = 0
    function turn(way: (u: number) => Pose, u: number) {
      if (reached > u) reached = 0
      while (reached < u - 1e-9) {
        reached = Math.min(u, reached + 1 / 260)
        to(way(reached))
      }
    }

    function flow(dt: number) {
      const at = stepRef.current
      t += dt
      if (at === 'snow' || at === 'curve') {
        const way = at === 'curve' ? alongTheCurve : onTheSpot
        if (t <= TURN) { turn(way, ease(t / TURN) * 0.35 + Math.min(1, t / TURN) * 0.65); say(chart.tenths) }
        else if (reached < 1) turn(way, 1)
        else if (t > TURN + WAIT && !worldPrefersReducedMotion()) {
          fresh = Math.min(1, (t - TURN - WAIT) / SNOWFALL)
          if (fresh === 1) { fresh = 0; t = 0; reached = 0; pose = way(0); wipe(); to(pose) }
        }
      } else if (at === 'try') {
        if (demo) {
          turn(onTheSpot, ease(t / TURN) * 0.35 + Math.min(1, t / TURN) * 0.65)
          say(chart.tenths)
          if (t >= TURN) { demo = false; done = true; say(10); setResult({ tenths: 10, shown: true }) }
        }
      } else pile(at)
    }

    /** Cut each triangle in two, slide, cut again; then show the pole finding its way through. */
    function pile(at: 'strips' | 'finer') {
      const first = at === 'finer' ? CUTS.strips : 0, final = CUTS[at], start = at === 'finer' ? 0.6 : 1.2
      const rounds = Math.min(final - first, Math.max(0, (t - start) / ROUND)), whole = Math.floor(rounds), part = ease((rounds - whole) / 0.8)
      const cuts = Math.min(final, first + whole + (rounds > whole ? 1 : 0)), stage = rounds === final - first ? final : cuts - 1 + part
      if (stage !== drawnCuts) {
        snow!.smooth(0.1 + 0.5 * Math.exp(-Math.max(0, stage) / 3))
        snow!.clear(heapCorners(cuts, rounds > whole ? part : 1))
        drawnCuts = stage
        const before = STRIP_TENTHS[Math.max(0, cuts - 1)], now = STRIP_TENTHS[cuts]
        say(rounds > whole ? before + (now - before) * part : now)
      }
      // One strip after another: in along its length, a slight turn, and out again.
      const after = t - start - (final - first) * ROUND - 0.5
      if (after < 0 || worldPrefersReducedMotion()) { there = 0; return }
      const LAP = 1.15, SHOWN = 6, lap = Math.floor(after / LAP), share = after / LAP - lap
      const heap = Math.floor(lap / SHOWN) % HEAPS, list = strips(4), strip = list[Math.min(list.length - 1, Math.round(((lap % SHOWN) + 0.5) / SHOWN * list.length))]
      const fine = strips(final), index = Math.min(fine.length - 1, Math.round(((strip.low + strip.high) / 2 - strip.tip) / (2 / Math.sqrt(3)) * fine.length + fine.length / 2))
      const [low, high, tip] = corners(fine[Math.max(0, index)], heap), foot = { x: (low.x + high.x) / 2, y: (low.y + high.y) / 2 }
      const a = Math.atan2(tip.y - foot.y, tip.x - foot.x)
      const slide = share < 0.3 ? 1 - ease(share / 0.3) : share > 0.72 ? -ease((share - 0.72) / 0.28) : 0
      const away = (width / 2 + height / 2) / camera.scale + 1.4
      const lean = (ease((share - 0.3) / 0.42) - 0.5) * 0.02
      there = 1
      pose = { x: tip.x - Math.cos(a) * (0.5 + slide * away), y: tip.y - Math.sin(a) * (0.5 + slide * away), a: a + lean }
    }

    const draw = () => snow!.draw(pose, there, ease(fresh), clock)
    redraw.current = draw

    function frame(now: number) {
      raf = requestAnimationFrame(frame)
      const dt = Math.min(Math.max(now - last, 0) / 1000, 1 / 20)
      last = now
      clock += dt
      if (measure()) {
        const first = width && status !== 'ready' && reached === 0 && track.length === 0
        if (first) {
          begin(stepRef.current)
          // On arrival the pole is already on its way round.
          if (stepRef.current === 'snow' && !worldPrefersReducedMotion()) for (let s = 0; s < 2.6; s += TICK) flow(TICK)
        } else look()
      }
      while (orders.current.length) {
        const order = orders.current.shift()!
        reached = 0
        // Asked again before the turn is over: finish it, so that pressing Next in a hurry still moves on.
        if (order === 'show' && demo) t = TURN
        else if (order === 'show') { begin('try'); demo = true } else begin(order)
      }
      flow(dt)
      draw()
      if (canvas!.dataset.ready !== 'yes') { canvas!.dataset.ready = 'yes'; setStatus('ready') }
    }

    const spotOf = (event: PointerEvent): Vec => {
      const box = canvas.getBoundingClientRect()
      return { x: camera.x + (event.clientX - box.left - width / 2) / camera.scale, y: camera.y - (event.clientY - box.top - height / 2) / camera.scale }
    }
    let before: Vec = { x: 0, y: 0 }
    function down(event: PointerEvent) {
      if (stepRef.current !== 'try' || hand.id !== -1) return
      const spot = spotOf(event), dx = spot.x - pose.x, dy = spot.y - pose.y, c = Math.cos(pose.a), s = Math.sin(pose.a)
      const along = Math.max(-0.5, Math.min(0.5, dx * c + dy * s)), off = Math.hypot(dx - c * along, dy - s * along)
      // A thumb is wide: 30 px on either side of the wood counts.
      if (off * camera.scale > 30) return
      if (demo || done) { reached = 0; const kept = done && !demo ? pose : onTheSpot(0); begin('try'); pose = kept; wipe(); to(pose); say(0); setResult(null) }
      haptic('tick', .42)
      sounds.play('snow', .94)
      hand.id = event.pointerId
      hand.grip = along
      before = spot
      canvas!.setPointerCapture?.(event.pointerId)
      canvas!.dataset.held = 'yes'
    }
    function move(event: PointerEvent) {
      if (event.pointerId !== hand.id) return
      const spot = spotOf(event)
      for (const next of pullInSteps(pose, hand.grip, spot.x - before.x, spot.y - before.y)) {
        turned += next.a - pose.a
        to(next)
        if (!done && Math.abs(turned) >= Math.PI - 0.06) {
          haptic('tap', .55)
          sounds.play('tip', .9)
          done = true
          setResult({ tenths: Math.round(chart.tenths * 10) / 10, shown: false })
        }
      }
      before = spot
      say(chart.tenths)
    }
    const up = (event: PointerEvent) => { if (event.pointerId === hand.id) { hand.id = -1; delete canvas!.dataset.held } }
    canvas.addEventListener('pointerdown', down)
    canvas.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up, true)
    window.addEventListener('pointercancel', up, true)
    raf = requestAnimationFrame(frame)
    return () => {
      redraw.current = null
      cancelAnimationFrame(raf)
      canvas.removeEventListener('pointerdown', down)
      canvas.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up, true)
      window.removeEventListener('pointercancel', up, true)
    }
  // The scene keeps its own state; it is built once.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sounds])

  const words: Record<StepId, { chapter: Chapter; title: string; text: string }> = {
    snow: { chapter: 'try', title: tx('一根长杆掉个头'), text: tx('原地转半圈，要扫掉一整圈雪。能不能少扫一点？') },
    try: result
      ? result.shown
        ? { chapter: 'try', title: tx('原地转半圈，十成'), text: tx('红头到了另一边，扫掉一整圈雪。后面就拿它比，算十成。你也可以自己拖着试。') }
        : { chapter: 'try', title: tx('掉过头了'), text: result.tenths < 9.9 ? tx('比原地转半圈省雪。还能更少吗？') : tx('比原地转半圈还费雪。换个走法试试。') }
      : { chapter: 'try', title: tx('你来掉个头'), text: tx('捏住杆子的一头拖，让红头转到另一边。地上画的那一圈雪，算十成。') },
    curve: { chapter: 'curve', title: tx('边转边滑，省一半'), text: tx('两头贴着三条弯边走，杆子一样掉了头，只扫掉五成。一百年前，有人猜这就是最少的了。') },
    strips: { chapter: 'strips', title: tx('切成细条，叠起来'), text: tx('三块三角形，各够杆子转一段。切成细条叠到一起，要转的方向一个没少，占的地却小了。每块切到 64 条，就比弯边还省。') },
    finer: { chapter: 'strips', title: tx('再切细，还能更少'), text: tx('每块切到 1024 条，还剩 3.3 成。宽的那几块也切过了，是细条的根叠在一起。接着切，要多小就能多小，只是永远到不了零。') },
  }
  const titles: Record<StepId, string> = {
    snow: tx('一根长杆掉个头'), try: tx('你来掉个头'), curve: tx('边转边滑，省一半'), strips: tx('切成细条，叠起来'), finer: tx('再切细，还能更少'),
  }
  const steps: Step<Chapter>[] = STEPS.map(id => ({
    id, chapter: words[id].chapter, title: titles[id], enter: () => go(id), seconds: id === 'strips' ? 16 : 11,
    ...(id === 'try' ? { show: () => { setResult(null); orders.current.push('show') } } : {}),
  }))
  const swept = result && !result.shown && step === 'try' ? result.tenths : tenths
  const amount = locale === 'en' ? `${Math.round(swept * 10)}%` : `${swept.toFixed(1)} ${tx('成')}`

  return (
    <WorldStage id={WORLD_ID} label={tx('一根长杆掉个头')} controls={controls} shade="none">
      <div className={`kn-snow${status === 'ready' ? ' is-ready' : ''}`} data-step={step}>
        <canvas ref={canvasRef} className="kn-canvas"
          aria-label={tx('从上往下看一块雪地，雪上有一根长杆。拖动杆子，它扫过的地方雪被推开，露出地面。')} />
      </div>
      {status === 'failed' && <p className="kn-fallback" role="note">{tx('这台设备画不出这片雪地，需要 WebGL 2。')}</p>}

      <WorldTitle key={step + (result ? 'done' : '')} opening={step === 'snow'} title={words[step].title} text={words[step].text}
        more={step !== 'snow' && status !== 'failed' ? (
          <div className="kn-swept" role="status" aria-label={`${tx('扫掉的雪')} ${amount}`}>
            <span aria-hidden="true">{Array.from({ length: 10 }, (_, i) => <i key={i} style={{ '--gone': Math.max(0, Math.min(1, swept - i)) } as CSSProperties} />)}</span>
            <b>{amount}</b><small>{tx('扫掉的雪')}</small>
          </div>
        ) : undefined} />

      <Tools>
        <Tool icon={Info} label={tx('这是怎么做到的')} pressed={why} onClick={() => setWhy(true)} />
        <Tool icon={ArrowsClockwise} label={tx('再下一场雪')} onClick={() => go(step)} />
      </Tools>

      <StepBar world={WORLD_ID} label={tx('选择走法')} steps={steps} now={step} shown={!!result} chapters={[
        { id: 'try', label: tx('自己试'), icon: HandGrabbing },
        { id: 'curve', label: tx('贴着弯边'), icon: Triangle },
        { id: 'strips', label: tx('切成细条'), icon: Scissors },
      ]} />

      {why && (
        <Explain title={tx('杆子怎么在细条之间走')} closeLabel={tx('关闭')} onClose={() => setWhy(false)}>
          <p>{tx('在一条细条里，杆子能转一点点。要换到下一条，就顺着自己滑出去很远，微微拐一下，再滑回来。顺着滑不扫雪，滑得越远，要拐的角度越小，多扫的雪也就越少，想多小都行。所以画面上只算细条占的地。')}</p>
          <p>{tx('这里把杆子当成没有宽度的线。真的木杆有粗细，做不到这么省。')}</p>
          <p>{tx('1917 年，挂谷宗一提出了这个问题。1928 年，贝西科维奇发表了答案：要多小就能多小。')}</p>
          <p>{tx('换到三维空间，这类形状能有多“薄”，直到 2025 年才由王虹和约书亚·扎尔给出证明。')}</p>
          <small>
            <a href="https://doi.org/10.1007/BF01171101" target="_blank" rel="noreferrer">Besicovitch 1928</a>{' · '}
            <a href="https://arxiv.org/abs/2502.17655" target="_blank" rel="noreferrer">Wang & Zahl 2025</a>
          </small>
        </Explain>
      )}
    </WorldStage>
  )
}
