import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import { ArrowCounterClockwise, ArrowsClockwise, Butterfly, CloudSun, Info, PencilLine, Printer, SpeakerHigh, SpeakerSlash } from '@phosphor-icons/react'

import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareableState, useShareCapture } from '~/components/experiences/useShareableState'
import { Action, Card, Hint, StepBar, Tool, Tools, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { readNumber, readOption } from '~/lib/share-state'
import { useWorldReducedMotion } from '~/lib/world-motion'
import deskTall from './desk-tall.webp'
import deskWide from './desk-wide.webp'
import { Ink, type Moment } from './ink'
import { STEP, type Run } from './lorenz'
import { oldShape } from './old-links'
import { useTypewriter } from './sound'
import './styles/ButterflyEffect.css'
import { AHEAD, copied, DAYS, FEWEST, forecast, FORECAST_DAYS, goOn, join, KNOWN, LONG, MORNINGS, MOST, NEAR, partsOn, START } from './weather'

const WORLD = 'butterfly-effect'
const STEPS = ['open', 'copy', 'more', 'wings', 'cast'] as const
type StepId = typeof STEPS[number]
type Chapter = 'again' | 'digits' | 'wings' | 'cast'
/** How far the lines go on for the butterfly, in units of model time. */
const TAIL = 190

const METAPHOR = '“巴西的蝴蝶扇扇翅膀，得克萨斯就起龙卷风”是个比喻，来自他 1972 年的演讲题目。他说自己也答不上来：小扰动顶多改变先后，不会让龙卷风变多。'

const tails = new WeakMap<Run, Run>()
/** A run with a long tail, for drawing the shape. */
function long(run: Run) {
  let whole = tails.get(run)
  if (!whole) { const n = run.length; tails.set(run, whole = join(run, goOn(run[n - 3], run[n - 2], run[n - 1], TAIL))) }
  return whole
}

export function ButterflyEffect({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n(), incoming = useIncomingShareState(), reduced = useWorldReducedMotion()
  /** Links made before 2027 name a shape in the address itself. They still open on that shape, now in ink. */
  const [kept, setKept] = useState(() => typeof window === 'undefined' ? null : oldShape(new URLSearchParams(window.location.search)))
  const [at, setAt] = useState<StepId>(() => kept ? 'wings' : readOption(incoming, 'at', STEPS, 'open'))
  const [places, setPlaces] = useState(() => Math.round(readNumber(incoming, 'places', FEWEST, { min: FEWEST, max: MOST })))
  const [tried, setTried] = useState<number[]>(() => at === 'more' ? [places] : [])
  const [morning, setMorning] = useState(() => Math.round(readNumber(incoming, 'day', 0, { min: 0, max: MORNINGS.length - 1 })))
  const [done, setDone] = useState<StepId[]>(() => places > FEWEST && at === 'more' ? ['more'] : [])
  const [about, setAbout] = useState(false)
  /** The second run has come to its end, so what became of it can be told. */
  const [printed, setPrinted] = useState(false)
  const [failed, setFailed] = useState(false)
  const { typewriter, sound, toggle } = useTypewriter()
  const canvas = useRef<HTMLCanvasElement>(null), marks = useRef<HTMLDivElement>(null), days = useRef<HTMLDivElement>(null), stage = useRef<HTMLDivElement>(null)
  const ink = useRef<Ink | null>(null), playing = useRef(0), sounds = useRef(typewriter)
  sounds.current = typewriter
  useShareableState({ state: { at, ...at === 'more' && { places }, ...at === 'cast' && morning > 0 && { day: morning } } })
  useShareCapture(useCallback(() => ink.current?.picture() ?? null, []))

  const cast = useMemo(() => at === 'cast' ? forecast(MORNINGS[morning]) : null, [at, morning])
  const parts = partsOn(at === 'more' ? places : FEWEST)
  const dayName = useCallback((day: number) => tx('第 {n} 天').replace('{n}', String(day)), [tx])
  const live = useRef({ at, dayName }); live.current = { at, dayName }

  /** Puts the words that lie on the paper where the paper is now. */
  const place = useCallback((pen: Ink) => {
    const box = stage.current; if (!box) return
    const { at, dayName } = live.current, forecasting = at === 'cast', length = forecasting ? FORECAST_DAYS : DAYS
    box.toggleAttribute('data-standing', pen.standing > .04)
    box.dataset.kind = pen.kind
    if (pen.standing > .04) return
    const all = [...marks.current?.children ?? []].filter((mark): mark is HTMLElement => mark instanceof HTMLElement), tall = pen.kind === 'tall'
    const red = all.find(mark => mark.dataset.reach), line = red && pen.spot(Number(red.dataset.day), .97, length), wide = red?.firstElementChild instanceof HTMLElement ? red.firstElementChild.offsetWidth : 0
    for (const mark of all) {
      const { x, y, on: seen } = pen.spot(Number(mark.dataset.day), Number(mark.dataset.cross), length)
      // The words at the red line take the place of any mark they would lie on.
      const on = seen && !(line && mark.classList.contains('bfx-tried') && (tall ? y > line.y - 7 && y < line.y + 27 : !red.hasAttribute('data-late') && x > line.x - 6 && x < line.x + wide + 24))
      mark.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`; mark.toggleAttribute('data-on', on)
      if (mark.dataset.reach) {
        const end = pen.spot(Number(mark.dataset.day), Number(mark.dataset.reach), length)
        mark.style.setProperty('--long', Math.hypot(end.x - x, end.y - y).toFixed(1) + 'px')
        // Close to the typewriter there is no room after the line, so its words go before it.
        const head = pen.spot(pen.day(length), .97, length), words = mark.firstElementChild instanceof HTMLElement ? mark.firstElementChild : mark
        mark.toggleAttribute('data-late', tall ? head.y - y < 27 : head.x - x < words.offsetWidth + 12)
      }
    }
    // The days typed along the edge go by with the paper.
    const gap = forecasting ? 5 : at === 'more' ? 20 : 10, first = Math.max(forecasting ? 5 : gap, Math.ceil((pen.day(length) - pen.view(length)) / gap - .4) * gap)
    // Only the first says “day” where they would crowd each other.
    const crowded = tall || Math.abs(pen.spot(first + gap, 0, length).x - pen.spot(first, 0, length).x) < 74
    ;[...days.current?.children ?? []].forEach((mark, i) => {
      if (!(mark instanceof HTMLElement)) return
      const day = first + i * gap, { x, y, on } = pen.spot(day, pen.kind === 'tall' ? -.86 : -.87, length)
      if (mark.dataset.day !== String(day) || mark.dataset.crowded !== String(crowded)) { mark.dataset.day = String(day); mark.dataset.crowded = String(crowded); mark.textContent = crowded && i ? String(day) : dayName(day) }
      mark.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`; mark.toggleAttribute('data-on', on)
    })
  }, [])

  useEffect(() => { if (ink.current) place(ink.current) })

  const moment = useCallback((id: StepId, n: number): Moment => id === 'copy' ? { at: 'copy', days: NEAR } : id === 'more' ? { at: 'more', days: LONG, parts: partsOn(n) } : id === 'cast' ? { at: 'cast', units: AHEAD / FORECAST_DAYS } : { at: id }, [])
  /** Gives the pen the numbers a step needs. */
  const keep = useRef(kept)
  const load = useCallback((pen: Ink, id: StepId, n: number, day: number) => {
    if (id === 'wings' && keep.current) pen.write(keep.current[0], keep.current[1])
    else pen.write(long(copied()), id === 'open' ? long(copied()) : id === 'wings' ? long(copied(n)) : copied(n))
    if (id === 'cast') pen.writeMany(forecast(MORNINGS[day]).runs, STEP / 2)
  }, [])

  useEffect(() => { controls.completeOnboarding() }, [controls])
  const start = useRef({ at, places, morning })
  useEffect(() => {
    const element = canvas.current!; let pen: Ink
    try {
      pen = new Ink(element, {
        plates: { wide: deskWide, tall: deskTall }, room: Math.round((36 + TAIL) / STEP) + 1, dayLength: DAYS, reduced,
        onDraw: place, onDay: day => { if (day % 2 === 0) sounds.current.play('key', day % 6 === 0 ? 1 : .55) }, onPrinted: () => { sounds.current.play('bell'); setPrinted(true) },
      })
    } catch { setFailed(true); return }
    ink.current = pen
    const from = start.current
    load(pen, from.at, from.places, from.morning); pen.go(moment(from.at, from.places), from.at !== 'copy' && from.at !== 'cast')
    const watch = new ResizeObserver(() => pen.resize()); watch.observe(element)
    // The longer copies are worked out while nothing else is happening, one at a time.
    let next = FEWEST, timer = window.setTimeout(function ahead() { if (next > MOST) return; partsOn(next); next += 1; timer = window.setTimeout(ahead, 120) }, 1500)
    return () => { window.clearTimeout(timer); watch.disconnect(); pen.dispose(); ink.current = null }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => { if (ink.current) ink.current.reduced = reduced }, [reduced])

  const stop = () => { window.clearInterval(playing.current); playing.current = 0 }
  useEffect(() => stop, [])

  function go(id: StepId) {
    controls.registerInteraction(); stop(); setAbout(false)
    const pen = ink.current, n = id === 'more' || id === 'copy' ? FEWEST : places
    if (kept && id !== 'wings') { setKept(null); keep.current = null }
    if (id !== at) setDone(list => list.filter(step => step !== id))
    setPlaces(n); setTried(id === 'more' ? [n] : []); if (id === 'cast') setMorning(0)
    setAt(id); live.current.at = id; setPrinted(false)
    if (!pen) return
    load(pen, id, n, 0); pen.go(moment(id, n))
  }

  /** Enough places tried to see the pattern; what it means is said only then. */
  const ENOUGH = 4
  const copy = useCallback((n: number) => {
    const next = Math.min(MOST, Math.max(FEWEST, n))
    setPlaces(now => {
      if (now === next) return now
      sounds.current.play('key'); ink.current?.write(long(copied()), copied(next)); ink.current?.part(partsOn(next))
      return next
    })
    setTried(list => list.includes(next) ? list : [...list, next])
  }, [])
  function copyByHand(n: number) { controls.registerInteraction(); stop(); copy(n); if (new Set([...tried, n]).size >= ENOUGH) setDone(list => list.includes('more') ? list : [...list, 'more']) }
  /** For anyone who has not tried: one place more at a time, to the last. */
  function showDigits() {
    setDone(list => [...list, 'more']); stop()
    if (reduced) { for (let n = FEWEST; n <= MOST; n += 1) copy(n); return }
    let n = Math.max(FEWEST, places)
    copy(n += 1); playing.current = window.setInterval(() => { if (n >= MOST) stop(); else copy(n += 1) }, 620)
  }
  function another() {
    controls.registerInteraction()
    const next = (morning + 1) % MORNINGS.length
    setMorning(next); setDone(list => list.includes('cast') ? list : [...list, 'cast']); sounds.current.play('notch')
    ink.current?.writeMany(forecast(MORNINGS[next]).runs, STEP / 2)
  }

  const chapters = [
    { id: 'again' as const, label: tx('再算一遍'), icon: Printer }, { id: 'digits' as const, label: tx('多抄几位'), icon: PencilLine },
    { id: 'wings' as const, label: tx('蝴蝶'), icon: Butterfly }, { id: 'cast' as const, label: tx('天气预报'), icon: CloudSun },
  ]
  const steps: Step<Chapter>[] = [
    { id: 'open', chapter: 'again', title: tx('蝴蝶效应'), enter: () => go('open') },
    { id: 'copy', chapter: 'again', title: tx('他只抄了三位小数'), enter: () => go('copy'), seconds: 9 },
    { id: 'more', chapter: 'digits', title: tx('那就多抄几位'), enter: () => go('more'), show: showDigits, seconds: 8 },
    { id: 'wings', chapter: 'wings', title: tx('墨线站起来，是一只蝴蝶'), enter: () => go('wings'), seconds: 12 },
    { id: 'cast', chapter: 'cast', title: tx('所以预报要算五十一遍'), enter: () => go('cast'), show: another, seconds: 8 },
  ]
  const shown = done.includes(at), told = printed || reduced || failed

  const hand = useRef(new Map<number, { x: number; y: number }>())
  const down = (event: PointerEvent) => { if (at !== 'wings') return; event.currentTarget.setPointerCapture(event.pointerId); hand.current.set(event.pointerId, { x: event.clientX, y: event.clientY }) }
  const drag = (event: PointerEvent) => {
    const was = hand.current.get(event.pointerId), pen = ink.current; if (!was || !pen) return
    const other = [...hand.current].find(([id]) => id !== event.pointerId)?.[1], here = { x: event.clientX, y: event.clientY }
    if (other) pen.closer(Math.hypot(here.x - other.x, here.y - other.y) / Math.max(20, Math.hypot(was.x - other.x, was.y - other.y)))
    else pen.turn(here.x - was.x, here.y - was.y)
    hand.current.set(event.pointerId, here)
  }
  const up = (event: PointerEvent) => { hand.current.delete(event.pointerId) }
  const nudge = (event: KeyboardEvent) => {
    const way = ({ ArrowLeft: [-26, 0], ArrowRight: [26, 0], ArrowUp: [0, -22], ArrowDown: [0, 22] } as Record<string, [number, number]>)[event.key]
    if (at === 'wings' && way) { event.preventDefault(); ink.current?.turn(...way) } else if (at === 'wings' && /^[-+=]$/.test(event.key)) ink.current?.closer(event.key === '-' ? .88 : 1.14)
  }
  useEffect(() => {
    const element = canvas.current; if (!element || at !== 'wings') { hand.current.clear(); return }
    const wheel = (event: WheelEvent) => { event.preventDefault(); ink.current?.closer(Math.exp(-event.deltaY * .0016)) }
    element.addEventListener('wheel', wheel, { passive: false }); return () => element.removeEventListener('wheel', wheel)
  }, [at])

  return (
    <WorldStage id={WORLD} controls={controls} label={tx('蝴蝶效应：两条墨线从几乎一样的起点出发，先重合，再分开')} shade="none">
      <div ref={stage} className="bfx" data-at={at}>
        <canvas ref={canvas} role="img" aria-label={tx('旧打印纸上的两条墨线')} onPointerDown={down} onPointerMove={drag} onPointerUp={up} onPointerCancel={up} tabIndex={at === 'wings' ? 0 : undefined} onKeyDown={nudge} />
        {failed && <p className="bfx-failed">{tx('这台设备画不出这张桌子，文字照样能看。')}</p>}
        <div className="bfx-paper" aria-hidden="true">
          <div ref={days} className="bfx-days">{Array.from({ length: 12 }, (_, i) => <span key={i} />)}</div>
          <div ref={marks}>
            {(at === 'copy' || at === 'more') && <b key="start" className="bfx-start" data-day="1" data-cross=".93"><span>{at === 'copy' ? START.slice(0, 2 + KNOWN) : START.slice(0, 2 + MOST) + '…'}</span><span>{START.slice(0, 2 + places)}</span></b>}
            {(at === 'copy' || at === 'more') && <b key="parts" className="bfx-parts" data-day={parts} data-cross=".97" data-reach="-.97"><span>{tx('第 {n} 天分开').replace('{n}', String(parts))}</span></b>}
            {at === 'more' && tried.filter(n => n !== places).map((n, _, all) => <i key={n} className="bfx-tried" data-day={partsOn(n)} data-cross=".97" data-aside={n % 2 === 0 && n !== Math.min(...all) ? '' : undefined}><span>{n === Math.min(...all) ? tx('{n} 位').replace('{n}', String(n)) : n}</span></i>)}
            {cast && <b key="sure" className="bfx-parts" data-day={Math.max(1, cast.sure).toFixed(1)} data-cross=".97" data-reach="-.97"><span>{tx('大约能报到第 {n} 天').replace('{n}', String(Math.max(1, Math.round(cast.sure))))}</span></b>}
          </div>
        </div>
      </div>

      {at === 'open' && <WorldTitle key="open" opening kicker={tx('1961 年冬天 · 麻省理工学院')} title={tx('蝴蝶效应')} text={tx('气象学家洛伦茨让计算机把同一段天气再算一遍。起点一样，两条线就该一模一样。')} />}
      {at === 'copy' && <WorldTitle key={told ? 'copy-done' : 'copy'} title={tx('他只抄了三位小数')} text={told
        ? tx('模型里，头一个月两条线叠在一起，第二个月就各走各的，成了两种天气。只因起点差了不到千分之一。')
        : tx('重算要先把起点敲进去。旧打印纸上印的是 0.506，机器里存的其实是 0.506127，差了不到千分之一。')}
        more={<small className="bfx-note is-long">{tx('线的高低，是空气翻滚的快慢和方向。这是他 1963 年的三方程小模型，1961 年那套更大，有十二个量。')}</small>} />}
      {at === 'more' && <WorldTitle key={shown ? 'more-done' : 'more'} title={tx('那就多抄几位')} text={shown
        ? tx('起点每准十倍，两条线也只多同行十来天。抄得再细，早晚还是会分开。')
        : tx('多抄一位，起点就准十倍。两条线能多走十倍的日子吗？拖动纸条上的红线试试。')} />}
      {at === 'wings' && <WorldTitle key={kept ? 'kept' : 'wings'} title={tx(kept ? '你打开的是这一只' : '墨线站起来，是一只蝴蝶')} text={kept
        ? tx('这是旧版里存下的形状，现在用墨画出来。它也一样：起点差一点点，路就越走越远。')
        : tx('两条线各走各的，却谁也没离开这个形状。它叫洛伦茨吸引子。规则一步都没变，只是没法老早就知道，下一圈会绕到哪边翅膀。')}
        more={kept ? undefined : <small className="bfx-note is-long">{tx(METAPHOR)}</small>} />}
      {at === 'cast' && <WorldTitle key={shown ? 'cast-done' : 'cast'} title={tx('所以预报要算五十一遍')} text={shown
        ? tx('有的日子三四天就散，有的能稳十来天。研究估计，就算起点再量准十倍，也最多多管五天。两周以外的某一天下不下雨，谁也说不准。')
        : tx('起点永远量不准，就把它稍微挪一挪，算上 51 遍。线还挤在一起，就敢说准；散开了，只能说可能性。')} more={<small className="bfx-note">{tx('示意：还是那个小模型，不是真的天气。')}</small>} />}
      {at === 'cast' && <div className="bfx-again" data-experience-overlay="true"><Action icon={ArrowsClockwise} outline onClick={another}>{tx('换一天再报')}</Action></div>}

      {(at === 'copy' || at === 'more') && <Slip key={'slip-' + at} places={places} open={at === 'more'} onChange={copyByHand} label={tx('抄到小数点后第几位')} value={tx('抄 {n} 位，第 {day} 天分开').replace('{n}', String(places)).replace('{day}', String(parts))}
        note={at === 'copy' ? tx('划掉的三位，纸上没印') : tx('抄 {n} 位').replace('{n}', String(places))} />}

      {about && <Card kicker={tx('出处')} title={tx('哪些有据，哪些是示意')} closeLabel={tx('关闭')} onClose={() => setAbout(false)}>
        <p>{tx('洛伦茨自己写过这件事：他照打印纸敲进一行数，去走廊那头喝了杯咖啡，一小时后回来，机器已经算完两个月的天气，和原来的对不上了。')}</p>
        <p>{tx('0.506127 和“1961 年冬天”来自格雷克 1987 年的书，麻省理工和美国物理学会也这样讲。洛伦茨那段回忆里没写具体数字和日期。')}</p>
        <p>{tx('画面上的线来自他 1963 年论文里的三方程小模型，线的高低是空气翻滚的快慢和方向。1961 年那次用的是另一套，有十二个量。')}</p>
        <p>{tx(METAPHOR)}</p>
        <p>{tx('天数按他记下的“差别大约四天翻一倍”折算。第六位以后的数字是我们补的。')}</p>
        <p>{tx('预报那一步也是小模型的示意。欧洲中期天气预报中心真的一次算 51 遍，往后算 15 天。中纬度每天的天气，现在大约能报十天，极限估计在两周左右。')}</p>
      </Card>}
      {at === 'wings' && <Hint>{tx('拖着转一转')}</Hint>}
      <Tools>
        <Tool icon={Info} label={tx('出处')} pressed={about} onClick={() => { controls.registerInteraction(); setAbout(!about) }} />
        <Tool icon={ArrowCounterClockwise} label={tx('重来')} onClick={() => { sounds.current.play('notch'); ink.current?.upright(); go(at) }} />
        <Tool icon={sound ? SpeakerHigh : SpeakerSlash} label={tx('打印声')} pressed={sound} onClick={toggle} />
      </Tools>
      <StepBar world={WORLD} label={tx('选择看哪里')} chapters={chapters} steps={steps} now={at} shown={shown} />
    </WorldStage>
  )
}

/** The slip with the number on it. The red line shows where the copying stops. */
function Slip({ places, open, onChange, label, value, note }: { places: number; open: boolean; onChange: (n: number) => void; label: string; value: string; note: string }) {
  const row = useRef<HTMLSpanElement>(null), held = useRef(false)
  const digits = open ? START.slice(0, 2 + MOST) : START.slice(0, 2 + KNOWN)
  const at = (event: PointerEvent) => { const box = row.current!.getBoundingClientRect(); onChange(Math.min(MOST, Math.max(FEWEST, Math.round((event.clientX - box.left) / box.width * digits.length) - 2))) }
  const keys = (event: KeyboardEvent) => {
    const by = ({ ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, Home: -99, End: 99 } as Record<string, number>)[event.key]
    if (by) { event.preventDefault(); onChange(Math.min(MOST, Math.max(FEWEST, places + by))) }
  }
  const slider = open ? {
    role: 'slider', tabIndex: 0, 'aria-label': label, 'aria-valuemin': FEWEST, 'aria-valuemax': MOST, 'aria-valuenow': places, 'aria-valuetext': value, onKeyDown: keys,
    onPointerDown: (event: PointerEvent) => { event.currentTarget.setPointerCapture(event.pointerId); held.current = true; at(event) },
    onPointerMove: (event: PointerEvent) => { if (held.current) at(event) },
    onPointerUp: () => { held.current = false }, onPointerCancel: () => { held.current = false },
  } : {}
  return (
    <div className="bfx-slip" data-open={open || undefined} data-experience-overlay="true" {...slider} style={{ '--cut': (2 + places) / digits.length } as CSSProperties}>
      <span ref={row} className="bfx-number">
        {[...digits].map((digit, i) => <span key={i} data-left={i >= 2 + places || undefined}>{digit}</span>)}
        <em />
      </span>
      {open && <span className="bfx-dots">…</span>}
      <small>{note}</small>
    </div>
  )
}
