import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowClockwise, ArrowsLeftRight, ClockCounterClockwise, Lightning, MagnifyingGlassPlus, Question, Snowflake } from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareableState, useShareCapture } from '~/components/experiences/useShareableState'
import { Card, Hint, StepBar, Tool, Tools, Transport, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { useSiteBgm } from '~/lib/site-bgm'
import { markWorldContact } from '~/lib/app-bridge'
import { useWorldReducedMotion, worldPrefersReducedMotion } from '~/lib/world-motion'
import { experiment, restore, run, setup, share, slide, steps, still, STEPS, viewOf, type Chapter, type Live, type StepId } from './lab'
import { placeLabels } from './labels'
import { ageing, COLD, LONGEST, MOVED_KG, OLDEST, plugged, THIEVES, trip, WARM } from './model'
import { BrakeReading, LimitReading, recoverySummary, RecoveryView } from './RecoveryView'
import { Sound } from './sound'
import { Theatre, type MarkSet } from './theatre'
import { across, missing, pageAt, pagesOf, recoveryPages, thiefNames, wordsOf, type Page } from './words'
import './styles/ev-battery.css'

type Fact = [name: string, value: string | number, unit: string]
type Sheet = { pages: Page[]; at: number }
const LABELS: Record<Exclude<MarkSet, ''>, string[]> = {
  layers: ['铜箔', '石墨', '隔膜', '正极', '铝箔'], home: ['锂离子', '一层碳原子'], move: ['石墨', '正极', '电子走外面'],
  winter: ['困在石墨里的锂', '变稠的电解液'], fast: ['靠近隔膜的石墨', '靠近铜箔的石墨', '隔膜'], age: ['壳', '困在壳里的锂'],
}
const degree = (t: number) => Math.round(t) + '°C', percent = (x: number) => Math.round(x * 100)

export function EvBattery({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n(), incoming = useIncomingShareState(), km = tx('公里')
  const live = useRef<Live>(null!)
  if (!live.current) live.current = restore(incoming, worldPrefersReducedMotion())
  const [ui, show] = useState<Live>(() => ({ ...live.current }))
  const [sheet, setSheet] = useState<Sheet | null>(null)
  const opener = useRef<HTMLElement | null>(null)
  const [names, setNames] = useState<MarkSet>('')
  const [broken, setBroken] = useState(false)
  /** How wide the picture is while diving, in words. */
  const [scale, setScale] = useState<ReturnType<typeof across> | null>(null)
  const host = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), marks = useRef<HTMLDivElement>(null)
  const theatre = useRef<Theatre | null>(null), sound = useRef<Sound | null>(null)
  const { muted } = useSiteBgm(), quiet = useRef(muted), calm = useWorldReducedMotion(), unlocked = useRef(false)
  const [touch] = useState(() => window.matchMedia?.('(pointer: coarse)').matches ?? false)
  // The large title belongs to the first view, not to a slider dragged back to its start.
  const opening = ui.step === 'pack' && !ui.held, dive = viewOf(ui) === 'dive'
  const change = useCallback((patch: Partial<Live>, tried = true) => {
    const l = live.current; Object.assign(l, patch); l.tried = tried; show({ ...l }); theatre.current?.invalidate()
  }, [])
  const enter = (id: StepId) => {
    // The next rendered frame already taps the cell or the tab.
    if (id !== live.current.step) markWorldContact()
    opener.current = null; setSheet(null); change(setup(id, live.current), false)
  }
  const perform = () => { opener.current = null; setSheet(null); change(experiment(live.current)) }
  const set = (v: number) => change(slide(live.current, v), !dive)

  useShareableState({ state: share(ui), summary: summary() })
  useShareCapture(useCallback(() => theatre.current?.snapshot() ?? null, []))

  // The site speaker is the only switch. A sound must not outlive the page going to the background.
  useEffect(() => {
    quiet.current = muted
    if (muted || host.current?.closest('[data-panel-open=true]')) sound.current?.setOn(false)
    else if (unlocked.current) sound.current?.start()
  }, [muted])
  useEffect(() => {
    if (broken) return
    const player = sound.current = new Sound(), covered = () => host.current?.closest('[data-panel-open=true]')
    // Only a touch made on this page starts the sound, never one left over from the page before.
    const wake = (event: Event) => { if (!event.isTrusted) return; unlocked.current = true; if (!quiet.current && !covered()) player.start() }
    const visibility = () => { if (document.hidden) player.setOn(false); else if (unlocked.current && !quiet.current && !covered()) player.start() }
    const kinds = ['pointerdown', 'pointerup', 'keydown'] as const
    for (const kind of kinds) window.addEventListener(kind, wake)
    document.addEventListener('visibilitychange', visibility)
    return () => { for (const kind of kinds) window.removeEventListener(kind, wake); document.removeEventListener('visibilitychange', visibility); player.dispose(); sound.current = null }
  }, [broken])
  useEffect(() => {
    const l = live.current; l.still = calm || broken
    if (l.still && l.playing) { l.playing = false; const key = ({ move: 'charge', winter: 'temp', fast: 'minutes', age: 'years' } as const)[l.step as 'move']; if (key) l[key] = l.goal }
    show({ ...l }); theatre.current?.invalidate()
  }, [calm, broken])

  useEffect(() => {
    const l = live.current, target = canvas.current!
    if (broken) { const resume = () => setBroken(false); target.addEventListener('webglcontextrestored', resume); return () => target.removeEventListener('webglcontextrestored', resume) }
    const failed = (event?: Event) => { event?.preventDefault(); delete target.dataset.ready; sound.current?.setOn(false); setNames(''); setBroken(true) }
    let t: Theatre
    try { t = new Theatre(target, host.current!, l) } catch (error) { console.warn('[ev-battery] no 3D picture', error); failed(); return }
    theatre.current = t; target.addEventListener('webglcontextlost', failed)
    let elapsed = 0, now: MarkSet = ''
    t.onPanel = open => { if (open) sound.current?.setOn(false); else if (unlocked.current && !quiet.current) sound.current?.start() }
    t.onTick = delta => run(l, delta)
    t.onScale = metres => setScale(old => { const next = across(metres); return old && old.line === next.line && old.n === next.n ? old : next })
    t.onHand = () => show({ ...l })
    t.onFrame = delta => {
      sound.current?.update(l, t.arrived); t.arrived = 0; elapsed += delta; if (elapsed < .085 && !l.still) return
      elapsed = 0; show(old => old.charge === l.charge && old.temp === l.temp && old.minutes === l.minutes && old.years === l.years && old.playing === l.playing ? old : { ...l })
    }
    t.onPlace = (next, spots) => { if (next !== now) { now = next; setNames(next) } if (marks.current?.dataset.set === next) placeLabels(marks.current, spots) }
    return () => { target.removeEventListener('webglcontextlost', failed); t.dispose(); theatre.current = null }
  }, [broken])
  const words = wordsOf(ui)
  useEffect(() => { theatre.current?.layout() }, [opening, sheet, ui.step, words.title, names, tx, broken])

  useEffect(() => {
    const root = host.current?.parentElement
    if (!sheet) {
      const source = opener.current; opener.current = null
      if (source && root) (source.isConnected && source.getClientRects().length ? source : root.querySelector<HTMLElement>('.wk-tools button'))?.focus({ preventScroll: true })
      return
    }
    const card = root?.querySelector('.wk-card'), body = card?.querySelector<HTMLElement>('.wk-card-body')
    if (body) { body.scrollTop = 0; body.tabIndex = body.scrollHeight > body.clientHeight ? 0 : -1 }
    if (opener.current && !card?.contains(document.activeElement)) card?.querySelector<HTMLElement>('.wk-card-head button')?.focus({ preventScroll: true })
    const close = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      if (host.current?.closest('.experience-page')?.matches('[data-panel-open=true], [data-overlays-hidden=true]') || document.querySelector('dialog[open]')) return
      event.preventDefault(); setSheet(null)
    }
    document.addEventListener('keydown', close); return () => document.removeEventListener('keydown', close)
  }, [sheet])

  const fill = (line: string) => tx(line).replace('{n}', String(words.n ?? '')).replace('{m}', String(words.m ?? ''))
  function facts(): Fact[] {
    switch (ui.step) {
      case 'move': return [[tx('住进石墨的锂'), (MOVED_KG * ui.charge).toFixed(1), tx('千克')]]
      case 'winter': { const { heat, road, battery } = missing(ui.temp); return [[tx('暖气'), heat, km], [tx('冷空气和轮胎'), road, km], [tx('冷电池'), battery, km]] }
      case 'fast': { const p = plugged(ui.minutes); return [[tx('电量'), percent(p.soc), '%'], [tx('充电功率'), Math.round(p.kw), tx('千瓦')]] }
      case 'age': return [[tx('满电能开'), Math.round(trip(WARM).left * ageing(ui.years)), km]]
      default: return []
    }
  }
  function summary() {
    if (ui.step === 'regen' && ui.recovery) return recoverySummary(ui.recovery, tx)
    const list = facts(), name = tx(STEPS.find(([id]) => id === ui.step)![2])
    if (ui.step === 'move') list.unshift([tx('电量'), percent(ui.charge), '%'])
    if (ui.step === 'winter') list.unshift([tx('室外'), Math.round(ui.temp), '°C'], [tx('满电能开'), Math.round(trip(ui.temp).left), km])
    if (ui.step === 'fast') list.unshift([tx('充电'), Math.round(ui.minutes), tx('分钟')])
    return [name, ...list.map(([label, value, unit]) => label + ' ' + value + ' ' + unit)].join(' · ')
  }
  const inspect = () => {
    const from = document.activeElement
    opener.current = from instanceof HTMLElement && from.matches(':focus-visible') && host.current?.parentElement?.contains(from) ? from : null
    setSheet({ pages: pagesOf(ui), at: pageAt(ui) })
  }
  const list: Step<Chapter>[] = steps(ui).map(([id, chapter, title]) => ({ id, chapter, title: tx(title), enter: () => enter(id), show: viewOf({ ...ui, step: id }) === 'dive' ? undefined : perform, seconds: id === 'move' || id === 'fast' ? 10 : 7 }))

  return (
    <WorldStage id="ev-battery" label={tx('电动车电池')} controls={controls} shade="none">
      <div className="ev-stage" ref={host} data-step={ui.step}>
        <canvas ref={canvas} aria-hidden="true" hidden={broken} />
        {broken && <p className="ev-broken" role="status">{tx('这台设备现在画不出三维画面。滑块和读数照常能用。')}</p>}
      </div>
      {names && <div className="ev-marks" ref={marks} data-set={names} data-experience-overlay="true">{LABELS[names].map(name => <span key={name} data-off="true">{tx(name)}</span>)}</div>}
      {ui.step === 'regen' && ui.recovery ? <RecoveryView value={ui.recovery} onChange={recovery => change({ recovery })} /> : <>
        <WorldTitle key={ui.step} opening={opening} title={fill(words.title)} text={fill(words.text)} more={facts().length > 0 && <Facts items={facts()} />} />
        {!opening && slider()}
      </>}
      {sheet && cardOf(sheet)}
      <StepBar world="ev-battery" label={tx('选择体验')} steps={list} now={ui.step} shown={ui.tried} chapters={[
        { id: 'inside', label: tx('钻进去'), icon: MagnifyingGlassPlus }, { id: 'move', label: tx('充放电'), icon: ArrowsLeftRight }, { id: 'winter', label: tx('冬天'), icon: Snowflake },
        { id: 'fast', label: tx('快充'), icon: Lightning }, { id: 'age', label: tx('变老'), icon: ClockCounterClockwise },
      ]} />
      {!broken && opening && <Hint>{tx(touch ? '拖动转一转 · 双指放大' : '拖动转一转 · 滚轮放大')}</Hint>}
      {!sheet && <Tools>
        <Tool icon={Question} label={tx('为什么')} onClick={inspect} />
        {!broken && <Tool icon={ArrowClockwise} label={tx('视角复位')} onClick={() => change({ hand: still() }, ui.tried)} />}
      </Tools>}
    </WorldStage>
  )

  function slider(): ReactNode {
    if (dive) return <Transport label={tx('钻多深')} value={ui.deep} max={6} step={.01} onChange={set} start={tx('电池包')} end={tx('锂离子')} note={scale && !broken ? tx(scale.line).replace('{n}', String(scale.n)) : undefined} readout={undefined} />
    switch (ui.step) {
      case 'move': return <Transport label={tx('电量')} value={ui.charge} step={.01} onChange={set} start={tx('空')} end={tx('满')} readout={percent(ui.charge) + '%'} note={tx('离子放大了，两边的距离缩短了')} />
      case 'winter': return <Transport label={tx('室外温度')} value={ui.temp} min={COLD} max={WARM} step={1} onChange={set} start={tx('冷')} end={tx('暖')} readout={degree(ui.temp)} note={tx('时速 100 公里，在外面停了一夜。模型估算')} />
      case 'fast': return <Transport label={tx('充了多久')} value={ui.minutes} max={LONGEST} step={.5} onChange={set} start={tx('刚插上')} end={tx('充满')} readout={Math.round(ui.minutes) + ' ' + tx('分钟')} note={tx('参考特斯拉 Model 3 长续航版的充电曲线')} />
      default: return <Transport label={tx('用了几年')} value={ui.years} max={OLDEST} step={.1} onChange={set} start={tx('新车')} readout={Math.round(ui.years) + ' ' + tx('年')} note={tx('按两万多辆车的平均值推算')} />
    }
  }
  function cardOf(s: Sheet) {
    const page = s.pages[s.at], turn = (by: number) => setSheet({ ...s, at: (s.at + by + s.pages.length) % s.pages.length })
    return <Card kicker={(s.at + 1) + ' / ' + s.pages.length} title={tx(page.title)} onClose={() => setSheet(null)} closeLabel={tx('关闭')} onPrevious={() => turn(-1)} onNext={() => turn(1)} previousLabel={tx('上一个')} nextLabel={tx('下一个')}>
      {s.pages === recoveryPages && ui.recovery && (s.at ? <LimitReading value={ui.recovery} /> : <BrakeReading value={ui.recovery} />)}
      {page.chart === 'lost' && <Lost temp={ui.temp} />}
      {page.chart === 'curve' && <Curve minutes={ui.minutes} />}
      <p>{tx(page.text).replace('{n}', String(page.n?.() ?? ''))}</p>
      {page.url && <a href={page.url} target="_blank" rel="noreferrer">{tx(page.source!)}</a>}
    </Card>
  }
}

function Facts({ items }: { items: Fact[] }) {
  return <dl className="ev-facts">{items.map(([name, value, unit]) => <div key={name}><dt>{name}</dt><dd>{value}<small>{unit}</small></dd></div>)}</dl>
}
/** Where the kilometres of a cold day went. */
function Lost({ temp }: { temp: number }) {
  const tx = useExperienceI18n(), { full, left, lost } = trip(temp)
  return <dl className="ev-lost"><div><dt>{tx('还能开')}</dt><dd>{Math.round(left)}</dd><i style={{ width: left / full * 100 + '%' }} data-left="true" /></div>
    {THIEVES.map(k => <div key={k}><dt>{tx(thiefNames[k])}</dt><dd>{Math.max(0, Math.round(lost[k]))}</dd><i style={{ width: Math.max(0, lost[k]) / full * 100 + '%' }} /></div>)}</dl>
}
/** Power against time, with the moment on screen. */
function Curve({ minutes }: { minutes: number }) {
  const tx = useExperienceI18n(), at = (m: number) => (8 + m / LONGEST * 264).toFixed(1) + ',' + (84 - plugged(m).kw / 250 * 74).toFixed(1), [x, y] = at(minutes).split(',')
  const line = Array.from({ length: 129 }, (_, i) => at(i / 128 * LONGEST)).join(' ')
  return <figure className="ev-curve"><svg viewBox="0 0 280 90" role="img" aria-label={tx('充电功率随时间下降')}><polygon points={'8,84 ' + line + ' 272,84'} /><polyline points={line} /><circle cx={x} cy={y} r="4.5" /></svg><figcaption><span>250 {tx('千瓦')}</span><span>{LONGEST} {tx('分钟')}</span></figcaption></figure>
}
