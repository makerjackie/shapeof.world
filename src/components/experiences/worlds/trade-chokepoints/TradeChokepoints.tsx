import './styles/TradeChokepoints.css'

import { ArrowCounterClockwise, ArrowsInLineHorizontal, Compass, Info, LockSimple, MagnifyingGlassMinus, MagnifyingGlassPlus, SlidersHorizontal } from '@phosphor-icons/react'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'

import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareableState, useShareCapture } from '~/components/experiences/useShareableState'
import { Card, Hint, StepBar, Tool, Tools, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { useI18n } from '~/i18n'
import { useExperienceI18n } from '~/i18n/experience'
import { readOption, readPattern } from '~/lib/share-state'
import { useWorldReducedMotion } from '~/lib/world-motion'
import { about, byOil, change, headline, late, OIL, type Change } from './facts'
import { GATES, LANES, latitude, PLACES, voyage, type Closed, type GateId } from './network'
import { GATE_SPOT, Stage, type Frame } from './stage'

const WORLD_ID = 'trade-chokepoints'
const STEPS = ['open', 'suez', 'stuck', 'hormuz', 'all'] as const
type StepId = (typeof STEPS)[number]
type Chapter = 'sea' | 'suez' | 'hormuz' | 'all'
const CHAPTER: Record<StepId, Chapter> = { open: 'sea', suez: 'suez', stuck: 'suez', hormuz: 'hormuz', all: 'all' }

const NONE: Closed = new Set()
const HERO = LANES.find(lane => lane.id === 'cn-nwe')!, GULF = LANES.find(lane => lane.id === 'gulf-cn')!
/** What each gate looks like from close by: west, east, south, north. */
const CLOSE: Record<GateId, readonly [number, number, number, number]> = {
  suez: [30, 35.6, 28.3, 32.7], bab: [40.2, 47.6, 10.2, 15.4], hormuz: [51.4, 60.4, 23.2, 29], malacca: [96.6, 105.8, -.4, 7], panama: [-82.4, -76.9, 6.9, 11.2], bosporus: [25.6, 31.2, 39.4, 42.5], danish: [8, 15.4, 53.9, 58.4],
}
/** On which side of its gate the name stands. */
const SIDE: Record<GateId, 'l' | 'r' | 't' | 'b'> = { suez: 'l', bab: 'l', hormuz: 'r', malacca: 'b', panama: 'l', bosporus: 'r', danish: 't' }
/** How the shut gates are written in a link: suez.panama */
const readGates = (raw: string | undefined): Closed => new Set((raw ?? '').split('.').filter((id): id is GateId => (GATES as readonly string[]).includes(id)))

/** Counts from the old figure to the new one. */
function Rolling({ from, to, show = String }: { from: number; to: number; show?: (value: number) => string }) {
  const calm = useWorldReducedMotion(), [value, setValue] = useState(calm ? to : from)
  useEffect(() => {
    if (calm) { setValue(to); return }
    let raf = 0
    const start = performance.now(), tick = (now: number) => {
      const t = Math.min(1, (now - start) / 1500), k = 1 - (1 - t) ** 3
      setValue(from + (to - from) * k)
      if (t < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [from, to, calm])
  return <>{show(value)}</>
}

export function TradeChokepoints({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n(), { locale } = useI18n(), calm = useWorldReducedMotion()
  const incoming = useIncomingShareState()
  const canvas = useRef<HTMLCanvasElement>(null), root = useRef<HTMLDivElement>(null), stage = useRef<Stage | null>(null)
  const [step, setStep] = useState<StepId>(() => readOption(incoming, 'step', STEPS, 'open'))
  const [closed, setClosed] = useState<Closed>(() => !Object.hasOwn(incoming, 'shut') && step === 'stuck' ? new Set<GateId>(['suez']) : step === 'open' ? NONE : readGates(readPattern(incoming, 'shut', /^[a-z.]+$/, '')))
  const [last, setLast] = useState<GateId | null>(() => [...closed].at(-1) ?? null)
  const [near, setNear] = useState<GateId | null>(() => { const id = readOption(incoming, 'near', ['', ...GATES] as const, ''); return step === 'all' && id ? id : null })
  const [table, setTable] = useState(false)
  /** Suez is shut close by; once the line has formed the camera draws back to show the way round Africa. */
  const [away, setAway] = useState(() => step === 'suez' && closed.has('suez'))
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading')
  const [hours, setHours] = useState(24)
  const done = step === 'suez' ? closed.has('suez') : step === 'stuck' ? !closed.has('suez') : step === 'hormuz' ? closed.has('hormuz') : false

  const gateName: Record<GateId, string> = { suez: tx('苏伊士运河'), panama: tx('巴拿马运河'), malacca: tx('马六甲海峡'), hormuz: tx('霍尔木兹海峡'), bab: tx('曼德海峡'), bosporus: tx('博斯普鲁斯海峡'), danish: tx('波罗的海出口') }
  const gateShort: Record<GateId, string> = { suez: tx('苏伊士'), panama: tx('巴拿马'), malacca: tx('马六甲'), hormuz: tx('霍尔木兹'), bab: tx('曼德'), bosporus: tx('博斯普鲁斯'), danish: tx('波罗的海') }
  const placeName: Record<string, string> = { SHA: tx('上海'), SZX: tx('深圳'), TYO: tx('东京'), LAX: tx('洛杉矶'), NYC: tx('纽约'), HOU: tx('休斯敦'), RTM: tx('鹿特丹'), PIR: tx('雅典'), PRI: tx('圣彼得堡'), RAS: tx('波斯湾'), ODS: tx('黑海'), BON: tx('尼日利亚'), SAN: tx('桑托斯'), PHE: tx('澳大利亚'), SIN: tx('新加坡'), CAP: tx('好望角') }
  const detour: Record<GateId, string> = {
    suez: tx('绕好望角'), bab: tx('绕好望角'), hormuz: tx('没有海路，管道只能运走一小部分'), malacca: tx('走龙目海峡或巽他海峡'), panama: tx('走苏伊士，或绕好望角'), bosporus: tx('没有海路'), danish: tx('小船走基尔运河，大船没路'),
  }

  const gates: readonly GateId[] = step === 'open' ? [] : step === 'all' ? GATES : step === 'hormuz' ? ['hormuz'] : step === 'stuck' && done ? [] : ['suez']

  /* ------------------------------------------------------------- the picture */
  useEffect(() => {
    if (!canvas.current) return
    let made: Stage
    try { made = new Stage(canvas.current, window.innerWidth < 720 || window.innerHeight < 480 ? 250 : 340) } catch { setState('failed'); return }
    stage.current = made
    made.setCalm(calm)
    made.onReady = () => setState('ready')
    made.onScale = ({ rate }) => { const h = rate * 24; setHours(h > 21 ? 24 : h > 9 ? 12 : h > 4.5 ? 6 : h > 2.4 ? 3 : h > 1.4 ? 2 : 1) }
    made.restart(closed, step === 'stuck', closed.size ? 40 : 0)
    made.start()
    const observer = new ResizeObserver(() => { made.resize(); aimRef.current(0) })
    observer.observe(canvas.current)
    // The wheel zooms towards the pointer; a trackpad pinch arrives as a wheel with ctrl held.
    const node = canvas.current, wheel = (event: WheelEvent) => { event.preventDefault(); const box = node.getBoundingClientRect(); made.zoom(Math.exp(-event.deltaY * (event.ctrlKey ? .012 : .0022)), event.clientX - box.left, event.clientY - box.top) }
    node.addEventListener('wheel', wheel, { passive: false })
    return () => { observer.disconnect(); node.removeEventListener('wheel', wheel); made.dispose(); stage.current = null }
    // The stage is built once; everything after that is told to it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => { stage.current?.setCalm(calm) }, [calm])
  useEffect(() => {
    const zh = locale !== 'en', font = zh ? "'Songti SC', 'STSong', 'Noto Serif SC', serif" : "'Cormorant Garamond', Georgia, serif"
    stage.current?.write([
      { text: tx('印度洋'), lon: 75, lat: -17, wide: zh ? 26 : 38 }, { text: tx('大西洋'), lon: -34, lat: 27, wide: zh ? 24 : 36, turn: 0 }, { text: tx('南大西洋'), lon: -15, lat: -20, wide: zh ? 26 : 34 },
      { text: tx('太平洋'), lon: -150, lat: 6, wide: zh ? 30 : 44 }, { text: tx('太平洋'), lon: 158, lat: 14, wide: zh ? 24 : 34 },
    ], font)
  }, [locale, tx])

  /** Moves the camera to what this step is about, clear of the words. */
  const aim = (seconds?: number) => {
    const made = stage.current, box = root.current?.getBoundingClientRect()
    if (!made || !box) return
    const rect = (name: string) => root.current!.closest('.wk')?.querySelector(name)?.getBoundingClientRect()
    const title = rect('.wk-title'), bar = rect('.wk-steps'), read = rect('.tc-foot'), hint = rect('.wk-hint'), wide = box.width / box.height > .9 && (box.width > 720 || box.height <= 510)
    const bottom = bar ? box.bottom - Math.min(bar.top, !wide && read?.height ? read.top : bar.top) + 10 : 90
    const left = wide && title ? title.right - box.left + 22 : 12, top = wide ? 62 : (title ? title.bottom - box.top : 200) + 8
    const show = (frame: Frame) => made.look(made.fit(frame), seconds)
    if (step === 'open') { show(wide ? { w: -62, e: 134, s: -40, n: 60, fill: true } : { w: -13, e: 127, s: -52, n: 73, top, bottom }); return }
    if (near) { const [w, e, s, n] = CLOSE[near]; show({ w, e, s, n, left, right: 16, top, bottom }); return }
    if (step === 'suez' && !away) show(wide ? { w: 21, e: 47, s: 18.5, n: 37.5, left, right: 16, top, bottom } : { w: 27.5, e: 40.5, s: 18, n: 35.5, top, bottom })
    else if (step === 'suez') show(wide ? { w: -20, e: 128, s: -42, n: 57, left, top, bottom } : { w: -19, e: 127, s: -39, n: 57, top, roof: top, bottom: hint?.height ? box.bottom - hint.top + 6 : bottom })
    else if (step === 'stuck') show(wide ? { w: 30, e: 35.8, s: 28.5, n: 32.5, left, top, bottom } : { w: 30.9, e: 34.2, s: 28.9, n: 32.1, top, bottom })
    else if (step === 'hormuz') show({ w: 48, e: 62, s: 21, n: 30.8, left, right: 16, top, bottom })
    else if (wide) show({ w: -96, e: 146, s: -52, n: 66, left, top, bottom })
    else {
      // A phone cannot show the whole world at a useful size: it goes where the change is.
      const c = headline(closed, last), usual = c && voyage(c.lane.from, c.lane.to, NONE), now = c && voyage(c.lane.from, c.lane.to, closed)
      const west = !!last && last === 'panama' && closed.has(last)
      show(west && usual && now ? { w: -96, e: 128, s: -44, n: 60, top, bottom } : { w: -13, e: 127, s: -48, n: 66, top, bottom })
    }
  }
  const aimRef = useRef(aim)
  aimRef.current = aim
  useLayoutEffect(() => { aimRef.current() }, [step, near, state, last, away])
  const shutNow = closed.has('suez')
  useEffect(() => {
    if (step !== 'suez' || !shutNow) { setAway(false); return }
    const timer = window.setTimeout(() => setAway(true), 4600)
    return () => window.clearTimeout(timer)
  }, [step, shutNow])

  /* ------------------------------------------------------------------ steps */
  const go = useCallback((id: StepId) => {
    const made = stage.current, shut: Closed = id === 'stuck' ? new Set<GateId>(['suez']) : NONE
    setStep(id); setNear(null); setTable(false); setClosed(shut); setLast(id === 'stuck' ? 'suez' : null)
    if (!made) return
    // The next chapter does not open on ships still sailing the long way round from the last one.
    if (id === 'stuck' || made.fleet.disturbed) made.restart(shut, id === 'stuck', id === 'stuck' ? 14 : 0)
    else { made.fleet.hold = false; made.shut(shut) }
  }, [])
  const toggle = (gate: GateId) => {
    const next = new Set(closed)
    if (next.has(gate)) next.delete(gate); else next.add(gate)
    setClosed(next)
    setLast(next.has(gate) ? gate : [...next].at(-1) ?? null)
    if (stage.current) stage.current.fleet.hold = false
    stage.current?.shut(next)
  }
  useEffect(() => {
    const made = stage.current
    if (!made) return
    // The Ever Given is the gate of her own step.
    made.gates = step === 'stuck' ? [] : gates
    made.stick(step === 'stuck' && !done, step === 'stuck' && done)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, done, state])
  const news = useMemo<Change | null>(() => step === 'suez' ? change(HERO, away ? closed : NONE) : step === 'hormuz' ? change(GULF, closed) : step === 'all' ? headline(closed, last) : null, [step, closed, last, away])
  useEffect(() => {
    if (!news || step === 'stuck') { stage.current?.course(null, null); return }
    const { from, to } = news.lane, usual = voyage(from, to, NONE), now = step === 'suez' && !away ? usual : voyage(from, to, closed)
    stage.current?.course(usual, now && usual && Math.abs(now.km - usual.km) < 1 ? usual : now)
  // `news` already says what `closed` means here.
  }, [news, closed, step, state])

  const steps: Step<Chapter>[] = [
    { id: 'open', chapter: 'sea', title: tx('看船'), enter: () => go('open') },
    { id: 'suez', chapter: 'suez', title: tx('关上苏伊士'), enter: () => go('suez'), show: () => toggle('suez'), seconds: 14 },
    { id: 'stuck', chapter: 'suez', title: tx('2021 年真的堵过'), enter: () => go('stuck'), show: () => toggle('suez'), seconds: 9 },
    { id: 'hormuz', chapter: 'hormuz', title: tx('绕不开的门'), enter: () => go('hormuz'), show: () => toggle('hormuz'), seconds: 10 },
    { id: 'all', chapter: 'all', title: tx('七道门，随你关'), enter: () => go('all') },
  ]
  const shut = [...closed].join('.')
  useShareableState({
    state: { step, ...(shut || step === 'stuck' ? { shut: shut || 'none' } : {}), ...(near && step === 'all' ? { near } : {}) },
    summary: news && news.after !== null && news.km > 1 ? `${placeName[news.lane.from]} → ${placeName[news.lane.to]}  ${Math.round(news.before)} → ${Math.round(news.after)} ${tx('天')}` : undefined,
  })
  useShareCapture(useCallback(() => stage.current?.capture() ?? null, []))

  /* ------------------------------------------------------------------ hands */
  const hands = useRef(new Map<number, { x: number; y: number }>())
  const down = (event: ReactPointerEvent<HTMLCanvasElement>) => { hands.current.set(event.pointerId, { x: event.clientX, y: event.clientY }); event.currentTarget.setPointerCapture(event.pointerId) }
  const slide = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const old = hands.current.get(event.pointerId), made = stage.current
    if (!old || !made) return
    const others = [...hands.current].filter(([id]) => id !== event.pointerId).map(([, at]) => at), here = { x: event.clientX, y: event.clientY }
    if (others[0]) {
      const box = event.currentTarget.getBoundingClientRect(), was = Math.hypot(old.x - others[0].x, old.y - others[0].y), is = Math.hypot(here.x - others[0].x, here.y - others[0].y)
      made.drag((here.x - old.x) / 2, (here.y - old.y) / 2)
      if (was > 8) made.zoom(is / was, (here.x + others[0].x) / 2 - box.left, (here.y + others[0].y) / 2 - box.top)
    } else made.drag(here.x - old.x, here.y - old.y)
    hands.current.set(event.pointerId, here)
  }
  const up = (event: ReactPointerEvent<HTMLCanvasElement>) => { hands.current.delete(event.pointerId) }

  /* ------------------------------------------------------------------ words */
  const number = (value: number) => about(value).toLocaleString('en-US')
  const route = (c: Change) => `${placeName[c.lane.from]} → ${placeName[c.lane.to]}`
  const story = (gate: GateId): string => {
    if (gate === 'suez' || gate === 'bab') return tx('亚洲到欧洲的船，全都绕过整个非洲。')
    if (gate === 'hormuz') return tx('波斯湾只有这一个出口。里面的船出不来，外面的船进不去。')
    if (gate === 'malacca') return tx('船从印度尼西亚的岛之间穿过去，路远一点，还走得通。')
    if (gate === 'panama') return closed.has('suez') || closed.has('bab') ? tx('苏伊士也过不去，去美国东岸只剩好望角这条路。') : tx('去美国东岸的船掉头往西，改走苏伊士。')
    if (gate === 'bosporus') return tx('黑海只有这一个出口，粮食和石油都等在里面。')
    return tx('小船改走德国的基尔运河。大油轮太深，过不去。')
  }
  const delay = news ? late(news) ?? 0 : 0
  const words: Record<StepId, { title: string; text: string }> = {
    open: { title: tx('关掉一条海峡，世界要多绕多远？'), text: tx('跨国买卖的货物，按重量算，八成以上坐船。') },
    suez: away ? { title: tx('你买的东西，晚到 {n} 天').replace('{n}', String(delay)), text: tx('船一条条掉头，去绕整个非洲。2024 年红海不太平，很多船真的这样绕过。') }
      : done ? { title: tx('门口堵起来了'), text: tx('后面的船还在来。') } : { title: tx('去欧洲，走苏伊士最近'), text: tx('红栏杆立在运河上。点一下，把它拉上。') },
    stuck: done ? { title: tx('拖开了，船又走起来'), text: tx('等在两头的 422 条船，到 4 月 3 日才全部通过。') } : { title: tx('2021 年，它真的堵过'), text: tx('长赐号，400 米长，3 月 23 日横在运河里，一卡就是 6 天。点它一下，拖开。') },
    hormuz: done ? { title: tx('没有别的路，只能等'), text: tx('里面的船出不来，外面的船进不去。2026 年真的断过：2 月每天过 129 条船，3 月只剩 6 条。') } : { title: tx('有的门，绕都没处绕'), text: tx('波斯湾只有霍尔木兹这一个出口，平常全球五分之一的石油从这里过。拉上它。') },
    all: last && closed.has(last) ? { title: `${gateName[last]}${locale === 'en' ? ' ' : ''}${tx('关上了')}`, text: story(last) } : { title: tx('七道门，随你关'), text: tx('关一道，再关一道。看哪几道一关，船就真的到不了。') },
  }
  const target = near ?? last ?? (step === 'hormuz' ? 'hormuz' : 'suez')
  const pin = (lon: number, lat: number, lift = 0) => (node: HTMLElement | null) => node ? stage.current?.pin(node, lon, lat, lift) : undefined

  const reading: ReactNode = news && (
    <div className="tc-read" key={`${news.lane.id}-${news.after === null ? 'cut' : Math.round(news.km)}${done && !away ? '!' : ''}`} aria-live="polite">
      <small>{route(news)}</small>
      {step === 'suez' && done && !away ? <b className="is-cut"><s>{Math.round(news.before)}</s>{tx('走不了')}</b> : news.after === null ? <b className="is-cut">{tx('到不了')}</b> : (
        <b>{news.km > 1 && <><s>{Math.round(news.before)}</s><i aria-hidden="true">→</i></>}<Rolling from={news.before} to={news.after} show={value => String(Math.round(value))} /><em>{tx('天')}</em></b>
      )}
      {step === 'all' && news.after !== null && news.km > 1 && <p>{tx('多走约')} <strong><Rolling from={0} to={news.km} show={number} /></strong> {tx('公里')}</p>}
    </div>
  )

  return (
    <WorldStage id={WORLD_ID} label={tx('关掉一条海峡，世界要多绕多远？')} controls={controls} shade="none">
      <div ref={root} className="tc" data-step={step} data-ready={state === 'ready' || undefined}>
        <canvas ref={canvas} aria-label={tx('海图上的货船和七道闸门')} onPointerDown={down} onPointerMove={slide} onPointerUp={up} onPointerCancel={up} />
      </div>
      {state !== 'ready' && <p className="tc-wait" data-failed={state === 'failed' || undefined}>{state === 'failed' ? tx('这台设备画不出海图。换一个浏览器试试。') : tx('正在铺开海图…')}</p>}

      {state === 'ready' && (
        <div className="tc-pins" data-experience-overlay="true">
          {news && (step !== 'suez' || away) && [news.lane.from, news.lane.to].map(id => <span key={id} ref={pin(...PLACES[id])} className="tc-port" data-side={PLACES[id][0] > 100 || PLACES[id][0] < -90 ? 'l' : undefined}><i /><b>{placeName[id]}</b></span>)}
          {((step === 'suez' && away) || step === 'all') && <span ref={pin(18.4, -34.5)} className="tc-port is-cape"><i /><b>{placeName.CAP}</b></span>}
          {gates.map(gate => {
            const spot = GATE_SPOT[gate]
            return (
              <span key={gate} ref={pin(spot.x, latitude(spot.y))} className="tc-gate" data-side={SIDE[gate]} data-shut={closed.has(gate) || undefined} data-call={(step !== 'all' && !done) || undefined}>
                <button type="button" aria-pressed={closed.has(gate)} aria-label={`${step === 'stuck' && !done ? tx('长赐号') : gateName[gate]} · ${closed.has(gate) ? tx('打开') : tx('关上')}`} onClick={() => toggle(gate)}>
                  <span>{step === 'stuck' && !done ? tx('长赐号') : gateShort[gate]}</span>
                </button>
              </span>
            )
          })}
        </div>
      )}

      <WorldTitle key={`${step}${done ? '+' : ''}${away ? '>' : ''}${step === 'all' ? last ?? '' : ''}`} opening={step === 'open'} title={words[step].title} text={words[step].text} more={reading || undefined} />

      {step === 'all' && (
        <div className="tc-foot tc-chips" role="group" aria-label={tx('七道门')} data-experience-overlay="true">
          {byOil.map(gate => <button key={gate} type="button" aria-pressed={closed.has(gate)} onClick={() => toggle(gate)}>{gateShort[gate]}</button>)}
        </div>
      )}

      {table && (
        <Card kicker={tx('每天运多少石油')} title={tx('七道门，谁更要紧')} onClose={() => setTable(false)} closeLabel={tx('关闭')}>
          <table className="tc-table"><tbody>
            {byOil.map(gate => <tr key={gate}><th scope="row">{gateName[gate]}<small>{detour[gate]}</small></th><td>{OIL[gate].toFixed(1)}</td></tr>)}
          </tbody></table>
          <p>{tx('单位是百万桶一天，2025 年上半年，美国能源信息署。苏伊士含旁边的输油管。')}</p>
          <p>{tx('航线画的是主干航道，不是每条船的真实轨迹。船和运河都画大了。天数按每小时 13.5 海里一直走来算，和联合国贸发会议 2024 年给的深圳到鹿特丹 31 天、41 天对得上，不含排队和靠港。')}</p>
        </Card>
      )}

      {step !== 'open' && (
        <Tools>
          <Tool icon={Info} label={tx('七道门的数字')} pressed={table} onClick={() => setTable(!table)} />
          {step !== 'stuck' && <Tool icon={near ? MagnifyingGlassMinus : MagnifyingGlassPlus} label={near ? tx('拉回全球') : tx('凑近看船')} pressed={!!near} onClick={() => setNear(near ? null : target)} />}
          <Tool icon={ArrowCounterClockwise} label={tx('重来')} onClick={() => go(step)} />
        </Tools>
      )}
      <Hint>{tx('船画大了。画面走 1 秒，海上约')} {(hours === 24 ? tx('1 天') : hours === 1 ? tx('1 小时') : `${hours} ${tx('小时')}`).replace(' ', '\u00a0')}</Hint>
      <StepBar world={WORLD_ID} label={tx('选择看哪里')} steps={steps} now={step} shown={done} chapters={[
        { id: 'sea', label: tx('看船'), icon: Compass }, { id: 'suez', label: tx('苏伊士'), icon: ArrowsInLineHorizontal }, { id: 'hormuz', label: tx('霍尔木兹'), icon: LockSimple }, { id: 'all', label: tx('七道门'), icon: SlidersHorizontal },
      ]} />
    </WorldStage>
  )
}
