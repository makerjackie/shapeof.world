import { useCollector } from '~/components/cabinet/collect'
import { haptic } from '~/lib/app-bridge'
import { useWorldSounds } from '~/lib/use-world-sounds'
import { recordings } from './recordings'
import { ArrowCounterClockwise, HandCoins, Info, Scissors, Tag, TShirt } from '@phosphor-icons/react'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareableState, useShareCapture } from '~/components/experiences/useShareableState'
import { Action, StepBar, Tool, Tools, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { useI18n } from '~/i18n'
import { decodeShareState, SHARE_STATE_PARAM, withShareState } from '~/lib/share-state'
import { useWorldReducedMotion } from '~/lib/world-motion'
import { shareAt } from './cloth'
import { useCorrectAnswer } from '~/components/experiences/world-kit/feedback'
import { closeGuess, PART, PIECE, say, stepName, tell, type Locale } from './copy'
import { Facts } from './Facts'
import { MORE, OTHERS, priceAt } from './layout'
import { BASE, euro, FAIR, GROUPS, PRICE, raise, sum, TOP, type Group } from './model'
import { ClothScene, type Spots } from './scene'
import { chalked, done, enter, LEAST, MOST, priced, publish, restore, START, STEPS, type State, type StepId } from './state'
import './styles/TShirtWorld.css'

const ID = 'tshirt-world'
const CHAPTER = { shirt: 'guess', guess: 'guess', split: 'cut', raise: 'price', wage: 'wage' } as const
type Chapter = (typeof CHAPTER)[StepId]
type Mark = Group | 'worker' | 'band' | 'chalk' | 'guess'
const GROUP_IDS = Object.keys(GROUPS) as Group[]

export function TShirtWorld({ controls }: { controls: ExperienceControls }) {
  const { locale } = useI18n()
  return <Table key={locale} locale={locale === 'zh' ? 'zh' : 'en'} controls={controls} />
}

function Table({ locale, controls }: { locale: Locale; controls: ExperienceControls }) {
  const line = useCallback((zh: string, en: string) => (locale === 'zh' ? zh : en), [locale])
  const incoming = useIncomingShareState(), reduced = useWorldReducedMotion()
  const [s, set] = useState(() => restore(incoming))
  const [facts, inspect] = useState(false)
  const root = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), scene = useRef<ClothScene | null>(null)
  const marks = useRef<Partial<Record<Mark, HTMLElement | null>>>({}), tag = useRef<HTMLDivElement>(null), tape = useRef<HTMLDivElement>(null), string = useRef<SVGGElement>(null)
  const spots = useRef<Spots | null>(null), held = useRef<number | null>(null), latest = useRef(s)
  latest.current = s

  // The scene says where things lie once per frame; the words and the tag follow it without going through React.
  const place = useCallback((now: Spots) => {
    spots.current = now
    const { at } = latest.current, box = root.current
    if (!box) return
    if (box.dataset.shape !== now.shape) box.dataset.shape = now.shape
    const px = (n: number) => `${n.toFixed(1)}px`
    const move = (el: HTMLElement | null | undefined, x: number, y: number, rest = '') => { if (el) { const to = `translate(${px(x)}, ${px(y)})${rest}`; if (el.style.transform !== to) el.style.transform = to } }
    const put = (id: Mark, point: readonly [number, number] | null | undefined, rest: string) => { if (point) move(marks.current[id], point[0], point[1], rest) }
    for (const id of GROUP_IDS) put(id, now.piece[id], ' translate(-50%, -50%)')
    put('band', now.band, ' translate(-100%, -50%)')
    put('worker', now.strip, now.strip[0] < 64 ? ` translateX(${px(-now.strip[0] + 10)})` : ' translateX(-50%)')
    if (at === 'guess') {
      const { at: [x, y], n, turn, edge } = now.chalk, gap = now.shape === 'wide' ? 54 : 47, room = now.shape === 'wide' ? 150 : 96
      // Beside the chalk on the shop's side, or on the other side once there is too little cloth left.
      const side = x + gap + room > Math.min(edge, now.w) ? -1 : 1
      move(marks.current.chalk, x, y, ` rotate(${turn.toFixed(1)}deg)`)
      // On that other side it moves in closer, or it hangs over the edge of the shirt on a phone.
      const off = side > 0 ? gap : -(gap - (latest.current.told ? 24 : 6))
      move(marks.current.guess, x + n[0] * off, y + n[1] * off, side > 0 ? ' translate(0, -50%)' : ' translate(-100%, -50%)')
    }
    move(tag.current, now.tag[0], now.tag[1], ` rotate(${now.turn.toFixed(1)}deg)`)
    if (tag.current) tag.current.style.opacity = now.show.toFixed(2)
    if (string.current) {
      // A cotton thread: it hangs a little slack and lies on the table, so it has a shadow beside it.
      const [a, b] = now.tie, [x, y] = now.tag, long = Math.hypot(x - a, y - b), sag = long * 0.16, mid = [(a + x) / 2 + (y - b) * 0.12, (b + y) / 2 + sag]
      const d = `M${a.toFixed(1)} ${b.toFixed(1)}Q${mid[0].toFixed(1)} ${mid[1].toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)}`
      if (string.current.dataset.d !== d) { string.current.dataset.d = d; for (const path of string.current.children) path.setAttribute('d', d) }
      string.current.style.opacity = now.show.toFixed(2)
    }
    if (tape.current && at === 'raise') {
      const { x, low, high } = now.tape, stamp = `${px(x)} ${px(high)} ${px(low - high)}`
      if (tape.current.dataset.stamp !== stamp) { tape.current.dataset.stamp = stamp; tape.current.style.transform = `translate(${px(x)}, ${px(high)}) translateX(-50%)`; tape.current.style.setProperty('--long', px(low - high)); tape.current.style.setProperty('--euro', px((low - high) / (TOP - PRICE))) }
    }
  }, [])

  useEffect(() => {
    if (!canvas.current) return
    let cloth: ClothScene
    try { cloth = new ClothScene(canvas.current, latest.current, { onFrame: place, onReady: () => root.current?.setAttribute('data-ready', '') }, reduced) } catch (error) { console.warn('tshirt-world', error); root.current?.setAttribute('data-plain', ''); return }
    scene.current = cloth
    return () => { scene.current = null; cloth.dispose() }
    // The scene is made once; later changes go through set().
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [place])
  useEffect(() => { scene.current?.setStill(reduced) }, [reduced])
  useLayoutEffect(() => { scene.current?.set(s) }, [s])
  useShareCapture(useCallback(() => scene.current?.capture() ?? null, []))

  // On an upright phone the shirt lies below the words, however many lines they take.
  const words = useMemo(() => tell(s, locale), [s, locale])
  useCorrectAnswer(s.at === 'guess' && s.told, s.guess !== null && closeGuess(s.guess / BASE.worker))
  useEffect(() => {
    const title = root.current?.querySelector<HTMLElement>('.wk-title'), box = root.current
    if (!title || !box) return
    const measure = () => scene.current?.room(title.offsetTop + title.offsetHeight)
    measure()
    const watch = new ResizeObserver(measure)
    watch.observe(title); watch.observe(box)
    return () => watch.disconnect()
  }, [words.title, words.text])

  // The address follows the table, and the browser's back button undoes a step.
  const packed = useShareableState({ state: publish(s) }), was = useRef(s.at), quiet = useRef(true)
  useEffect(() => {
    const path = location.pathname
    const back = () => {
      if (location.pathname !== path) return
      quiet.current = true; set(restore(decodeShareState(new URL(location.href).searchParams.get(SHARE_STATE_PARAM))))
    }
    window.addEventListener('popstate', back)
    return () => window.removeEventListener('popstate', back)
  }, [])
  useEffect(() => {
    const moved = was.current !== s.at
    was.current = s.at
    if (quiet.current) { quiet.current = false; return }
    const save = () => {
      const url = withShareState(location.href, packed)
      if (url === location.href) return
      try { history[moved ? 'pushState' : 'replaceState'](history.state, '', url) } catch { /* Sharing still works without it. */ }
    }
    if (moved) { save(); return }
    // While something is being dragged the address waits for the hand to rest.
    const timer = window.setTimeout(save, 250)
    return () => window.clearTimeout(timer)
  }, [packed, s.at])

  const sound = useWorldSounds(recordings)
  const touch = (part: keyof typeof recordings) => {
    haptic(part === 'fold' ? 'tap' : 'tick', .45)
    sound.play(part, .94)
  }
  const act = (next: (now: State) => State) => { controls.registerInteraction(); set(next) }
  const runner = useRef(0)
  const stop = () => { window.clearInterval(runner.current); runner.current = 0 }
  useEffect(() => stop, [])
  const go = (at: StepId) => { if (at !== s.at) touch('fold'); stop(); inspect(false); held.current = null; act(() => enter(at)) }
  const collector = useCollector(), drawn = useRef(false), cut = useRef(false)
  const guessAt = (euros: number) => {
    drawn.current = collector.manual
    act((now) => (now.at === 'guess' && !now.told ? { ...now, guess: chalked(euros) } : now))
  }
  const price = (euros: number, demo = false) => {
    stop()
    if (!demo && collector.manual && cut.current && s.at === 'raise' && priced(euros) > s.price && priced(euros) >= PRICE + 5) {
      cut.current = false
      void collector.give({ id: 'tshirt-world' })
    }
    act((now) => (now.at === 'raise' ? { ...now, price: priced(euros) } : now))
  }
  // For anyone who has not touched the tag, the button pulls it up.
  const pull = () => {
    touch('tag')
    stop()
    if (reduced) return price(TOP, true)
    controls.registerInteraction()
    runner.current = window.setInterval(() => {
      if (latest.current.at !== 'raise' || latest.current.price >= TOP) return stop()
      set((now) => ({ ...now, price: priced(now.price + Math.max(0.3, (TOP + 2 - now.price) * 0.055)) }))
    }, 30)
  }
  const show: Partial<Record<StepId, () => void>> = {
    guess: () => {
      if (collector.manual && drawn.current && s.guess !== null) cut.current = true
      drawn.current = false
      act((now) => ({ ...now, told: true }))
    }, raise: pull, wage: () => act((now) => ({ ...now, climb: true })),
  }

  // The chalk goes wherever a finger lands on the cloth; the tag has to be taken by hand, or the tape touched.
  const local = (event: PointerEvent) => { const box = root.current!.getBoundingClientRect(); return [event.clientX - box.left, event.clientY - box.top] as const }
  const chalkTo = (event: PointerEvent) => { const [x, y] = local(event), at = scene.current?.pattern(x, y); if (at) guessAt(shareAt(at[0], at[1]) * PRICE) }
  const drawing = s.at === 'guess' && !s.told
  const chalk = {
    onPointerDown: (event: PointerEvent) => { if (!drawing || event.button > 0) return; event.currentTarget.setPointerCapture(event.pointerId); held.current = 0; touch('cotton'); chalkTo(event) },
    onPointerMove: (event: PointerEvent) => { if (drawing && held.current !== null) chalkTo(event) },
    onPointerUp: () => { held.current = null }, onPointerCancel: () => { held.current = null },
  }
  const pulled = (event: PointerEvent) => { const at = scene.current?.pattern(0, local(event)[1] - (held.current ?? 0)); if (at && spots.current) price(priceAt(at[1], spots.current.shape)) }
  const pulling = (whole: boolean) => ({
    onPointerDown: (event: PointerEvent) => {
      if (s.at !== 'raise' || event.button > 0) return
      event.currentTarget.setPointerCapture(event.pointerId)
      touch('tag')
      held.current = whole ? 0 : local(event)[1] - (spots.current?.tag[1] ?? 0); if (whole) pulled(event)
    },
    onPointerMove: (event: PointerEvent) => { if (held.current !== null && s.at === 'raise') pulled(event) },
    onPointerUp: () => { held.current = null }, onPointerCancel: () => { held.current = null },
  })
  const keys = (value: number, least: number, most: number, small: number, large: number, to: (value: number) => void) => (event: KeyboardEvent) => {
    const next = { ArrowUp: value + small, ArrowRight: value + small, ArrowDown: value - small, ArrowLeft: value - small, PageUp: value + large, PageDown: value - large, Home: least, End: most }[event.key]
    if (next === undefined || event.altKey || event.ctrlKey || event.metaKey) return
    event.preventDefault(); touch(s.at === 'raise' ? 'tag' : 'cotton'); to(next)
  }
  const open = (group: Group | null) => act((now) => (now.at === 'split' ? { ...now, open: now.open === group ? null : group } : now))
  const guess = s.guess ?? START, tagged = Math.round(s.price), bill = raise(tagged)
  const amount = s.at === 'wage' ? (s.climb ? `+${euro(MORE)}` : euro(FAIR.worker)) : euro(BASE.worker)
  const total = s.at === 'wage' ? PRICE + MORE + (s.climb ? OTHERS : 0) : tagged
  const known = !(s.at === 'shirt' || drawing)

  const steps: Step<Chapter>[] = STEPS.map((at) => ({ id: at, chapter: CHAPTER[at], title: stepName(at, locale), enter: () => go(at), ...(show[at] ? { show: show[at] } : {}), seconds: 7 }))
  const chapters = [
    { id: 'guess' as const, label: line('猜一猜', 'Guess'), icon: TShirt },
    { id: 'cut' as const, label: line('剪开', 'Cut'), icon: Scissors },
    { id: 'price' as const, label: line('涨价', 'Price'), icon: Tag },
    { id: 'wage' as const, label: line('涨工资', 'Pay'), icon: HandCoins },
  ]
  const mark = (id: Mark) => (el: HTMLElement | null) => { marks.current[id] = el }

  return (
    <WorldStage id={ID} label={line('一件 T 恤的钱', 'Where a T-shirt’s price goes')} controls={controls} shade="none">
      <div ref={root} className="tsw" data-at={s.at} data-drawing={drawing || undefined} data-moved={s.at === 'raise' && s.price > PRICE ? '' : undefined} lang={locale === 'zh' ? 'zh-CN' : 'en'}>
        <canvas ref={canvas} className="tsw-table" role="img" {...chalk}
          onPointerMove={(event) => { chalk.onPointerMove(event); const [x] = local(event); scene.current?.lean(Math.max(-1, Math.min(1, (x / (root.current?.clientWidth || 1)) * 2 - 1))) }}
          onClick={(event) => { if (s.at !== 'split') return; const box = root.current!.getBoundingClientRect(), hit = scene.current?.under(event.clientX - box.left, event.clientY - box.top); const id = hit?.id; set((now) => ({ ...now, open: id && id in GROUPS && now.open !== id ? (id as Group) : null })) }}
          aria-label={line('米白桌布上平铺着一件蓝色 T 恤，标价 ' + euro(total) + '。' + (known ? '工人的工资是红色的一条，' + amount + '。' : ''), `A blue T-shirt lying on a white tablecloth, priced ${euro(total)}. ${known ? `The workers’ pay is the red strip, ${amount}.` : ''}`)} />

        {s.at === 'raise' && (
          <div ref={tape} className="tsw-tape" aria-hidden="true" {...pulling(true)}>
            <i />{[30, 40, 50, 60].map((n) => <span key={n} style={{ bottom: `calc(var(--euro) * ${n - PRICE})` }}>{n}</span>)}
          </div>
        )}
        <svg className="tsw-string" aria-hidden="true"><g ref={string}><path /><path /></g></svg>
        <div ref={tag} className="tsw-tag" {...pulling(false)}
          {...(s.at === 'raise' ? { role: 'slider', tabIndex: 0, 'aria-orientation': 'vertical' as const, 'aria-label': line('标价', 'Price tag'), 'aria-valuemin': PRICE, 'aria-valuemax': TOP, 'aria-valuenow': tagged, 'aria-valuetext': euro(tagged), onKeyDown: keys(tagged, PRICE, TOP, 1, 5, price), 'data-experience-overlay': 'true' } : {})}>
          <svg viewBox="0 0 100 124" aria-hidden="true">
            <path className="tsw-card" fillRule="evenodd" d="M27 2h46a6 6 0 0 1 4.6 2.2l18 21.6A6 6 0 0 1 97 29.6V116a6 6 0 0 1-6 6H9a6 6 0 0 1-6-6V29.6a6 6 0 0 1 1.4-3.8l18-21.6A6 6 0 0 1 27 2ZM50 12.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11Z" />
            <circle className="tsw-eye" cx="50" cy="18" r="7.2" />
          </svg>
          <p>{total !== PRICE && s.at === 'wage' && <s>{euro(PRICE)}</s>}<b><small>€</small>{total % 1 ? total.toFixed(2) : total}</b></p>
          {s.at === 'raise' && <em aria-hidden="true" />}
        </div>

        {drawing && (
          <div ref={mark('chalk')} className="tsw-chalk" role="slider" tabIndex={0} aria-label={line('工人那一块值多少', 'How much the workers’ piece is worth')} aria-valuemin={LEAST} aria-valuemax={MOST} aria-valuenow={guess} aria-valuetext={euro(guess)}
            data-idle={s.guess === null || undefined} data-experience-overlay="true" onKeyDown={keys(guess, LEAST, MOST, guess < 1 ? 0.05 : guess < 5 ? 0.1 : 0.5, 2, guessAt)} {...chalk}>
            <svg viewBox="0 0 44 44" aria-hidden="true"><path d="M22 4c3 0 5 1.5 6.5 4l11 19c3 5.2.5 11-5.5 12-8 1.4-16 1.4-24 0-6-1-8.5-6.8-5.5-12l11-19C17 5.5 19 4 22 4Z" /><path d="M22 13c1.5 0 2.5.8 3.3 2.2l6.2 10.8c1.6 2.8.2 5.3-2.7 5.7-4.5.6-9.1.6-13.6 0-2.9-.4-4.3-2.9-2.7-5.7l6.2-10.8C19.5 13.8 20.5 13 22 13Z" /></svg>
          </div>
        )}
        {s.at === 'guess' && (drawing || s.guess !== null) && <div ref={mark('guess')} className="tsw-mark tsw-bet" aria-hidden={drawing || undefined}><span>{drawing ? line('给工人', 'For workers') : line('你猜的', 'Your guess')}</span><b>{euro(guess)}</b></div>}
        {s.at === 'split' && GROUP_IDS.map((id) => (
          <button key={id} type="button" ref={mark(id)} className="tsw-mark tsw-piece" data-piece={id} aria-pressed={s.open === id} data-experience-overlay="true" onClick={() => open(id)}>
            <span>{say(PIECE[id], locale)}</span><b>{euro(sum(BASE, GROUPS[id]))}</b>
          </button>
        ))}
        {s.at === 'raise' && <div ref={mark('shop')} className="tsw-mark tsw-piece" data-piece="shop"><span>{say(PIECE.shop, locale)}</span><b>{euro(bill.shop)}</b></div>}
        {s.at === 'wage' && s.climb && <div ref={mark('band')} className="tsw-mark tsw-band"><span>{line('别人', 'Everyone else')}</span><b>+{euro(OTHERS)}</b></div>}
        {known && <div key={`${s.at}${s.climb}`} ref={mark('worker')} className="tsw-mark tsw-worker"><span>{say(PIECE.worker, locale)}</span><b>{amount}</b></div>}

        <WorldTitle key={`${s.at}${s.told}${s.climb}${s.open}${s.at === 'raise' && s.price >= PRICE + 5}`} opening={s.at === 'shirt'} title={words.title} text={words.text}
          more={words.parts && <ul className="tsw-parts">{words.parts.map((part) => <li key={part} data-part={part}><span>{say(PART[part], locale)}</span><b>{euro(BASE[part])}</b></li>)}</ul>}>
          {drawing && s.guess !== null && <Action outline icon={Scissors} onClick={show.guess!}>{line('就剪这里', 'Cut here')}</Action>}
          {s.at === 'wage' && <Action outline icon={HandCoins} onClick={() => act((now) => ({ ...now, climb: !now.climb }))}>{s.climb ? line('只涨工资', 'Pay only') : line('别人也跟着加价呢？', 'What if everyone adds a markup?')}</Action>}
        </WorldTitle>
        {facts && <Facts locale={locale} onClose={() => inspect(false)} />}
      </div>
      <Tools>
        <Tool icon={Info} label={line('这些数字怎么来的', 'Where the numbers come from')} pressed={facts} onClick={() => inspect((now) => !now)} />
        <Tool icon={ArrowCounterClockwise} label={line('重来', 'Start over')} onClick={() => go('shirt')} />
      </Tools>
      <StepBar world={ID} label={line('一步一步看', 'Step by step')} chapters={chapters} steps={steps} now={s.at} shown={done(s)} />
    </WorldStage>
  )
}
