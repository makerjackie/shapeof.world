import { useCollector } from '~/components/cabinet/collect'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowClockwise, ArrowsClockwise, CloudSnow, HandPointing, Hexagon, Plant, Play, Question, ShareNetwork, Snowflake as Flakes, Star, X } from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useArrivedFromShare, useIncomingShareState, useShareableState, useShareCapture } from '~/components/experiences/useShareableState'
import { Action, Card, Hint, StepBar, Tool, Tools, Transport, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { useI18n } from '~/i18n'
import { useExperienceI18n } from '~/i18n/experience'
import { haptic } from '~/lib/app-bridge'
import { readNumber, readOption, readPattern } from '~/lib/share-state'
import { useSiteBgm } from '~/lib/site-bgm'
import { useWorldReducedMotion, worldPrefersReducedMotion } from '~/lib/world-motion'
import { Flake } from './flake'
import { chance, decodeSky, encodeSky, LIFE, settle, SKY_CODE, weatherAt, type Sky, type Weather } from './life'
import { apartSkies, HERO, realFlake } from './samples'
import { SkyPad } from './SkyPad'
import { Air } from './sound'
import { still, Theatre, type Live, type Mark, type ModeId } from './theatre'
import { alikePages, armWords, endWords, fallWords, givenWords, kindOf, kindWords, netWords, pickedWords, readWords, realWords, sameWords, sixPages, thrownWords, whyPages, type Arms } from './words'
import './styles/snowflake.css'

const MODES = ['watch', 'grow', 'inside', 'arms', 'fall'] as const, ARMS = ['same', 'apart', 'real'] as const
/** Minutes of a crystal's life in one second. */
const WATCH = 2.1, RAISE = 0.72, REPLAY = 4.2
type Fact = [name: string, value: string | number, unit: string]
type Sheet = { of: 'why' | 'alike' | 'six'; at: number } | null
type Raise = { sky: Sky; clock: number; on: boolean; given: boolean; wind: Sky | null; weather?: 'set' | 'sampled' | 'automatic' }

export function Snowflake({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n(), english = useI18n().locale === 'en', incoming = useIncomingShareState(), arrived = useArrivedFromShare(), calm = useWorldReducedMotion()
  const given = readPattern(incoming, 'sky', SKY_CODE, '')
  const live = useRef<Live>(null as unknown as Live), raise = useRef<Raise>(null as unknown as Raise)
  if (!live.current) {
    const quiet = worldPrefersReducedMotion(), mode = readOption(incoming, 'mode', MODES, given ? 'grow' : 'watch'), at = readNumber(incoming, 'age', -1, { min: -1, max: LIFE }), age = at < 0 ? (quiet ? LIFE : 2) : at
    live.current = { mode, age: mode === 'watch' ? age : quiet ? LIFE : 0, playing: !quiet && at < 0, deep: mode === 'inside' && quiet ? 1 : 0, picked: -1, hand: still(), still: quiet }
    raise.current = { sky: given ? decodeSky(given) : mode === 'grow' ? [settle({ temp: -15, wet: 0.5 })] : [], clock: 0, on: mode === 'grow', given: !!given, wind: null }
  }
  const [ui, show] = useState<Live>(() => ({ ...live.current })), [opening, setOpening] = useState(ui.mode === 'watch' && !arrived), [arms, setArms] = useState<Arms>(() => readOption(incoming, 'arms', ARMS, 'same')), [real, setReal] = useState(0)
  const [pad, setPad] = useState<Weather>({ temp: -15, wet: 0.5 }), padNow = useRef(pad), [mark, setMark] = useState<Mark | null>(null), [sheet, setSheet] = useState<Sheet>(null), [trail, setTrail] = useState<Sky>(raise.current.sky), [thrown, setThrown] = useState(0), [steered, setSteered] = useState(false), [grown, setGrown] = useState(0), [caught, setCaught] = useState(false), [size, setSize] = useState({ across: 0, along: 0 })
  const change = useCallback((patch: Partial<Live>) => { Object.assign(live.current, patch); show({ ...live.current }) }, [])
  useEffect(() => { live.current.still = calm }, [calm])
  const code = encodeSky(trail)
  useShareableState({ state: { mode: ui.mode, ...(ui.mode === 'watch' ? (ui.playing ? {} : { age: Math.round(ui.age * 10) / 10 }) : ui.mode === 'grow' && code ? { sky: code } : ui.mode === 'arms' ? { arms } : {}) } })

  const host = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), theatre = useRef<Theatre | null>(null), pin = useRef<HTMLDivElement>(null), tips = useRef<HTMLDivElement>(null), [broken, setBroken] = useState(false)
  const own = useRef<{ hero?: Flake; mine?: Flake; same?: Flake; apart?: Flake; real?: Flake }>({})
  useShareCapture(useCallback(() => theatre.current?.snapshot() ?? null, []))
  useEffect(() => { if (theatre.current) theatre.current.opening = opening }, [opening])

  // The speaker button in the top bar also works for this world's sound, which takes the place of the site's music.
  const { muted } = useSiteBgm(), sound = useRef<Air | null>(null), quiet = useRef(muted)
  useEffect(() => { quiet.current = muted; if (muted) sound.current?.setOn(false); else sound.current?.start() }, [muted])
  useEffect(() => {
    const player = sound.current = new Air(), wake = () => { if (!quiet.current) player.start() }
    window.addEventListener('pointerup', wake); window.addEventListener('keydown', wake)
    return () => { window.removeEventListener('pointerup', wake); window.removeEventListener('keydown', wake); player.dispose(); sound.current = null }
  }, [])

  /** Puts the crystal of a view on show, growing it first if need be. */
  const stage = useCallback((mode: ModeId, which: Arms, number: number, fresh = false) => {
    const t = theatre.current, o = own.current; if (!t) return
    if (mode === 'watch' || mode === 'inside' || mode === 'fall') t.show(o.hero ??= new Flake(t.growers, [decodeSky(HERO)]))
    else if (mode === 'grow') { if (fresh || !o.mine) { const old = o.mine; o.mine = new Flake(t.growers, [raise.current.sky], undefined, raise.current.sky.length || 1); t.show(o.mine); if (old) setTimeout(() => old.dispose(), 600) } else t.show(o.mine) }
    else if (which === 'same') t.show(o.same ??= new Flake(t.growers, [chance(18, -14.5, 4)]))
    else if (which === 'apart') t.show(o.apart ??= new Flake(t.growers, apartSkies()))
    else { const old = o.real; o.real = realFlake(t.growers, number); t.show(o.real); if (old) setTimeout(() => old.dispose(), 600) }
    t.twin = mode === 'arms' && which === 'real' && number % realWords.length === 2
  }, [])

  const collector = useCollector()
  const told = useRef(0)
  const tick = useCallback((delta: number) => {
    const l = live.current, t = theatre.current, r = raise.current; if (!t) return
    if (l.mode === 'grow') {
      const f = own.current.mine
      if (f && r.on) {
        const last = Math.floor(r.clock); r.clock = Math.min(LIFE, f.ready, r.clock + delta * (r.given ? REPLAY : RAISE)); l.age = r.clock
        if (r.wind && !r.given) { const w = r.wind[Math.min(LIFE - 1, Math.floor(r.clock + 0.3))]; padNow.current = { temp: padNow.current.temp + (w.temp - padNow.current.temp) * Math.min(1, delta * 4), wet: padNow.current.wet + (w.wet - padNow.current.wet) * Math.min(1, delta * 4) }; setPad(padNow.current) }
        // Each minute the weather on the map is written down; the crystal then grows through it.
        if (!r.given && r.sky.length < LIFE && r.clock + 0.3 >= r.sky.length) {
          if (r.weather === 'set') {
            const now = settle(padNow.current), prior = r.sky[r.sky.length - 1]
            r.weather = prior.temp !== now.temp || prior.wet !== now.wet ? 'sampled' : undefined
          }
          r.sky = [...r.sky, settle(padNow.current)]; f.feed(r.sky, r.sky.length); setTrail(r.sky)
        }
        if (Math.floor(r.clock) !== last) { haptic('tick', 0.5); const w = weatherAt(r.sky, r.clock); sound.current?.chime(w.temp, w.wet); if (r.given) { padNow.current = w; setPad(w) } }
        if (r.clock >= LIFE) {
          r.on = false; show({ ...l })
          if (r.weather === 'sampled' && !r.given && !r.wind) {
            void collector.give({ id: 'snowflake', crystal: {
              sky: encodeSky(r.sky), thickness: f.cells.texture.image.data!, wide: f.cells.wide,
            } })
          }
        }
      }
    } else if (l.mode === 'inside') { if (l.playing) { l.deep = Math.min(1, l.deep + delta / 6.5); if (l.deep >= 1) l.playing = false } }
    else if (l.mode === 'arms' || l.mode === 'watch') { if (l.playing) { const was = Math.floor(l.age); l.age = Math.min(LIFE, l.age + delta * (l.mode === 'arms' ? 3.2 : WATCH) * (l.age < 4 ? 0.8 : 1), Math.max(l.age, t.shown?.ready ?? 0)); if (Math.floor(l.age) !== was && l.mode === 'watch') { const w = weatherAt(decodeSky(HERO), l.age); sound.current?.chime(w.temp, w.wet) } if (l.age >= LIFE) l.playing = false } }
    sound.current?.update(l.mode === 'fall' ? 1 : 0.55); told.current += delta
    if (told.current > 0.1) { told.current = 0; show(old => (old.age === l.age && old.playing === l.playing && old.deep === l.deep && old.picked === l.picked ? old : { ...l })); if (l.mode === 'fall') setGrown(t.storm.grown); const { across, along } = t; setSize(old => (Math.abs(old.across - across) + Math.abs(old.along - along) < 0.005 ? old : { across, along })) }
  }, [collector])

  useEffect(() => {
    let t: Theatre
    try { t = theatre.current = new Theatre(canvas.current!, host.current!, live.current) } catch (error) { console.error(error); setBroken(true); return }
    t.opening = live.current.mode === 'watch' && !arrived; t.onTick = tick; t.onMark = setMark; t.onPick = index => { setCaught(true); change({ picked: index, hand: still() }) }; t.onThrow = () => { haptic('tick'); setThrown(n => n + 1); sound.current?.chime(-4 - Math.random() * 20, 1) }
    t.onPlace = (spot, six) => {
      if (pin.current) { pin.current.style.visibility = spot ? 'visible' : 'hidden'; if (spot) pin.current.style.transform = `translate(${spot[0].toFixed(1)}px, ${spot[1].toFixed(1)}px)` }
      if (tips.current) [...tips.current.children].forEach((c, k) => { const p = six[k], e = c as HTMLElement; e.style.visibility = p ? 'visible' : 'hidden'; if (p) e.style.transform = `translate(${p[0].toFixed(1)}px, ${p[1].toFixed(1)}px) translate(-50%, -50%)` })
    }
    stage(live.current.mode, readOption(incoming, 'arms', ARMS, 'same'), 0); if (live.current.mode === 'fall') t.storm.prepare()
    // The snowfall takes a while to grow; it starts once the first crystal is done.
    const later = setTimeout(() => t.storm.prepare(), 14000)
    return () => { clearTimeout(later); t.dispose(); theatre.current = null; for (const f of Object.values(own.current)) f?.dispose(); own.current = {} }
  }, [tick, change, stage, arrived, incoming])

  const throwing = useRef<number[]>([]), hush = () => { for (const id of throwing.current) clearTimeout(id); throwing.current = [] }
  useEffect(() => hush, [])
  /** Goes the rest of the way in, then tosses in a handful. */
  const handful = () => {
    hush(); if (live.current.deep < 1) change({ deep: 1, playing: false })
    for (let k = 0; k < 24; k++) throwing.current.push(window.setTimeout(() => { const n = theatre.current?.net, a = Math.random() * 6.283; n?.throwAt(Math.cos(a) * 30, Math.sin(a) * 30); setThrown(c => c + 1) }, k * 90))
  }
  const catchOne = () => { const n = theatre.current?.pickOne() ?? -1; setCaught(true); if (n >= 0) change({ picked: n, hand: still() }) }

  const enter = (mode: ModeId) => {
    hush(); setSheet(null); setOpening(false); if (mode === live.current.mode) return
    theatre.current?.forget(); const fresh = { mode, hand: still(), picked: -1 }
    if (mode === 'grow') { const r = raise.current; if (!r.sky.length) again(); else { change({ ...fresh, age: r.clock }); r.on = r.clock < LIFE; stage('grow', arms, real) } if (live.current.mode !== 'grow') change(fresh); return }
    if (mode === 'inside') change({ ...fresh, age: LIFE, deep: calm ? 1 : 0, playing: !calm })
    else if (mode === 'fall') { theatre.current?.storm.prepare(); change({ ...fresh, age: LIFE, playing: false }) }
    else change({ ...fresh, age: calm || (mode === 'watch') ? LIFE : 2, playing: !calm && mode === 'arms' })
    stage(mode, arms, real)
  }
  const watch = (open: boolean) => { enter('watch'); setOpening(open); theatre.current?.forget(); change({ age: calm ? LIFE : open ? 2 : 0, playing: !calm, hand: still() }) }
  /** A new speck of ice, starting in the weather the dot is on. */
  const again = (wind = false) => { raise.current = { sky: [settle(padNow.current)], clock: 0, on: true, given: false, weather: wind ? 'automatic' : undefined, wind: wind ? chance(Math.floor(Math.random() * 1e6), -14, 4.5) : null }; setTrail(raise.current.sky); theatre.current?.forget(); change({ mode: 'grow', age: 0, hand: still(), picked: -1 }); stage('grow', arms, real, true) }
  const tab = (which: Arms) => { enter('arms'); setArms(which); theatre.current?.forget(); change({ age: calm ? LIFE : 2, playing: !calm }); stage('arms', which, real) }
  const another = () => { const n = real + 1; setReal(n); theatre.current?.forget(); change({ age: calm ? LIFE : 6, playing: !calm }); stage('arms', 'real', n) }
  const share = () => host.current?.closest('.experience-page')?.querySelector<HTMLButtonElement>('.experience-share-button')?.click()
  const degrees = (w: Weather) => `${tx('零下')} ${Math.round(-w.temp)} ${tx('度')}`, minute = (v: number) => [tx('第'), Math.floor(v), english ? '' : tx('分钟')].join(' ').trim(), mm = (v: number) => (v < 0.1 ? v.toFixed(2) : v.toFixed(1)), t = theatre.current

  const here = ui.mode === 'watch' ? (opening ? 'open' : 'watch') : ui.mode === 'arms' ? arms : ui.mode
  const shown = here === 'inside' ? thrown > 0 : here === 'grow' ? steered || raise.current.given || ui.age >= LIFE - 0.01 : here === 'fall' ? caught : true
  const line: Step<ModeId>[] = [
    { id: 'open', chapter: 'inside', title: tx('雪花为什么都是六个角？'), enter: () => watch(true) },
    { id: 'inside', chapter: 'inside', title: tx('水分子手拉手，拉成六边形'), enter: () => { setThrown(0); enter('inside') }, show: handful, seconds: 13 },
    { id: 'watch', chapter: 'watch', title: tx('它身上记着走过的天气'), enter: () => watch(false), seconds: 20 },
    { id: 'grow', chapter: 'grow', title: tx('养一片你自己的'), enter: () => { setSteered(false); enter('grow') }, show: () => { setSteered(true); again(true) }, seconds: 24 },
    { id: 'same', chapter: 'arms', title: tx('六个角没有商量过'), enter: () => tab('same'), seconds: 14 },
    { id: 'apart', chapter: 'arms', title: tx('要是六个角各遇各的天气'), enter: () => tab('apart'), seconds: 14 },
    { id: 'real', chapter: 'arms', title: tx('真的雪花，大多歪歪扭扭'), enter: () => { setReal(0); tab('real') }, seconds: 14 },
    { id: 'fall', chapter: 'fall', title: tx('每一片都不一样'), enter: () => { setCaught(false); enter('fall'); change({ picked: -1, hand: still() }) }, show: catchOne },
  ]

  return (
    <WorldStage id="snowflake" label={tx('雪花为什么都是六个角？')} controls={controls} shade="side">
      <div ref={host} className="sf-stage" data-mode={ui.mode}><canvas ref={canvas} aria-hidden="true" /></div>
      {broken && <p className="sf-broken" role="status">{tx('这台设备画不出三维画面，换一个新一点的浏览器试试。')}</p>}
      <div ref={pin} className="sf-pin" data-experience-overlay="true" style={{ visibility: 'hidden' }}><i />{mark && <span>{minute(mark.minute)} · {degrees(mark.weather)}</span>}</div>
      {ui.mode === 'arms' && arms !== 'real' && <div ref={tips} className="sf-tips" data-experience-overlay="true" aria-hidden="true">{tipLabels()}</div>}
      {ui.mode === 'watch' && watchView()}
      {ui.mode === 'grow' && growView()}
      {ui.mode === 'inside' && insideView()}
      {ui.mode === 'arms' && armsView()}
      {ui.mode === 'fall' && fallView()}
      {sheet && sheetView(sheet)}
      <StepBar world="snowflake" label={tx('选择体验')} steps={line} now={here} shown={shown} chapters={[
        { id: 'inside', label: tx('钻进去'), icon: Hexagon }, { id: 'watch', label: tx('看它长'), icon: Flakes }, { id: 'grow', label: tx('养一片'), icon: Plant }, { id: 'arms', label: tx('六个角'), icon: Star }, { id: 'fall', label: tx('下雪'), icon: CloudSnow },
      ]} />
      <Hint>{tx(ui.mode === 'inside' ? '点一下，扔一个水分子' : ui.mode === 'fall' && ui.picked < 0 ? '点一片，凑近看' : '拖动转一转 · 点冰上任何地方')}</Hint>
      <Tools><Tool icon={ArrowClockwise} label={tx('视角复位')} onClick={() => change({ hand: still() })} /></Tools>
    </WorldStage>
  )

  function watchView() {
    if (opening) return (
      <WorldTitle opening kicker={tx('一片雪花的半小时')} title={tx('雪花为什么都是六个角？').replace('为什么', '为什么\u200b')} text={tx('答案藏在冰里。钻进去，看水分子怎么手拉手。')} />
    )
    const w = weatherAt(decodeSky(HERO), ui.age), done = ui.age >= LIFE - 0.05, words = done ? readWords : kindWords[ui.age < 1.5 ? 'speck' : kindOf(w)]
    return (
      <>
        <WorldTitle key={words.title} title={tx(words.title)} text={tx(words.text)}>
          <Facts items={[[tx('那一刻的天气'), degrees(w), ''], [tx('从角到角'), mm(size.across), tx('毫米')]]} />
        </WorldTitle>
        <Transport label={tx('长了多久')} value={ui.age} max={LIFE} step={0.05} onChange={age => { theatre.current?.forget(); change({ age, playing: false }) }} playing={ui.playing} onPlay={() => { theatre.current?.forget(); change(live.current.age >= LIFE - 0.05 ? { age: 0, playing: true } : { playing: !live.current.playing }) }} playLabel={tx(ui.playing ? '暂停' : '播放')} start={tx('在云里')} end={tx('落地')} readout={minute(ui.age)} />
      </>
    )
  }

  function growView() {
    const r = raise.current, done = ui.age >= LIFE - 0.01, words = r.given && !done ? givenWords : done ? (r.given ? sameWords : endWords[own.current.mine?.shape ?? 'star']) : ui.age < 1.2 ? kindWords.speck : kindWords[kindOf(weatherAt(r.sky, ui.age))], long = size.along > size.across * 1.3
    return (
      <>
        <WorldTitle title={tx(words.title)} text={tx(words.text)}>
          <Facts items={[[tx(long ? '有多长' : '从角到角'), mm(long ? size.along : size.across), tx('毫米')]]} />
          {done && !r.given && <Action outline icon={ShareNetwork} onClick={share}>{tx('把这一片发给别人')}</Action>}
          {r.given && <Action outline icon={ArrowsClockwise} onClick={() => again()}>{tx('养一片你自己的')}</Action>}
          {!r.given && <Action icon={Question} onClick={() => setSheet({ of: 'why', at: 0 })}>{tx('为什么会变')}</Action>}
        </WorldTitle>
        <SkyPad value={pad} trail={trail} age={ui.age} playing={r.on} blowing={!!r.wind} asking={!r.given && !steered} onChange={w => {
          const previous = settle(padNow.current), next = settle(w)
          setSteered(true); padNow.current = w; setPad(w); r.wind = null
          const fresh = r.given || r.clock >= LIFE
          if (fresh) again()
          // A pointer just after the last sample cannot claim that crystal.
          const growth = raise.current
          if (!collector.manual || growth.weather === 'automatic' || growth.weather === 'sampled') return
          if (fresh && (next.temp !== previous.temp || next.wet !== previous.wet)) growth.weather = 'sampled'
          else if (growth.sky.length < LIFE) growth.weather = 'set'
        }} done={done} onPlay={() => { if (r.clock >= LIFE) again(); else { r.on = !r.on; show({ ...live.current }) } }} onWind={() => { setSteered(true); if (r.given || r.clock >= LIFE) again(true); else { r.weather = 'automatic'; r.wind = r.wind ? null : chance(Math.floor(Math.random() * 1e6), -14, 4.5); show({ ...live.current }) } }} />
      </>
    )
  }

  function insideView() {
    const times = t?.times ?? 1, words = thrown ? thrownWords : netWords, digits = Math.max(0, Math.floor(Math.log10(times)) - 1), round = Math.round(times / 10 ** digits) * 10 ** digits
    return (
      <>
        <WorldTitle key={words.title} title={tx(words.title)} text={tx(words.text)}>
          <Facts items={[[tx('放大了'), english ? round.toLocaleString('en-US') : round >= 1e4 ? `${(round / 1e4).toLocaleString('zh-CN')} 万` : String(round), tx('倍')], ...(thrown ? [[tx('你扔进去的'), thrown, tx('个')] as Fact] : [])]} />
          {thrown > 0 && <Action outline icon={HandPointing} onClick={handful}>{tx('再扔一把')}</Action>}
          <Action icon={Question} onClick={() => setSheet({ of: 'six', at: 0 })}>{tx('谁先问的？')}</Action>
        </WorldTitle>
        <Transport label={tx('放大')} value={ui.deep} onChange={deep => change({ deep, playing: false })} start={tx('一片雪花')} end={tx('水分子')} note={thrown > 2 ? tx('一秒扔一个，要扔三百多亿年，才够拼成一片小雪花') : undefined} />
      </>
    )
  }

  function armsView() {
    const words = arms === 'real' ? realWords[real % realWords.length] : armWords[arms]
    return (
      <>
        <WorldTitle key={words.title} title={tx(words.title)} text={tx(words.text)}>
          <Action outline icon={arms === 'real' ? ArrowsClockwise : Play} onClick={() => (arms === 'real' ? another() : change({ age: calm ? LIFE : 2, playing: !calm }))}>{tx(arms === 'real' ? '再捡一片' : '再长一遍')}</Action>
        </WorldTitle>
      </>
    )
  }
  /** The weather at each of the six tips at this moment. */
  function tipLabels() { const skies = own.current[arms === 'apart' ? 'apart' : 'same']?.skies ?? []; return Array.from({ length: 6 }, (_, k) => { const sky = skies[skies.length === 1 ? 0 : k]; return <span key={k} style={{ visibility: 'hidden' }}>{sky ? `−${(-weatherAt(sky, ui.age).temp).toFixed(1)}°` : ''}</span> }) }

  function fallView() {
    const near = ui.picked >= 0, words = near ? pickedWords : fallWords
    return (
      <WorldTitle key={words.title} title={tx(words.title)} text={tx(words.text)}>
        {!near && <Facts items={[[tx('已经长出来'), grown, tx('片')]]} />}
        {near && <Action outline icon={X} onClick={() => { theatre.current?.forget(); change({ picked: -1, hand: still() }) }}>{tx('放它回去')}</Action>}
        <Action icon={Question} onClick={() => setSheet({ of: 'alike', at: 0 })}>{tx('真的没有两片一样？')}</Action>
      </WorldTitle>
    )
  }

  function sheetView({ of, at }: NonNullable<Sheet>) {
    const all = { why: whyPages, alike: alikePages, six: sixPages }[of], page = all[at], turn = (by: number) => setSheet({ of, at: (at + by + all.length) % all.length })
    return (
      <Card kicker={`${at + 1} / ${all.length}`} title={tx(page.title)} onClose={() => setSheet(null)} closeLabel={tx('关闭')} onPrevious={() => turn(-1)} onNext={() => turn(1)} previousLabel={tx('上一个')} nextLabel={tx('下一个')}>
        <p>{tx(page.text)}</p>{page.url && <a href={page.url} target="_blank" rel="noreferrer">{tx(page.source!)}</a>}
      </Card>
    )
  }
}

function Facts({ items }: { items: Fact[] }) {
  return <dl className="sf-facts">{items.map(([name, value, unit]) => <div key={name}><dt>{name}</dt><dd>{value}{unit && <small>{unit}</small>}</dd></div>)}</dl>
}
