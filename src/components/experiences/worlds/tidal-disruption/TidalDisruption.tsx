import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowClockwise, HandGrabbing, HandSwipeRight, Play, Question, Scales, Spiral } from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useArrivedFromShare, useIncomingShareState, useShareableState, useShareCapture } from '~/components/experiences/useShareableState'
import { Action, Card, Hint, ModeBar, Tabs, Tool, Tools, Transport, WorldStage, WorldTitle } from '~/components/experiences/world-kit'
import { useI18n } from '~/i18n'
import { useExperienceI18n } from '~/i18n/experience'
import { readNumber, readOption } from '~/lib/share-state'
import { useWorldReducedMotion, worldPrefersReducedMotion } from '~/lib/world-motion'
import { NEAR, VIEWS, type View } from './flight'
import { AU, BEFORE, bright, holeRadius, LIGHT, PEAK, SUN_KM, SUNLIGHT, tearRadius } from './orbit'
import { MOMENTS, Theatre, type Live, type Marks, type News } from './theatre'
import { heavyWords, M87, MILKY, notes, tearWords, throwWords } from './words'
import './styles/tidal-disruption.css'

const LAST = 170, START: News = { mass: 1, far: 2.2, held: false, moved: false, at: [0, 0], phase: 'aim', days: 0, share: 0, closest: 0, curve: -BEFORE }
const STOPS = [{ id: 'small', suns: 1e4, label: '1 万' }, { id: 'milky', suns: MILKY, label: '银河系中心' }, { id: 'even', suns: 1.15e8, label: '约 1 亿' }, { id: 'm87', suns: M87, label: 'M87' }] as const
const steady = (v: number) => Math.round(v * 200) / 200

export function TidalDisruption({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n(), english = useI18n().locale === 'en', incoming = useIncomingShareState(), arrived = useArrivedFromShare(), calm = useWorldReducedMotion()
  const live = useRef<Live>(null as unknown as Live)
  if (!live.current) live.current = { view: readOption(incoming, 'view', VIEWS, 'tear'), near: readNumber(incoming, 'near', 54, { min: NEAR[0], max: NEAR[1] }), suns: 10 ** readNumber(incoming, 'suns', 4, { min: 4, max: 10 }), moment: readOption(incoming, 'at', MOMENTS, 'none'), calm: worldPrefersReducedMotion() }
  const [ui, show] = useState<Live>(() => ({ ...live.current })), [opening, setOpening] = useState(!arrived && ui.view === 'tear' && ui.moment === 'none'), [news, tell] = useState(START), [settled, setSettled] = useState(false), [broken, setBroken] = useState(false), [sheet, setSheet] = useState(-1)
  const change = useCallback((patch: Partial<Live>) => { Object.assign(live.current, patch); show({ ...live.current }) }, [])
  useEffect(() => { live.current.calm = calm }, [calm])
  useShareableState({ state: ui.view === 'throw' ? { view: 'throw', near: ui.near } : ui.view === 'heavy' ? { view: 'heavy', suns: Math.round(Math.log10(ui.suns) * 100) / 100 } : ui.moment === 'none' ? {} : { at: ui.moment } })

  const host = useRef<HTMLDivElement>(null), hand = useRef<HTMLSpanElement>(null), theatre = useRef<Theatre | null>(null), ring = useRef<SVGPathElement>(null), way = useRef<SVGPathElement>(null), tags = useRef<Record<string, HTMLSpanElement | null>>({})
  useShareCapture(useCallback(() => theatre.current?.snapshot() ?? null, []))
  useEffect(() => {
    let t: Theatre, told = 0
    try { t = theatre.current = new Theatre(host.current!, live.current) } catch (error) { console.error(error); setBroken(true); return }
    t.onReady = () => setSettled(true)
    t.onAim = near => change({ near })
    t.onNews = now => {
      if (hand.current) hand.current.style.transform = `translate(${now.at[0].toFixed(1)}px, ${now.at[1].toFixed(1)}px)`
      if (now.moved && live.current.view === 'tear' && live.current.moment === 'none' || now.held && live.current.view === 'tear') { setOpening(false); live.current.moment = 'none'; show(old => (old.moment === 'none' ? old : { ...live.current })) }
      if (++told % 6 === 0) tell(old => (old.phase === now.phase && old.moved === now.moved && Math.abs(old.mass - now.mass) < 0.004 && Math.abs(old.far - now.far) < 0.05 && Math.abs(old.days - now.days) < 0.01 && Math.abs(old.curve - now.curve) < 0.3 && old.closest === now.closest ? old : now))
    }
    t.onMarks = (at: Marks) => {
      ring.current?.setAttribute('d', at.ring); way.current?.setAttribute('d', at.way)
      const put = (key: string, p?: [number, number]) => { const e = tags.current[key]; if (!e) return; e.style.visibility = p ? 'visible' : 'hidden'; if (p) e.style.transform = `translate(${p[0].toFixed(1)}px, ${p[1].toFixed(1)}px)` }
      put('star', at.way ? at.star : undefined); put('line', at.ring ? at.edge : undefined); put('off', at.ends[0]); put('back', at.ends[1]); put('rest', at.rest)
    }
    return () => { t.dispose(); theatre.current = null }
  }, [change])

  const enter = (view: View) => { setSheet(-1); setOpening(false); if (view === live.current.view) return; change({ view, moment: 'none' }); tell({ ...START, phase: 'aim' }); theatre.current?.enter() }
  const again = () => { change({ moment: 'none' }); theatre.current?.again() }, watch = () => { setOpening(false); change({ moment: 'none' }); theatre.current?.play() }
  const count = (v: number, digits = 0) => v.toLocaleString(english ? 'en-US' : 'zh-CN', { maximumFractionDigits: digits })
  /** Kilometres in words. */
  const length = (km: number): [string, string] => { const three = (v: number) => count(Number(v.toPrecision(v < 10 ? 2 : 3)), 2); if (km > 1.2 * AU) return [three(km / AU), tx('个日地距离')]; return english ? (km < 1e6 ? [three(km), 'km'] : [three(km / 1e6), 'million km']) : [three(km / 1e4), '万公里'] }
  const weight = (suns: number) => (english ? (suns < 1e6 ? count(Number(suns.toPrecision(2))) : suns < 1e9 ? `${count(Number((suns / 1e6).toPrecision(2)), 1)} million` : `${count(Number((suns / 1e9).toPrecision(2)), 1)} billion`) : suns < 1e8 ? `${count(Number((suns / 1e4).toPrecision(2)), 1)} 万` : `${count(Number((suns / 1e8).toPrecision(2)), 1)} 亿`)

  return (
    <WorldStage id="tidal-disruption" label={tx('黑洞怎么撕碎一颗星？')} controls={controls} shade="none">
      <div ref={host} className="td-stage" data-view={ui.view} data-phase={ui.view === 'tear' ? undefined : news.phase} data-ready={settled || undefined} data-opening={opening || undefined} />
      {broken && <p className="td-broken" role="status">{tx('这台设备画不出这个画面，换一个新一点的浏览器试试。')}</p>}
      {ui.view !== 'tear' && <svg className="td-lines" data-experience-overlay="true" aria-hidden="true"><path ref={ring} className="td-ring" /><path ref={way} className="td-way" /></svg>}
      {ui.view !== 'tear' && ([['star', '太阳'], ['line', '撕裂线'], ['off', '飞走的一半'], ['back', '回来的一半'], ['rest', '剩下的太阳']] as const).map(([key, name]) => <span key={key} ref={node => { tags.current[key] = node }} className="td-tag" data-tag={key} data-experience-overlay="true" aria-hidden="true" style={{ visibility: 'hidden' }}><b>{tx(name)}</b></span>)}
      {ui.view === 'tear' ? tearView() : ui.view === 'throw' ? throwView() : heavyView()}
      {sheet >= 0 && sheetView()}
      <ModeBar label={tx('选择体验')} value={ui.view} onChange={enter} modes={[{ id: 'tear', label: tx('撕'), icon: Spiral }, { id: 'throw', label: tx('扔'), icon: HandSwipeRight }, { id: 'heavy', label: tx('多重'), icon: Scales }]} />
      <Hint>{tx(ui.view === 'tear' ? '抓住黑洞拖 · 拖空处转一转' : ui.view === 'throw' && news.phase === 'aim' ? '拖太阳瞄准 · 拖空处转一转' : '拖动转一转 · 滚轮或双指拉近')}</Hint>
      <Tools><Tool icon={ArrowClockwise} label={tx('换一颗新的星')} onClick={again} /></Tools>
    </WorldStage>
  )

  function tearView() {
    const words = tearWords(news.mass, news.far)
    return (
      <>
        {opening && settled && <span ref={hand} className="td-hand" data-experience-overlay="true" aria-hidden="true"><i><HandGrabbing weight="fill" /></i></span>}
        {opening ? (
          <WorldTitle opening kicker={tx('潮汐撕裂')} title={tx('黑洞怎么撕碎一颗星？').replace('怎么', '怎么\u200b')} text={tx('抓住黑洞，拖过去。')}>
            <Action primary icon={Play} onClick={watch}>{tx('替我拖一次')}</Action>
          </WorldTitle>
        ) : ui.moment === 'none' && (
          <WorldTitle title={tx(words.title)} text={tx(words.text)}>
            {news.mass <= 0.02 && <><Action primary icon={ArrowClockwise} onClick={again}>{tx('再来一颗')}</Action><Action icon={HandSwipeRight} onClick={() => enter('throw')}>{tx('按真的大小来一次')}</Action></>}
          </WorldTitle>
        )}
        {!opening && ui.moment === 'none' && <p className="td-note" data-experience-overlay="true">{tx('黑洞画大了约八千倍，拉力按三个太阳重来算；颜色是为了看清')}</p>}
      </>
    )
  }
  function throwView() {
    const { phase, share, closest, days, curve } = news, words = throwWords(phase, share, news.mass, curve, closest === 0), over = phase === 'away' || phase === 'gone' || (phase === 'glow' && curve > 45), near = Math.max(ui.near, 1) * SUN_KM, [far, unit] = length(near)
    const facts: Fact[] = phase === 'aim' ? [[tx('最近时离黑洞中心'), far, unit]] : phase === 'fly' ? [...(closest > 0 ? [[tx('最快每秒'), ...speed(closest)] as Fact] : []), [tx(days < 0 ? '离最近点还有' : '过了'), ...span(Math.abs(days))]] : phase === 'spread' ? [[tx('过了'), ...span(days)], ...(share < 0.97 ? [[tx('掉了'), `${count(share * 100)}`, '%'] as Fact] : [])] : []
    return (
      <>
        <WorldTitle title={tx(words.title)} text={tx(words.text)}>
          {facts.length > 0 && <Facts items={facts} />}
          {over && <><Action primary icon={ArrowClockwise} onClick={again}>{tx('再扔一颗')}</Action>{phase === 'glow' && <Action icon={Question} onClick={() => setSheet(0)}>{tx('真的看到过吗')}</Action>}</>}
        </WorldTitle>
        {phase === 'glow' && <Curve now={curve} label={tx('真的一次：AT2019qiz，2019 年')} unit={tx('最亮：94 亿个太阳')} first={tx('开始变亮')} last={tx('半年后')} value={tx('现在：{n} 亿个太阳').replace('{n}', count(Number((bright(curve) / SUNLIGHT / (english ? 1e9 : 1e8)).toPrecision(2)), english ? 2 : 1))} />}
        {phase === 'aim' && <Transport label={tx('擦过黑洞多近')} value={ui.near} min={NEAR[0]} max={NEAR[1]} step={1} onChange={value => { change({ near: value }); theatre.current?.aim() }} onPlay={() => theatre.current?.throw()} playLabel={tx('扔出去')} start={tx('正中')} end={tx('远')} readout={`${far} ${unit}`} note={tx('大小和远近都是真比例，黑洞有一百万个太阳重')} />}
        {(phase === 'glow' || phase === 'spread') && <p className="td-note" data-experience-overlay="true">{tx(phase === 'glow' ? '盘转得比真的慢很多；真的盘主要发紫外线和 X 光，颜色是为了看清' : '碎流画粗了；时间越走越快')}</p>}
      </>
    )
  }
  function heavyView() {
    const words = heavyWords(ui.suns), stop = STOPS.find(s => Math.abs(Math.log10(s.suns / ui.suns)) < 0.02), set = (suns: number, held = false) => { change({ suns }); theatre.current?.aim(held) }
    return (
      <>
        <Tabs label={tx('选一颗黑洞')} value={stop?.id ?? ''} onChange={id => set(STOPS.find(s => s.id === id)!.suns)} tabs={STOPS.map(s => ({ id: s.id as string, label: tx(s.label) }))} />
        <WorldTitle title={tx(words.title)} text={tx(words.text)}>
          <Facts items={[[tx('黑洞的半径'), ...length(holeRadius(ui.suns) * SUN_KM)], [tx('撕裂线离中心'), ...length(tearRadius(ui.suns) * SUN_KM)]]} />
          <Action icon={Question} onClick={() => setSheet(2)}>{tx('为什么越大越温柔')}</Action>
        </WorldTitle>
        <Transport label={tx('黑洞多重')} value={steady(Math.log10(ui.suns))} min={4} max={10} step={0.005} onChange={v => set(10 ** v)} start={tx('轻')} end={tx('重')} readout={`${weight(ui.suns)}${tx('个太阳')}`} note={tx('黑洞和撕裂线是真比例，太阳画大了；按不转的黑洞算')} />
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
  /** Speed at the closest point for a fall from far away: c·√(rs/r). */
  function speed(closest: number): [string, string] { const v = LIGHT * Math.sqrt(Math.min(1, holeRadius(1e6) / Math.max(closest, holeRadius(1e6)))); return english ? [count(Number(v.toPrecision(2))), 'km'] : [count(Number((v / 1e4).toPrecision(2)), 1), '万公里'] }
  function span(days: number): [string, string] { const hours = days * 24; return hours < 1 ? [count(Math.round(hours * 60)), tx('分钟')] : hours < 48 ? [count(hours, hours < 10 ? 1 : 0), tx('小时')] : [count(days), tx('天')] }
}

type Fact = [name: string, value: string, unit: string]
function Facts({ items }: { items: Fact[] }) {
  return <dl className="td-facts">{items.map(([name, value, unit]) => <div key={name}><dt>{name}</dt><dd>{value}{unit && <small>{unit}</small>}</dd></div>)}</dl>
}

const W = 250, H = 86, across = (t: number) => ((t + BEFORE) / (LAST + BEFORE)) * W, up = (t: number) => H - (bright(t) / PEAK) * (H - 10)
const LIGHTS = Array.from({ length: 121 }, (_, i) => -BEFORE + (i / 120) * (LAST + BEFORE)).concat(0).sort((a, b) => a - b), DRAWN = LIGHTS.map((t, i) => `${i ? 'L' : 'M'}${across(t).toFixed(1)} ${up(t).toFixed(1)}`).join('')
/** The brightness of a real one. */
function Curve({ now, label, unit, first, last, value }: { now: number; label: string; unit: string; first: string; last: string; value: string }) {
  const x = across(Math.min(LAST, now)), y = up(Math.min(LAST, now))
  return (
    <figure className="td-curve" data-experience-overlay="true">
      <figcaption>{label}</figcaption>
      <svg viewBox={`0 0 ${W} ${H + 2}`} role="img" aria-label={`${label} ${unit}`}><path d={DRAWN} className="td-all" /><path d={DRAWN} className="td-past" style={{ clipPath: `inset(-6px ${(W - x).toFixed(1)}px -6px -6px)` }} /><circle cx={x} cy={y} r="4.2" /></svg>
      <p><span>{first}</span><b>{value}</b><span>{last}</span></p>
    </figure>
  )
}
