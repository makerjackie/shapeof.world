import { ArrowCounterClockwise, ArrowUUpLeft, ArrowsLeftRight, CaretLeft, Info, Money, Scissors, Stack } from '@phosphor-icons/react'
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareableState, useShareCapture } from '~/components/experiences/useShareableState'
import { StepBar, Tool, Tools, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { useI18n } from '~/i18n'
import { decodeShareState, SHARE_STATE_PARAM, withShareState } from '~/lib/share-state'
import { useWorldReducedMotion } from '~/lib/world-motion'
import { goodsName, nameOf, stepName, tell } from './copy'
import { Facts } from './Facts'
import type { Locale } from './money-model'
import { PaperSound } from './sound'
import { GOODS, HANDS, partsOf, pricesOf, type Land } from './split'
import { away, buy, cut, done, enter, opening, publish, reach, restore, STEPS, type StepId, type Table } from './state'
import type { Layout } from './table/layout'
import { TableScene, type Box, type View } from './table/scene'
import { PICTURES } from './table/sprites'
import './styles/FollowTheMoney.css'

const ID = 'follow-the-money'
const StackView = lazy(() => import('./stack/Stack').then((m) => ({ default: m.Stack })))
const CHAPTER = { note: 'pay', first: 'cut', rest: 'cut', whole: 'cut', swap: 'swap' } as const
type Chapter = (typeof CHAPTER)[StepId]

export function FollowTheMoney({ controls }: { controls: ExperienceControls }) {
  const { locale } = useI18n()
  return <Bench key={locale} locale={locale === 'zh' ? 'zh' : 'en'} controls={controls} />
}

function viewOf(t: Table, locale: Locale): View {
  const cutting = t.at === 'first' || t.at === 'rest'
  return { cuts: t.cuts, reach: reach(t.at), away: HANDS.map((_, i) => away(t, i)), home: !cutting, painted: t.at === 'whole' || t.at === 'swap', parts: partsOf(t.land, t.goods), land: t.land, locale, shop: t.at === 'swap', aside: cutting }
}

function Bench({ locale, controls }: { locale: Locale; controls: ExperienceControls }) {
  const line = useCallback((zh: string, en: string) => (locale === 'zh' ? zh : en), [locale])
  const home: Land = locale === 'zh' ? 'cn' : 'us'
  const incoming = useIncomingShareState()
  const [t, set] = useState(() => restore(incoming, home))
  const [facts, inspect] = useState(false)
  const reduced = useWorldReducedMotion()
  const root = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), marks = useRef<Array<HTMLDivElement | null>>([]), page = useRef(1440)
  const scene = useRef<TableScene | null>(null), sound = useRef<PaperSound | null>(null)
  const view = useMemo(() => viewOf(t, locale), [t, locale]), latest = useRef({ view, t })
  latest.current = { view, t }

  // Names and amounts ride on the strips; the scene says where, once per frame. One that does not fit goes to the strip's free end,
  // a little to the side or at the opposite end when its neighbour's label is already there, and never past the edge of the page.
  const place = useCallback((boxes: Box[]) => {
    const { t: state } = latest.current, prices = pricesOf(state.land, state.goods), shape = root.current?.dataset.shape, wide = shape === 'wide', gap = shape === 'low' ? 5 : 9, taken = [-1e4, -1e4]
    boxes.forEach((box, i) => {
      const el = marks.current[i]
      if (!el) return
      const name = nameOf(state.goods, HANDS[i], locale).length * (locale === 'zh' ? 13 : 6.3), row = box.w > box.h, room = row ? box.h : box.w
      const beside = wide ? room < (row ? 36 : 46) : row ? room < 15 : room < Math.max(name, prices[i].length * 7.5) + 3
      let { x, y, dx, dy } = beside ? box.end : { x: box.x, y: box.y, dx: 0, dy: 0 }
      if (beside && !row && Math.abs(dy) > .7) {
        const half = (name * (wide ? 1.3 : 1) + prices[i].length * (wide ? 16 : 8) + 9) / 2
        x = Math.min(x, page.current - half - 10)
        const short = taken[dy > 0 ? 1 : 0] + 8 - (x - half)
        if (short > 0 && short < 30) x += short
        else if (short > 0) { x = Math.min(2 * box.x - box.end.x, page.current - half - 10); y = 2 * box.y - box.end.y; dx = -dx; dy = -dy }
        taken[dy > 0 ? 1 : 0] = x + half
      }
      const move = `translate(${(x + dx * gap).toFixed(1)}px, ${(y + dy * gap).toFixed(1)}px) translate(${(dx * 50 - 50).toFixed(0)}%, ${(dy * 50 - 50).toFixed(0)}%) rotate(${(beside ? 0 : box.turn).toFixed(1)}deg)`, stamp = `${move}${box.on.toFixed(2)} ${room.toFixed(1)}`
      if (el.dataset.stamp === stamp) return
      el.dataset.stamp = stamp
      el.style.transform = move; el.style.opacity = box.on.toFixed(2)
      el.style.setProperty('--room', `${room.toFixed(1)}px`)
      el.toggleAttribute('data-slim', beside || (row ? room < (wide ? 84 : 46) : room < 84)); el.toggleAttribute('data-row', row || beside); el.toggleAttribute('data-beside', beside)
    })
  }, [locale])
  const settle = useCallback((layout: Layout) => {
    const { note, shape } = layout, style = root.current?.style
    if (!style) return
    root.current!.dataset.shape = shape; page.current = layout.w
    Object.entries({ x: note.x - note.w / 2, y: note.y - note.h / 2, w: note.w, h: note.h }).forEach(([name, value]) => style.setProperty(`--note-${name}`, `${value.toFixed(1)}px`))
  }, [])

  useEffect(() => {
    if (!canvas.current) return
    const player = (sound.current = new PaperSound())
    let table: TableScene
    try {
      table = new TableScene(canvas.current, latest.current.view, {
        onCut: () => set((now) => cut(now)), onStrips: place, onLayout: settle, onCue: (cue) => player.play(cue),
        onGrab: (busy) => root.current?.toggleAttribute('data-grab', busy),
      }, reduced)
    } catch { root.current?.setAttribute('data-plain', ''); return () => player.dispose() }
    scene.current = table
    return () => { scene.current = null; table.dispose(); player.dispose() }
    // The scene is made once; later changes go through set().
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t.stack])
  useEffect(() => { scene.current?.setStill(reduced) }, [reduced])
  useEffect(() => { scene.current?.set(view) }, [view])
  useShareCapture(useCallback(() => scene.current?.capture() ?? null, []))

  // The address follows the table, and the browser's back button undoes a step.
  const packed = useShareableState({ state: publish(t, home) }), was = useRef(`${t.at}${t.stack}`), quiet = useRef(true)
  useEffect(() => {
    const path = location.pathname
    const back = () => {
      if (location.pathname !== path) return
      quiet.current = true; set(restore(decodeShareState(new URL(location.href).searchParams.get(SHARE_STATE_PARAM)), home))
    }
    window.addEventListener('popstate', back)
    return () => window.removeEventListener('popstate', back)
  }, [home])
  useEffect(() => {
    const here = `${t.at}${t.stack}`, moved = was.current !== here
    was.current = here
    if (quiet.current) { quiet.current = false; return }
    const url = withShareState(location.href, packed)
    if (url === location.href) return
    try { history[moved ? 'pushState' : 'replaceState'](history.state, '', url) } catch { /* Sharing still works without it. */ }
  }, [packed, t.at, t.stack])

  const act = (next: (now: Table) => Table) => { controls.registerInteraction(); set(next) }
  // The button cuts for anyone who has not: one strip in the first step, all that are left in the second.
  const runner = useRef(0)
  const stop = () => { window.clearInterval(runner.current); runner.current = 0 }
  useEffect(() => stop, [])
  const cutAll = () => {
    scene.current?.finishCut()
    if (t.at !== 'rest' || runner.current) return
    runner.current = window.setInterval(() => { const now = latest.current.t; if (now.at !== 'rest' || done(now) || !scene.current) stop(); else scene.current.finishCut() }, reduced ? 300 : 1900)
  }
  const go = (at: StepId) => { stop(); inspect(false); act((now) => enter(now, at)) }

  const steps: Step<Chapter>[] = STEPS.map((at) => ({
    id: at, chapter: CHAPTER[at], title: stepName(at, locale), enter: () => go(at),
    ...(reach(at) ? { show: cutAll } : at === 'swap' ? { show: () => act((now) => buy(now, 'fuel')) } : {}),
    seconds: at === 'rest' ? 9 : 6,
  }))
  const chapters = [
    { id: 'pay' as const, label: line('付钱', 'Pay'), icon: Money },
    { id: 'cut' as const, label: line('裁开', 'Cut'), icon: Scissors },
    { id: 'swap' as const, label: line('换一样', 'Swap'), icon: ArrowsLeftRight },
  ]
  const pile = t.at === 'swap' && t.tried && !t.stack, heap = () => act((now) => ({ ...now, stack: true })), heaped = line('把一辈子的钱叠起来', 'Stack a lifetime of money')
  const words = tell(t, locale), prices = pricesOf(t.land, t.goods), cutting = !done(t) && reach(t.at) > 0

  return (
    <WorldStage id={ID} label={line('跟着钱走', 'Follow the money')} controls={controls} shade="none">
      <div ref={root} className="ftm" data-at={t.stack ? 'stack' : t.at} data-land={t.land} data-painted={view.painted || undefined} data-cutting={cutting || undefined} lang={locale === 'zh' ? 'zh-CN' : 'en'}>
        {t.stack ? <Suspense fallback={null}><StackView land={t.land} locale={locale} reduced={reduced} /></Suspense> : <>
          <canvas ref={canvas} className="ftm-table" role="img" aria-label={line(
            '木桌上一张示意的一百元纸券，按去向裁成五条：' + HANDS.map((hand, i) => `${nameOf(t.goods, hand, 'zh')} ${prices[i]}`).join('，') + '。',
            `A sample 100 ticket on a wooden table, cut into five strips: ${HANDS.map((hand, i) => `${nameOf(t.goods, hand, 'en')} ${prices[i]}`).join(', ')}.`)} />
          <div className="ftm-light" />
          <div className="ftm-marks" aria-hidden={!view.painted && t.cuts === 0}>
            {HANDS.map((hand, i) => <div key={hand} ref={(el) => { marks.current[i] = el }} className="ftm-mark" data-hand={hand}><span>{nameOf(t.goods, hand, locale)}</span><b>{prices[i]}</b></div>)}
          </div>
          {cutting && <button type="button" className="ftm-cut" onClick={cutAll}>{line('裁一刀', 'Make the cut')}</button>}
          <WorldTitle key={`${t.at}${t.cuts}${t.goods}${t.tried}`} opening={t.at === 'note'} title={words.title} text={words.text} />
          {t.at === 'swap' && <div className="ftm-shop" role="group" aria-label={line('这 100 元买什么', 'What to buy with it')} data-experience-overlay="true">
            {GOODS.map((goods) => <button key={goods} type="button" aria-pressed={t.goods === goods} data-goods={goods} onClick={() => act((now) => buy(now, goods))}><img src={PICTURES[goods]} alt="" /><span>{goodsName(goods, locale)}</span></button>)}
          </div>}
          {/* A side road: under the note on a wide table, beside it on an upright phone, among the round buttons on a phone held sideways. */}
          {pile && <button type="button" className="ftm-heap" data-experience-overlay="true" onClick={heap}><Stack aria-hidden="true" /><span>{locale === 'zh' ? <>{'把一辈子的钱'}<wbr />{'叠起来'}</> : heaped}</span></button>}
          {words.basis && <p className="ftm-basis" data-experience-overlay="true">{words.basis}</p>}
        </>}
        {t.stack && <button type="button" className="ftm-back" data-experience-overlay="true" onClick={() => act((now) => ({ ...now, stack: false }))}><CaretLeft aria-hidden="true" />{line('回到桌上', 'Back to the table')}</button>}
        {facts && <Facts land={t.land} locale={locale} onLand={(land) => act((now) => ({ ...now, land }))} onClose={() => inspect(false)} />}
      </div>
      <Tools>
        {pile && <button type="button" className="wk-round ftm-heap-tool" title={heaped} aria-label={heaped} onClick={heap}><Stack aria-hidden="true" /></button>}
        <Tool icon={Info} label={line('这些数字怎么来的', 'Where the numbers come from')} pressed={facts} onClick={() => inspect((now) => !now)} />
        {t.cuts > 0 && reach(t.at) > 0 && <Tool icon={ArrowUUpLeft} label={line('退回一刀', 'Undo one cut')} onClick={() => { stop(); act((now) => ({ ...now, cuts: Math.max(now.at === 'rest' ? 1 : 0, now.cuts - 1) })) }} />}
        <Tool icon={ArrowCounterClockwise} label={line('重来', 'Start over')} onClick={() => { stop(); inspect(false); act((now) => opening(now.land)) }} />
      </Tools>
      <StepBar world={ID} label={line('一步一步看', 'Step by step')} chapters={chapters} steps={steps} now={t.at} shown={done(t) || t.stack} />
    </WorldStage>
  )
}
