import { useLayoutEffect, useRef, type PointerEvent, type RefObject } from 'react'
import { ArrowClockwise } from '@phosphor-icons/react'
import { Action, Card, Pin, Transport, WorldTitle } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { SUN_KM } from './orbit'
import { compare, FIRST_PASS, LIMIT, outcome, RANGE, SIDES, type Pass } from './pass'
import { drawPass } from './pass-plot'
import { TITLES } from './course'

/** Read by the existing theatre loop so an idle chart needs no animation or extra timer. */
export type Chart = { canvas: HTMLCanvasElement; radius: number; elapsed: number; trace: (t: number) => void }

export function Passage({ value, change, chart, length, credit }: {
  value: Pass
  change: (pass: Pass) => void
  chart: RefObject<Chart | null>
  length: (km: number) => string
  credit: boolean
}) {
  const tx = useExperienceI18n()
  const canvas = useRef<HTMLCanvasElement>(null), framing = useRef<HTMLDivElement>(null)
  const handles = useRef<HTMLDivElement>(null), marker = useRef<HTMLSpanElement>(null)
  const plot = useRef<ReturnType<typeof drawPass> | null>(null)
  const drag = useRef<{ id: number; from: number; radius: number; side?: Pass['side'] } | null>(null)

  useLayoutEffect(() => {
    const el = canvas.current!, box = framing.current!, pen = el.getContext('2d', { alpha: false })
    if (!pen) return
    const draw = () => {
      const view = plot.current = drawPass(pen, box, value)
      SIDES.forEach((s, i) => {
        const { x, y } = view.pin(s)
        const handle = handles.current!.children[i] as HTMLElement
        handle.style.transform = 'translate(' + Math.round(x) + 'px,' + Math.round(y) + 'px)'
      })
    }
    const trace = (t: number) => {
      const bead = marker.current
      if (!bead || !plot.current) return
      if (value.radius >= LIMIT || !value.side || t >= 1) { bead.hidden = true; return }
      const p = plot.current.tracer(t)
      bead.style.transform = 'translate(' + p.x + 'px,' + p.y + 'px)'
      bead.style.opacity = String(Math.min(1, 7 * t, 7 * (1 - t)))
      bead.hidden = false
    }
    chart.current = { canvas: el, radius: value.radius, elapsed: 0, trace }
    draw()
    trace(1)
    // The observer also fires on subscription. Do not redraw the same
    // full-screen canvas a second time for every drag movement.
    const width = el.clientWidth, height = el.clientHeight
    let first = true
    const observer = new ResizeObserver(() => {
      if (!first || el.clientWidth !== width || el.clientHeight !== height) draw()
      first = false
    })
    observer.observe(el); observer.observe(box)
    return () => { observer.disconnect(); chart.current = null }
  }, [value, chart])

  const down = (e: PointerEvent<HTMLDivElement>) => {
    const v = plot.current
    if (!v || e.button !== 0 || !e.isPrimary) return
    const r = e.currentTarget.getBoundingClientRect()
    const handle = (e.target as Element).closest('button')
    if (!handle && (Math.abs(e.clientY - r.top - v.solar.y) > Math.max(36, v.px * 38)
      || Math.abs(e.clientX - r.left - v.solar.x) > Math.max(45, v.px * 42))) return
    const capture = handle ?? e.currentTarget
    capture.setPointerCapture(e.pointerId)
    drag.current = {
      id: e.pointerId, from: e.clientX, radius: value.radius,
      side: handle ? handle.parentElement === handles.current?.firstElementChild ? 'near' : 'far' : value.side,
    }
  }
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current, v = plot.current
    if (d?.id !== e.pointerId || !v) return
    const next = compare({ ...value, side: d.side }, d.radius + (e.clientX - d.from) / v.px)
    if (value.radius !== next.radius) change(next)
  }
  const up = (e: PointerEvent<HTMLDivElement>) => {
    if (drag.current?.id === e.pointerId) drag.current = null
  }

  const { side, radius, compared } = value
  const { ratio, fate } = outcome(radius, side ?? 'near')
  const result = fate === 'bound' ? '脱离恒星，绕回黑洞' : fate === 'free' ? '脱离恒星，飞向远处' : '仍随恒星离开'
  const why = fate === 'bound' ? '分离时，近侧气体与星心同速，却离黑洞更近，逃不出去。'
    : fate === 'free' ? '分离时，远侧气体与星心同速，却离黑洞更远，足以逃走。'
    : radius === FIRST_PASS && compared ? '距离回到原值，潮汐和结局也相同。'
    : '星心没进虚线圈。把最近距离再缩短，看看这团气体会去哪儿。'
  const name = (s: typeof SIDES[number]) => tx(s === 'near' ? '近侧' : '远侧')
  return <>
    <div className="td-pass" data-side={side} data-fate={side && fate}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onLostPointerCapture={up}>
      <canvas ref={canvas} aria-hidden="true" />
      <span className="td-tracer" hidden ref={marker} aria-hidden="true" />
      <div className="td-framing" ref={framing} />
      <div ref={handles}>
        {SIDES.map(s => <div className="td-handle" key={s} data-active={s === side || undefined}>
          <Pin always label={name(s)} onClick={() => change({ ...value, side: s })} />
        </div>)}
      </div>
    </div>
    <WorldTitle kicker={tx('抛物线近掠 · 恒星 ×32 · 气流间隔放大')} title={tx(TITLES.pass)}
      text={tx(!side ? '点选一团气体，再把恒星拖进虚线圈。' : '这里假设星心一进圈就完全解体。真实恒星可能只损失一部分。')}>
      {compared && <Action outline icon={ArrowClockwise} onClick={() => change({ radius: FIRST_PASS, side, compared: false })}>
        {tx('同一团再试')}
      </Action>}
    </WorldTitle>
    {side && !credit && <Card kicker={name(side) + ' · ' + tx('潮汐强度') + ' ×' + Number(ratio.toFixed(2))}
      title={tx(result)}>
      <div className="td-comparison" aria-live="polite" aria-atomic="true">
        <p>{tx('初次随星离开')} · {length(FIRST_PASS * SUN_KM)}</p>
        <p>{tx(why)}</p>
      </div>
    </Card>}
    <Transport label={tx('最近距离')} start={tx('近')} end={tx('远')} min={RANGE.min} max={RANGE.max}
      step={1} value={radius} onChange={r => change(compare(value, r))} readout={length(radius * SUN_KM)}
      note={tx('虚线圈 · 撕裂半径') + ' ' + length(LIMIT * SUN_KM)} />
  </>
}
