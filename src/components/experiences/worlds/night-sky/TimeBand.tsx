import { SunHorizon, Sun } from '@phosphor-icons/react'
import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { Slider } from '~/components/experiences/world-kit'
import type { ExperienceTextTranslator } from '~/i18n/experience'
import { daylight, hhmm, local, MINUTE } from './calendar'
import { clamp } from './model'
import type { Moment } from './tour'

type Hand = {
  id: number
  fraction: number
  direction: number
  start: number
  end: number
  ms: number
  holding: boolean
}
type Props = Moment & { tx: ExperienceTextTranslator; change: (ms: number, recenter?: boolean) => void }
export function TimeBand({ ms, site, tx, change }: Props) {
  const wall = local(site, ms)
  const sky = useMemo(() => daylight(site, wall.day), [site, wall.day])
  const n = Math.round(sky.duration / MINUTE)
  const into = clamp(Math.floor((ms - sky.start) / MINUTE), 0, n - 1)
  const time = hhmm(wall.minute),
    [playing, indicate] = useState(0)
  const css = {
    '--sky': 'linear-gradient(to right,' + sky.colours.join(',') + ')',
    '--where': ((100 * into) / (n - 1)).toFixed(3) + '%',
  } as CSSProperties
  const hand = useRef<Hand | undefined>(undefined)
  const frame = useRef(0),
    timer = useRef(0)
  const cancel = () => {
    cancelAnimationFrame(frame.current)
    window.clearTimeout(timer.current)
    hand.current = undefined
    indicate(0)
  }
  useEffect(() => {
    const hide = () => {
      if (document.hidden) cancel()
    }
    window.addEventListener('blur', cancel)
    document.addEventListener('visibilitychange', hide)
    return () => {
      cancel()
      document.removeEventListener('visibilitychange', hide)
      window.removeEventListener('blur', cancel)
    }
  }, [])
  const point = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    return (e.clientX - box.x - 7) / (box.width - 14)
  }
  const seek = (g: Hand) => {
    const span = (g.end - g.start) / MINUTE
    change(g.start + clamp(Math.round(g.fraction * (span - 1)), 0, span - 1) * MINUTE)
  }
  const hold = (g: Hand) => {
    g.holding = true
    indicate(g.direction)
    const t0 = performance.now()
    let last = t0
    const tick = (now: number) => {
      if (hand.current !== g || document.hidden) return
      const outside = clamp(g.direction > 0 ? g.fraction - 1 : -g.fraction, 0, 0.5)
      // A short press advances a few minutes. Continue past either end
      // to accelerate, including on days of length other than 24 hours.
      const rate = (18 + Math.min(300, (now - t0) * 0.11)) * (1 + 48 * outside * outside)
      g.ms += (g.direction * rate * MINUTE * clamp(now - last, 0, 64)) / 1000
      change(g.ms)
      last = now
      frame.current = requestAnimationFrame(tick)
    }
    frame.current = requestAnimationFrame(tick)
  }
  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || hand.current) return
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    e.currentTarget.querySelector('input')?.focus({ preventScroll: true })
    const fraction = point(e),
      edge = clamp(30 / e.currentTarget.clientWidth, 0.055, 0.145)
    const direction = fraction < edge ? -1 : fraction > 1 - edge ? 1 : 0
    const g = { id: e.pointerId, direction, fraction, ms, start: sky.start, end: sky.end, holding: false }
    hand.current = g
    if (direction) timer.current = window.setTimeout(() => hold(g), 325)
    else seek(g)
  }
  const drag = (e: PointerEvent<HTMLDivElement>) => {
    const g = hand.current
    if (!g || g.id !== e.pointerId) return
    g.fraction = point(e)
    if (g.direction && (g.direction < 0 ? g.fraction < 0.15 : g.fraction > 0.85)) return
    if (g.direction) {
      window.clearTimeout(timer.current)
      cancelAnimationFrame(frame.current)
      g.holding = false
      indicate(0)
      g.direction = 0
      g.start = sky.start
      g.end = sky.end
    }
    seek(g)
  }
  const stop = (e: PointerEvent<HTMLDivElement>) => {
    const g = hand.current
    if (!g || g.id !== e.pointerId) return
    if (e.type === 'pointerup' && !g.holding) {
      g.fraction = point(e)
      seek(g)
    }
    cancel()
  }
  return (
    <div className="night-clock wk-glass">
      <div className="night-events">
        {sky.rise === undefined && sky.set === undefined ? (
          <span>{sky.allDay ? tx('极昼') : tx('极夜')}</span>
        ) : (
          <>
            <span title={tx('日出')}>
              <Sun aria-label={tx('日出')} />
              <span>{sky.rise === undefined ? '···' : hhmm(sky.rise)}</span>
            </span>
            <span title={tx('日落')}>
              <SunHorizon aria-label={tx('日落')} />
              <span>{sky.set === undefined ? '···' : hhmm(sky.set)}</span>
            </span>
          </>
        )}
      </div>
      <div
        className="night-scrub"
        style={css}
        onPointerDown={down}
        onPointerMove={drag}
        onPointerUp={stop}
        onPointerCancel={stop}
        onLostPointerCapture={stop}
        onContextMenu={e => e.preventDefault()}
        title={tx('拖动换时间，按住两端快进或倒放')}
        onKeyDown={e => {
          const k =
            e.key === 'PageUp'
              ? 60
              : e.key === 'PageDown'
                ? -60
                : e.key === 'ArrowLeft' && into === 0
                  ? -1
                  : e.key === 'ArrowRight' && into === n - 1
                    ? 1
                    : 0
          if (k) {
            e.preventDefault()
            change(ms + k * MINUTE)
          }
        }}
      >
        <output>
          {playing < 0 ? '‹‹ ' : ''}
          {time}
          {playing > 0 ? ' ››' : ''}
        </output>
        <Slider
          value={into}
          min={0}
          max={n - 1}
          step={1}
          label={tx('当地时间')}
          readout={time}
          onChange={minute => change(sky.start + minute * MINUTE)}
        />
      </div>
      <button type="button" className="night-now" onClick={() => change(Date.now(), true)}>
        {tx('现在')}
      </button>
    </div>
  )
}
