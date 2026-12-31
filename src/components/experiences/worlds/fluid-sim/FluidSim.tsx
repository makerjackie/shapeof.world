import { haptic } from '~/lib/app-bridge'
import { useWorldSounds } from '~/lib/use-world-sounds'
import { recordings } from './recordings'
import './styles/FluidSim.css'

import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowClockwise, ArrowRight, ArrowsClockwise, Coffee, Drop, HandPointing, Info } from '@phosphor-icons/react'

import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareableState, useShareCapture } from '~/components/experiences/useShareableState'
import { Action, StepBar, Tool, Tools, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { Explain } from '~/components/experiences/world-ui'
import { useExperienceI18n } from '~/i18n/experience'
import { readOption } from '~/lib/share-state'
import { worldPrefersReducedMotion } from '~/lib/world-motion'

import { COFFEE, HONEY, inCup, LAYOUTS, strokeAt, viewOf, type Shot, type Spot, type Stroke, type View } from './cup-model'
import { fillCup, makeKit, openCanvas } from './fluid'
import { layTable, type Spoon } from './table'

/* ============================================================
   A cup of coffee and a cup of honey on a breakfast table, seen from above.
   The same spoon stroke goes through both; only the liquid differs.
   ============================================================ */

const WORLD_ID = 'fluid-sim'
const STEPS = ['table', 'push', 'honey', 'stir'] as const
type StepId = (typeof STEPS)[number]
type Chapter = 'look' | 'push' | 'honey' | 'stir'

/** How hard a stir spins the whole cup up, rad/s per second. */
const STIR_SPIN = 2.6
/** How much harder than a finger the demo strokes push. */
const GAIN: Record<Stroke, number> = { stir: 0.675, push: 1.5 }
/** Seconds between two rounds of the spoon while the opening is on screen. */
const AGAIN = 15
/** On arrival the milk has already been turning for this long. */
const HEAD_START = 2.1
const TICK = 1 / 60

type Order =
  | { type: 'set'; step: StepId }
  | { type: 'stroke'; stroke: Stroke }
  | { type: 'fresh' }

export function FluidSim({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const incoming = useIncomingShareState()
  const [step, setStep] = useState<StepId>(() => readOption(incoming, 'step', STEPS, 'table'))
  /** The visitor, or the button, has pushed the spoon through the cup at this step. */
  const [done, setDone] = useState(false)
  const [why, setWhy] = useState(false)
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading')
  const orders = useRef<Order[]>([])
  const stepRef = useRef(step)
  const redraw = useRef<(() => void) | null>(null)

  useEffect(() => { controls.completeOnboarding() }, [controls])
  useShareableState({ state: { step } })
  useShareCapture(useCallback(() => {
    redraw.current?.()
    return redraw.current ? canvasRef.current?.toDataURL('image/jpeg', 0.92) ?? null : null
  }, []))

  const go = useCallback((next: StepId) => {
    stepRef.current = next
    setStep(next)
    setDone(false)
    setWhy(false)
    orders.current.push({ type: 'set', step: next })
  }, [])
  const sounds = useWorldSounds(recordings)
  const stroke = useCallback((kind: Stroke) => {
    orders.current.push({ type: 'stroke', stroke: kind })
    setDone(true)
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const opened = openCanvas(canvas), kit = opened && makeKit(opened), table = kit && layTable(kit)
    if (!kit || !table) {
      setStatus('failed')
      return
    }
    const cups = [fillCup(kit, COFFEE), fillCup(kit, HONEY)] as const

    let width = 1, height = 1, view: View = viewOf(1, 1, 'both'), target = view
    /** Where the camera glides from, and how far it has got. */
    let from = view, glide = 1
    let sized = false, raf = 0, last = performance.now(), idle = 0, shown = false, gone = false

    const shot = (): Shot => stepRef.current === 'push' ? 'coffee' : stepRef.current === 'stir' ? 'play' : 'both'
    const middle = (cup: 0 | 1): Spot => LAYOUTS[view.layout][cup ? 'honey' : 'coffee']
    /** Coffee alone, or both cups with the same stroke. */
    const reach = () => stepRef.current === 'push' ? 1 : 2

    const spoons: [Spoon, Spoon] = [{ x: 0, y: 0, dip: 0, turn: 0 }, { x: 0, y: 0, dip: 0, turn: 0 }]
    let demo: { stroke: Stroke; t: number; before: Spot | null } | null = null
    /** Fingers on the table, measured from the middle of the cup they went into. */
    const fingers = new Map<number, { cup: 0 | 1; now: Spot; before: Spot; far: number }>()

    /** Until the first push at a step the spoon stands where the stroke starts, and leans into it now and then. */
    const start = strokeAt('push', 0)!
    let pushed = false, waited = 0
    function ready(dt: number): Spot | null {
      if (pushed || glide < 1 || (stepRef.current !== 'push' && stepRef.current !== 'honey')) { waited = 0; return null }
      waited += dt
      const lean = worldPrefersReducedMotion() ? 0 : Math.max(0, Math.sin(waited * 2.4)) ** 2 * 0.14
      return { x: start.x + lean, y: start.y }
    }

    function measure() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const w = Math.max(1, canvas!.clientWidth), h = Math.max(1, canvas!.clientHeight)
      const pw = Math.floor(w * dpr), ph = Math.floor(h * dpr)
      if (sized && canvas!.width === pw && canvas!.height === ph) return
      canvas!.width = pw
      canvas!.height = ph
      width = w
      height = h
      const was = view.layout
      view = target = viewOf(w, h, shot())
      glide = 1
      if (!sized || was !== view.layout) spoons.forEach((spoon, i) => Object.assign(spoon, LAYOUTS[view.layout].rest[i], { dip: 0 }))
      sized = true
      void table!.fetch(view.layout).catch(() => { if (!gone) setStatus('failed') })
    }

    function look(cut: boolean) {
      from = view
      target = viewOf(width, height, shot())
      glide = cut || worldPrefersReducedMotion() ? 1 : 0
      if (glide === 1) view = target
    }

    /** Milk for the start of a step: to one side where the spoon will push, near the middle where it stirs. */
    function serve(kind: Stroke, empty: boolean, size = 1) {
      const seed = 1 + Math.floor(Math.random() * 1e6)
      cups.forEach((cup, i) => {
        if (i >= reach()) return
        if (empty) cup.empty()
        if (kind === 'push') cup.pour(-0.42, -0.04, 0.85 * size, seed)
        else cup.pour(0.25, 0.1, size, seed)
      })
    }

    function begin(next: Stroke, wait: number) {
      fingers.clear()
      demo = { stroke: next, t: -wait, before: null }
    }

    function obey(order: Order) {
      idle = 0
      if (order.type === 'set') {
        fingers.clear()
        demo = null
        pushed = false
        look(false)
        // Coming from the opening the stirred coffee stays as it is until the camera is there.
        serve(order.step === 'push' || order.step === 'honey' ? 'push' : 'stir', true)
        if (order.step === 'table') begin('stir', 0.7)
      } else if (order.type === 'fresh') {
        demo = null
        serve('stir', true)
      } else {
        pushed = true
        if (order.stroke === 'push') {
          // Calm the cup first so the new pair of swirls is easy to see.
          if (stepRef.current === 'stir') { cups.forEach(cup => cup.calm(0.15)); serve('push', false, 0.7) }
          else serve('push', true)
        }
        begin(order.stroke, 0.5)
      }
    }

    function push(at: Spot, before: Spot, gain: number, trail: number) {
      for (let i = 0; i < reach(); i++) cups[i].push(at.x, at.y, at.x - before.x, at.y - before.y, gain, trail)
    }

    function flow(dt: number) {
      if (demo) {
        demo.t += dt
        const at = strokeAt(demo.stroke, demo.t)
        if (at) {
          if (demo.before) push(at, demo.before, GAIN[demo.stroke], 0)
          else if (stepRef.current !== 'table') {
            haptic('tick', .25)
            sounds.play('stir')
          }
          demo.before = at
          if (demo.stroke === 'stir') for (let i = 0; i < reach(); i++) cups[i].swirl(STIR_SPIN * dt)
        } else if (demo.t > 0) demo = null
      }
      for (const finger of fingers.values()) {
        const { now, before } = finger
        if (now === before) continue
        finger.before = now
        if (inCup(now)) push(now, before, 1, 0.012)
      }
      cups.forEach(cup => cup.step(dt))
    }

    function moveSpoons(dt: number) {
      const finger = [...fingers.values()].pop()
      const at = finger ? finger.now : demo ? demo.before ?? strokeAt(demo.stroke, 0) : ready(dt)
      const { rest, lean } = LAYOUTS[view.layout]
      spoons.forEach((spoon, i) => {
        const cup = middle(i as 0 | 1), busy = at && i < reach()
        let x = rest[i].x, y = rest[i].y
        if (busy) {
          // The bowl stays in the liquid even where the finger leaves the cup.
          const far = Math.hypot(at.x, at.y), inside = far > 0.8 ? 0.8 / far : 1
          x = cup.x + at.x * inside
          y = cup.y + at.y * inside
        }
        const k = 1 - Math.exp(-dt * (busy ? (spoon.dip > 0.8 ? 40 : 13) : 5))
        spoon.x += (x - spoon.x) * k
        spoon.y += (y - spoon.y) * k
        spoon.dip += ((busy ? 1 : 0) - spoon.dip) * (1 - Math.exp(-dt * (busy ? 11 : 5)))
        // The hand stays above the cup, so the handle leans the other way.
        const turn = busy ? lean + (spoon.x - cup.x) * 0.2 : rest[i].turn
        spoon.turn += (turn - spoon.turn) * (1 - Math.exp(-dt * 9))
      })
    }

    const draw = () => table!.draw(view, width, height, cups, spoons)
    redraw.current = draw

    function frame(now: number) {
      raf = requestAnimationFrame(frame)
      const dt = Math.min(Math.max(now - last, 0) / 1000, TICK)
      last = now
      measure()
      if (!table!.ready(view.layout)) return
      if (!shown) {
        shown = true
        serve(stepRef.current === 'push' || stepRef.current === 'honey' ? 'push' : 'stir', true)
        if (stepRef.current === 'table') {
          begin('stir', 0)
          for (let t = 0; t < HEAD_START; t += TICK) flow(TICK)
          for (let i = 0; i < 40; i++) moveSpoons(TICK)
        }
        setStatus('ready')
      }
      while (orders.current.length) obey(orders.current.shift()!)
      if (glide < 1) {
        glide = Math.min(1, glide + Math.max(dt, 1 / 120) / 1.2)
        const e = 1 - (1 - glide) ** 3, mix = (a: number, b: number) => a + (b - a) * e
        // Zoom evenly: the size of the visible piece changes, and its edges follow.
        view = { layout: target.layout, scale: 1 / mix(1 / from.scale, 1 / target.scale), left: mix(from.left, target.left), bottom: mix(from.bottom, target.bottom) }
      }
      // The opening keeps itself going.
      if (stepRef.current === 'table' && !demo && !fingers.size && !worldPrefersReducedMotion()) {
        idle += dt
        if (idle > AGAIN) { idle = 0; serve('stir', false, 0.8); begin('stir', 0.5) }
      }
      flow(dt)
      moveSpoons(dt)
      draw()
    }

    const spotOf = (event: PointerEvent): Spot => {
      const box = canvas.getBoundingClientRect()
      return { x: view.left + (event.clientX - box.left) / view.scale, y: view.bottom + (box.bottom - event.clientY) / view.scale }
    }
    function down(event: PointerEvent) {
      const spot = spotOf(event), far = (cup: 0 | 1) => Math.hypot(spot.x - middle(cup).x, spot.y - middle(cup).y)
      const cup = far(0) <= far(1) ? 0 : 1
      if (far(cup) > 1.2 || (cup === 1 && reach() === 1)) return
      demo = null
      const now = { x: spot.x - middle(cup).x, y: spot.y - middle(cup).y }
      haptic('tick', .25)
      sounds.play('stir', 1, cup ? .78 : 1)
      fingers.set(event.pointerId, { cup, now, before: now, far: 0 })
      canvas!.setPointerCapture?.(event.pointerId)
    }
    function move(event: PointerEvent) {
      const finger = fingers.get(event.pointerId)
      if (!finger) return
      const spot = spotOf(event), now = { x: spot.x - middle(finger.cup).x, y: spot.y - middle(finger.cup).y }
      if (inCup(now)) finger.far += Math.hypot(now.x - finger.now.x, now.y - finger.now.y)
      finger.now = now
      if (finger.far > 0.5) { pushed = true; setDone(true) }
    }
    const up = (event: PointerEvent) => { fingers.delete(event.pointerId); idle = 0 }
    canvas.addEventListener('pointerdown', down)
    canvas.addEventListener('pointermove', move)
    // Capture phase: overlays above the canvas must not swallow the finger lifting.
    window.addEventListener('pointerup', up, true)
    window.addEventListener('pointercancel', up, true)
    raf = requestAnimationFrame(frame)

    return () => {
      gone = true
      redraw.current = null
      cancelAnimationFrame(raf)
      canvas.removeEventListener('pointerdown', down)
      canvas.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up, true)
      window.removeEventListener('pointercancel', up, true)
    }
  }, [sounds])

  const words: Record<StepId, { chapter: Chapter; title: string; text: string }> = {
    table: {
      chapter: 'look',
      title: tx('搅一杯咖啡'),
      text: tx('勺子一动，奶就卷成了旋涡。它们是从哪儿冒出来的？'),
    },
    push: done
      ? { chapter: 'push', title: tx('卷出一对旋涡'), text: tx('勺子推着一股水往前跑，两边的水还没动。快的擦过慢的，就被搓着卷了起来，一边一个，转向相反。') }
      : { chapter: 'push', title: tx('只推一下'), text: tx('用勺子从左往右，在奶上直直划一道。') },
    honey: done
      ? { chapter: 'honey', title: tx('蜂蜜里，旋涡长不大'), text: tx('推得一样重。蜂蜜很黏，会拖住旁边的蜂蜜，快慢的差别一下子就抹平了，刚卷起一点就停了。') }
      : { chapter: 'honey', title: tx('旁边这杯是蜂蜜'), text: tx('也倒上奶，再推一下。两把勺子会一起动。') },
    stir: {
      chapter: 'stir',
      title: tx('随便搅'),
      text: tx('在哪杯里划都行，另一杯会跟着动。找找看，旋涡是不是总长在快慢交界的地方。'),
    },
  }
  const chapters = [
    { id: 'look' as const, label: tx('早餐桌'), icon: Coffee },
    { id: 'push' as const, label: tx('推一下'), icon: ArrowRight },
    { id: 'honey' as const, label: tx('换蜂蜜'), icon: Drop },
    { id: 'stir' as const, label: tx('自己搅'), icon: HandPointing },
  ]
  const titles: Record<StepId, string> = {
    table: tx('搅一杯咖啡'), push: tx('只推一下'), honey: tx('旁边这杯是蜂蜜'), stir: tx('随便搅'),
  }
  const steps: Step<Chapter>[] = STEPS.map(id => ({
    id, chapter: words[id].chapter, title: titles[id], enter: () => go(id), seconds: 8,
    ...(id === 'push' || id === 'honey' ? { show: () => stroke('push') } : {}),
  }))

  return (
    <WorldStage id={WORLD_ID} label={tx('搅一杯咖啡')} controls={controls} shade="none">
      <div className={`fl-table${status === 'ready' ? ' is-ready' : ''}`} data-step={step}>
        <canvas ref={canvasRef} className="fl-canvas"
          aria-label={tx('木桌上放着一杯咖啡和一杯蜂蜜，里面都倒了奶。用手指在杯里划动来搅拌。')} />
      </div>

      {status === 'failed' && (
        <p className="fl-fallback" role="note">{tx('咖啡没能端上来：这台设备打不开 WebGL，或者图片没有载入。')}</p>
      )}

      <WorldTitle key={step + String(done && step !== 'stir')} opening={step === 'table'} title={words[step].title} text={words[step].text}>
        {step === 'stir' && <>
          <Action outline icon={ArrowRight} onClick={() => stroke('push')}>{tx('推一下')}</Action>
          <Action outline icon={ArrowClockwise} onClick={() => stroke('stir')}>{tx('搅两圈')}</Action>
        </>}
      </WorldTitle>

      <Tools>
        <Tool icon={Info} label={tx('为什么会有旋涡')} pressed={why} onClick={() => setWhy(true)} />
        <Tool icon={ArrowsClockwise} label={tx('换两杯新的')} onClick={() => {
          haptic('tap', .35)
          sounds.play('cup')
          if (step === 'stir') orders.current.push({ type: 'fresh' })
          else go(step)
        }} />
      </Tools>

      <StepBar world={WORLD_ID} label={tx('选择看哪里')} chapters={chapters} steps={steps} now={step} shown={done} />

      {why && (
        <Explain title={tx('快水擦过慢水，就会卷起来')} closeLabel={tx('关闭')} onClose={() => setWhy(false)}>
          <p>{tx('就像手掌在桌上搓一根面条：上面在走，下面不动，中间的面条就转了起来。勺子推动的水和旁边没动的水之间，也有这样一层，它卷起来就是旋涡。')}</p>
          <p>{tx('贴着杯壁的水会被拖住，中间的还在转，所以杯边也常常长出小旋涡。')}</p>
          <p>{tx('液体越黏，快慢的差别抹平得越快，小旋涡先消失，最后整杯停下来。真的蜂蜜比咖啡黏几千倍，勺子一停，它几乎立刻就停；画面里让它多动了一会儿，好看清楚。')}</p>
          <p>{tx('画面里的旋涡是实时算出来的，用的是稳定流体法，只算液面这一层。黏不黏，用“速度掉得多快”来近似。奶只是被水带着走。')}</p>
          <small><a href="https://www.dgp.toronto.edu/public_user/stam/reality/Research/pdf/ns.pdf" target="_blank" rel="noreferrer">Jos Stam, Stable Fluids (1999)</a></small>
        </Explain>
      )}
    </WorldStage>
  )
}
