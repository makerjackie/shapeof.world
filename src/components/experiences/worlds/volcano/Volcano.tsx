import { useCollector } from '~/components/cabinet/collect'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowClockwise, ArrowDown, ArrowFatLinesUp, Drop, Mountains, Question, Ruler } from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useArrivedFromShare, useIncomingShareState, useShareableState, useShareCapture } from '~/components/experiences/useShareableState'
import { Action, Card, Hint, StepBar, Tool, Tools, Transport, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { useI18n } from '~/i18n'
import { useExperienceI18n } from '~/i18n/experience'
import { readBoolean, readNumber, readOption } from '~/lib/share-state'
import { getSiteBgmController, useSiteBgm } from '~/lib/site-bgm'
import { useWorldReducedMotion, worldPrefersReducedMotion } from '~/lib/world-motion'
import mapA from './art/a.webp?url'
import mapB from './art/b.webp?url'
import landUrl from './art/land.bin?url'
import { climb, cubeSide, DEEP, eruption, ERUPTION_IDS, kindOf, lidPressure, depthOf, pipeAt, pressureAt, steam, under } from './model'
import { Sound } from './sound'
import { ahead, OPENS, Theatre, VIEWS, type Live, type News, type Tag, type View } from './theatre'
import { deepWords, eruptWords, lidWords, notes, sizeWords, thickWords } from './words'
import './styles/volcano.css'

type Fact = [name: string, value: string | number, unit: string]
const TAGS = ['top', 'cube', 'peak', 'plane'] as const satisfies readonly Tag[]

export function Volcano({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n(), english = useI18n().locale === 'en', incoming = useIncomingShareState(), arrived = useArrivedFromShare(), calm = useWorldReducedMotion()
  const live = useRef<Live>(null as unknown as Live)
  if (!live.current) live.current = { view: readOption(incoming, 'view', VIEWS, 'erupt'), open: readBoolean(incoming, 'open', true), lift: readNumber(incoming, 'lift', 0, { min: 0, max: 1 }), thin: readBoolean(incoming, 'thin', false), thick: readNumber(incoming, 'thick', 0, { min: 0, max: 100 }) / 100, depth: readNumber(incoming, 'depth', 0, { min: 0, max: DEEP }), falling: false, which: readOption(incoming, 'which', ERUPTION_IDS, 'pinatubo'), turn: ahead(), calm: worldPrefersReducedMotion() }
  const [ui, show] = useState<Live>(() => ({ ...live.current })), [opening, setOpening] = useState(ui.view === 'erupt' && ui.open && !arrived), [news, tell] = useState(under), [sheet, setSheet] = useState(-1), [broken, setBroken] = useState(false), [settled, setSettled] = useState(false)
  const collector = useCollector(), lifting = useRef(false)
  const change = useCallback((patch: Partial<Live>) => {
    if (patch.view || patch.lift === 0) lifting.current = false
    Object.assign(live.current, patch); show({ ...live.current })
  }, [])
  const byHand = useCallback((patch: Partial<Live>) => {
    const l = live.current
    if (patch.lift !== undefined && l.view === 'lid' && !l.thin && patch.lift > l.lift && l.lift < .05) lifting.current = collector.manual
    change(patch)
  }, [collector, change])
  useEffect(() => { live.current.calm = calm }, [calm])
  useShareableState({ state: { view: ui.view, ...(ui.view === 'erupt' ? (ui.open ? {} : { open: false }) : ui.view === 'lid' ? { lift: Math.round(ui.lift * 100) / 100, ...(ui.thin ? { thin: true } : {}) } : ui.view === 'thick' ? { thick: Math.round(ui.thick * 100) } : ui.view === 'dive' ? { depth: Math.round(ui.depth * 10) / 10 } : { which: ui.which }) } })

  const host = useRef<HTMLDivElement>(null), theatre = useRef<Theatre | null>(null), tags = useRef<Partial<Record<Tag, HTMLSpanElement | null>>>({})
  useShareCapture(useCallback(() => theatre.current?.snapshot() ?? null, []))

  // The speaker button in the top bar also works for this world's sound, which takes the place of the site's music.
  const { muted } = useSiteBgm(), sound = useRef<Sound | null>(null), quiet = useRef(muted)
  useEffect(() => { quiet.current = muted; if (muted) sound.current?.setOn(false); else sound.current?.start() }, [muted])
  useEffect(() => { const music = getSiteBgmController(), hush = () => { if (music.isActive()) music.yieldPlayback() }; hush(); return music.subscribe(hush) }, [])
  useEffect(() => {
    const player = sound.current = new Sound(), wake = () => { if (!quiet.current) player.start() }
    window.addEventListener('pointerup', wake); window.addEventListener('keydown', wake)
    return () => { window.removeEventListener('pointerup', wake); window.removeEventListener('keydown', wake); player.dispose(); sound.current = null }
  }, [])

  const told = useRef({ time: 0, strikes: 0, bangs: 0 })
  const tick = useCallback((delta: number, now: News) => {
    if (lifting.current && now.bangs !== told.current.bangs && live.current.view === 'lid' && !live.current.thin && now.under.torn >= 0) {
      lifting.current = false
      void collector.give({ id: 'volcano' })
    }
    const t = told.current, player = sound.current; if (now.strikes !== t.strikes) { t.strikes = now.strikes; player?.thunder() } if (now.bangs !== t.bangs) { t.bangs = now.bangs; player?.bang() }
    t.time += delta; if (t.time < 0.09) return; t.time = 0; player?.update(now)
    if (live.current.view === 'lid') tell(old => (Math.abs(old.gas - now.under.gas) < 0.004 && Math.abs(old.big - now.under.big) < 0.03 && old.torn >= 0 === now.under.torn >= 0 ? old : now.under))
  }, [collector])

  useEffect(() => {
    let t: Theatre
    try { t = theatre.current = new Theatre(host.current!, live.current, { land: landUrl, a: mapA, b: mapB }) } catch (error) { console.error(error); setBroken(true); return }
    t.onTick = tick; t.onMove = byHand; t.onReady = () => { setSettled(true); if (live.current.view === 'erupt' && live.current.open && !arrived && !live.current.calm) t.opening = 0 }
    t.onTags = at => { for (const k of TAGS) { const e = tags.current[k], p = at[k]; if (!e) continue; e.style.visibility = p ? 'visible' : 'hidden'; if (p) e.style.transform = `translate(${p[0].toFixed(1)}px, ${Math.max(p[1], k === 'top' ? (window.innerHeight <= 510 ? 84 : 120) : 0).toFixed(1)}px)` } }
    return () => { t.dispose(); theatre.current = null }
  }, [tick, byHand, arrived])

  const moving = useRef(0), halt = useCallback(() => cancelAnimationFrame(moving.current), [])
  useEffect(() => halt, [halt])
  /** Moves the lid or the slider for someone who would rather watch, and lets go as soon as a hand takes over. */
  const slide = (key: 'lift' | 'thick', seconds: number) => {
    lifting.current = false
    halt(); if (live.current.calm) { change({ [key]: 1 }); return }
    const from = live.current[key], began = performance.now(); let last = from
    const run = (now: number) => { if (live.current[key] !== last) return; const k = Math.min(1, (now - began) / 1000 / seconds); last = from + (1 - from) * k; change({ [key]: last }); if (k < 1) moving.current = requestAnimationFrame(run) }
    moving.current = requestAnimationFrame(run)
  }
  const go = (view: View, patch: Partial<Live> = {}) => { halt(); setSheet(-1); setOpening(false); if (theatre.current) theatre.current.opening = OPENS[1]; change({ view, open: true, falling: false, ...(view === live.current.view ? {} : { turn: ahead() }), ...patch }) }
  const here = ui.view === 'erupt' ? (ui.open ? 'open' : 'town') : ui.view === 'lid' ? (ui.thin ? 'thin' : 'lid') : ui.view === 'size' ? ui.which : ui.view
  const done = ui.view === 'lid' ? ui.lift > 0.04 : ui.view === 'thick' ? ui.thick > 0.1 : true
  const line: Step<View>[] = [
    { id: 'open', chapter: 'erupt', title: tx('山，为什么会炸？'), enter: () => { go('erupt', { turn: ahead() }); setOpening(true) } },
    { id: 'lid', chapter: 'lid', title: tx('水藏在岩浆里，看不见'), enter: () => go('lid', { lift: 0, thin: false }), show: () => slide('lift', 6), seconds: 11 },
    { id: 'thin', chapter: 'lid', title: tx('换成稀的，再试一次'), enter: () => go('lid', { lift: 0, thin: true }), show: () => slide('lift', 5), seconds: 11 },
    { id: 'thick', chapter: 'thick', title: tx('稀的，喷成一座喷泉'), enter: () => go('thick', { thick: 0 }), show: () => slide('thick', 7), seconds: 12 },
    { id: 'dive', chapter: 'dive', title: tx('管口：全是灰和碎块'), enter: () => go('dive', { depth: 0, falling: !live.current.calm }), seconds: 27 },
    { id: 'town', chapter: 'size', title: tx('山脚那片灯，是一座城'), enter: () => go('erupt', { open: false, turn: ahead() }) },
    ...ERUPTION_IDS.map(which => ({ id: which, chapter: 'size' as const, title: tx(sizeWords(which).title), enter: () => go('size', { which }) })),
  ]
  const count = (v: number, digits = 0) => v.toLocaleString(english ? 'en-US' : 'zh-CN', { maximumFractionDigits: digits })

  return (
    <WorldStage id="volcano" label={tx('山，为什么会炸？')} controls={controls} shade="none">
      <div ref={host} className="vo-stage" data-view={ui.view} data-opening={opening || undefined} data-torn={(ui.view === 'lid' && news.torn >= 0) || undefined} data-ready={settled || undefined} />
      {broken && <p className="vo-broken" role="status">{tx('这台设备画不出三维画面，换一个新一点的浏览器试试。')}</p>}
      {ui.view === 'erupt' && eruptView()}
      {ui.view === 'lid' && lidView()}
      {ui.view === 'thick' && thickView()}
      {ui.view === 'dive' && diveView()}
      {ui.view === 'size' && sizeView()}
      {sheet >= 0 && sheetView()}
      <StepBar world="volcano" label={tx('选择体验')} steps={line} now={here} shown={done} chapters={[
        { id: 'erupt', label: tx('喷发'), icon: Mountains }, { id: 'lid', label: tx('开盖'), icon: ArrowFatLinesUp }, { id: 'thick', label: tx('稀稠'), icon: Drop }, { id: 'dive', label: tx('下潜'), icon: ArrowDown }, { id: 'size', label: tx('多高'), icon: Ruler },
      ]} />
      <Hint>{tx(ui.view === 'lid' ? '按住画面，往上拖、往下按' : ui.view === 'dive' ? '上下拖，或者滚轮' : '拖动转一转 · 滚轮或双指拉近')}</Hint>
      {(ui.view === 'erupt' || ui.view === 'thick' || ui.view === 'size') && <Tools><Tool icon={ArrowClockwise} label={tx('视角复位')} onClick={() => change({ turn: ahead() })} /></Tools>}
    </WorldStage>
  )

  function eruptView() {
    const words = eruptWords(ui.open)
    return (
      <>
        {opening ? (
          <WorldTitle opening kicker={tx('像一瓶摇过的汽水')} title={tx('山，为什么会炸？')} text={tx('推它的不是火，是气泡。水藏在岩浆里，压力一松，就全冒出来。')} />
        ) : <WorldTitle key={here} title={tx(words.title)} text={tx(words.text)} />}
        <p className="vo-note" data-experience-overlay="true">{tx(ui.open ? '灰柱画矮了，管子画粗了，岩浆库画浅了' : '灰柱画矮了')}</p>
      </>
    )
  }
  function lidView() {
    const words = lidWords(news, ui.lift, ui.thin), torn = news.torn >= 0, pressure = lidPressure(ui.lift), deep = depthOf(pressure), litres = 1 + steam(pressure)
    return (
      <>
        <WorldTitle key={words.title} kicker={tx(ui.thin ? '稀的岩浆' : '稠的岩浆')} title={tx(words.title)} text={tx(words.text)}>
          <Facts items={[...(deep < 0.05 ? [] : [[tx('压力，相当于埋在地下'), count(deep, 1), tx('公里')] as Fact]), [tx('一升岩浆连着气，胀成'), litres < 10 ? count(litres, 1) : count(Number(litres.toPrecision(2))), tx('升')]]} />
          {torn || ui.thin && ui.lift > 0.75 ? <Action outline icon={ArrowClockwise} onClick={() => { halt(); change({ lift: 0 }) }}>{tx('重新盖上')}</Action> : null}
          {torn ? <Action icon={Question} onClick={() => setSheet(1)}>{tx('怎么会碎')}</Action> : !ui.thin && ui.lift < 0.04 ? <Action icon={Question} onClick={() => setSheet(0)}>{tx('真和汽水一样？')}</Action> : null}
        </WorldTitle>
        <Transport label={tx('盖子')} value={ui.lift} min={0} max={1} step={0.01} onChange={lift => byHand({ lift })} start={tx('压紧')} end={tx('拿掉')} note={tx(torn ? '碎块画大了，也放慢了' : '气泡放大了；假设两种岩浆溶的水一样多')} />
      </>
    )
  }
  function thickView() {
    const words = thickWords(ui.thick), kind = kindOf(ui.thick), [time, unit] = span(climb(kind.power))
    return (
      <>
        <WorldTitle key={words.title} title={tx(words.title)} text={tx(words.text)}>
          <Facts items={[[tx('一厘米的气泡，往上爬一米要'), count(time), tx(unit)], [tx('岩浆的温度'), tx('约 {n}').replace('{n}', count(Math.round(kind.heat / 10) * 10)), '°C']]} />
          <Action icon={Question} onClick={() => setSheet(2)}>{tx('只看稀稠够吗')}</Action>
        </WorldTitle>
        <Transport label={tx('岩浆的稀稠')} value={ui.thick} min={0} max={1} step={0.01} onChange={thick => change({ thick })} start={tx('稀')} end={tx('稠')} readout={`${tx('二氧化硅')} ${Math.round(kind.silica)}%`} />
      </>
    )
  }
  function diveView() {
    const words = deepWords(ui.depth), gas = pipeAt(ui.depth).gas
    return (
      <>
        <WorldTitle key={words.title} title={tx(words.title)} text={tx(words.text)}>
          <Facts items={[[tx('压力，是地面的'), count(Number((pressureAt(ui.depth) / 0.1013).toPrecision(2))), tx('倍')], [tx('气泡占'), ui.depth < 0.45 ? tx('四分之三以上') : gas < 0.005 && gas > 0 ? tx('不到 1') : count(gas * 100), ui.depth < 0.45 ? '' : '%']]} />
          {ui.depth > 6.95 && <Action icon={Question} onClick={() => setSheet(3)}>{tx('不是一池岩浆吗')}</Action>}
        </WorldTitle>
        <Transport label={tx('深度')} value={ui.depth} min={0} max={DEEP} step={0.05} onChange={depth => change({ depth, falling: false })} playing={ui.falling} onPlay={() => change({ falling: !live.current.falling, ...(live.current.depth >= DEEP - 0.01 ? { depth: 0 } : {}) })} playLabel={tx(ui.falling ? '停下' : '往下潜')} readout={`${ui.depth.toFixed(1)} ${tx('公里')}`} note={tx('管子画粗了，气泡放大了；压力按岩石的重量算')} />
      </>
    )
  }
  function sizeView() {
    const words = sizeWords(ui.which), e = eruption(ui.which), side = cubeSide(e), high = `${count(e.top, 2)} ${tx('公里')}`, edge = `${count(side, 1)} ${tx('公里')}`
    const text: Record<Tag, string> = { top: high, cube: tx('岩石方块，每边 {n}').replace('{n}', edge), peak: tx('珠峰 8.8 公里'), plane: tx('客机 11 公里') }
    return (
      <>
        {TAGS.map(k => <span key={k} ref={node => { tags.current[k] = node }} className="vo-tag" data-tag={k} data-experience-overlay="true" aria-hidden="true" style={{ visibility: 'hidden' }}><b>{text[k]}</b></span>)}
        <WorldTitle key={words.title} title={tx(words.title)} text={tx(words.text)}>
          <Facts items={[[tx(e.fountain ? '喷泉最高' : '最高冲到'), e.top < 1 ? count(e.top * 1000) : count(e.top), tx(e.top < 1 ? '米' : '公里')], [tx(e.loose ? '海底落下的灰石，堆起来' : e.fountain ? '一共流出的岩浆' : '喷出的岩石，压实了算'), count(e.rock ?? e.loose ?? 0, 2), tx('立方公里')]]} />
        </WorldTitle>
        <p className="vo-note" data-experience-overlay="true">{tx('高度和大小都按真的比例；珠峰是搬过来比的')}</p>
      </>
    )
  }
  function sheetView() {
    const page = notes[sheet], turn = (by: number) => setSheet((sheet + by + notes.length) % notes.length)
    return (
      <Card kicker={`${sheet + 1} / ${notes.length}`} title={tx(page.title)} onClose={() => setSheet(-1)} closeLabel={tx('关闭')} onPrevious={() => turn(-1)} onNext={() => turn(1)} previousLabel={tx('上一个')} nextLabel={tx('下一个')}>
        <p>{tx(page.text)}</p><a href={page.url} target="_blank" rel="noreferrer">{tx(page.source)}</a>
      </Card>
    )
  }
}

/** Seconds in words: a number and its unit. */
function span(seconds: number): [number, string] {
  if (seconds < 100) return [Math.round(seconds), '秒']; if (seconds < 5400) return [Math.round(seconds / 60), '分钟']; if (seconds < 172800) return [Math.round(seconds / 3600), '小时']; if (seconds < 5e6) return [Math.round(seconds / 86400), '天']; if (seconds < 6.3e7) return [Math.round(seconds / 2.63e6), '个月']; return [Math.round(seconds / 3.156e7), '年']
}
function Facts({ items }: { items: Fact[] }) {
  return <dl className="vo-facts">{items.map(([name, value, unit]) => <div key={name}><dt>{name}</dt><dd>{value}{unit && <small>{unit}</small>}</dd></div>)}</dl>
}
