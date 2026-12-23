import { ArrowCounterClockwise, ArrowLeft, ArrowRight, ArrowsOutLineHorizontal, Binoculars, Broadcast, FastForward, Lightning, Planet, Play, Question } from '@phosphor-icons/react'
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareableState } from '~/components/experiences/useShareableState'
import { Action, Card, Hint, ModeBar, Pin, Tabs, Tool, Tools, Transport, WorldStage, WorldTitle } from '~/components/experiences/world-kit'
import { useI18n } from '~/i18n'
import { useExperienceI18n } from '~/i18n/experience'
import { readBoolean, readNumber, readOption } from '~/lib/share-state'
import { BODIES, BODY_IDS, moonsOf, STOPS, STORIES, stopOf, type BodyId, type PlanetId, type StopId } from './bodies'
import { named, type Live, type RealStep, type View } from './layout'
import { AU, CENTRES, dateOf, daysSince2000, gap, LIGHT, placeOf, ranking, UNIT_KM, watch as count, type Centre } from './model'
import { Scene, type Flight, type Names } from './Scene'
import { retryPictures, usePictureState } from './textures'
import { Vector3 } from 'three'
import './styles/solar-system.css'

const VoyagerJourney = lazy(() => import('./voyager/VoyagerJourney'))
const MODES = ['family', 'visit', 'real', 'time', 'voyager'] as const
type ModeId = (typeof MODES)[number]
const STEPS = ['apart', 'row', 'fly'] as const
const CENTRE_IDS = Object.keys(CENTRES) as Centre[]
const GUESSES = ['venus', 'mars', 'mercury'] as const
type Phase = 'ask' | 'count' | 'told'
/** Seconds the count takes on screen. */
const COUNT_SECONDS = 18

export function SolarSystem({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n(), english = useI18n().locale === 'en', incoming = useIncomingShareState()
  const [mode, setMode] = useState<ModeId>(() => readOption(incoming, 'mode', MODES, 'family'))
  const [body, setBody] = useState<BodyId>(() => readOption(incoming, 'body', BODY_IDS, 'sun')), [more, setMore] = useState(() => readBoolean(incoming, 'more', false))
  const [step, setStep] = useState<RealStep>(() => readOption(incoming, 'step', STEPS, 'apart')), [spread, setSpread] = useState(() => readNumber(incoming, 'spread', 0, { min: 0, max: 1 })), [parting, setParting] = useState(false)
  const [centre, setCentre] = useState<Centre>(() => readOption(incoming, 'centre', CENTRE_IDS, 'earth')), [phase, setPhase] = useState<Phase>(() => readBoolean(incoming, 'told', false) ? 'told' : 'ask')
  const [guess, setGuess] = useState<PlanetId | null>(null), [at, setAt] = useState(() => readBoolean(incoming, 'told', false) ? 1 : 0), [running, setRunning] = useState(false)
  const [throttle, setThrottle] = useState(0), [reset, setReset] = useState(0), [craft, setCraft] = useState<1 | 2>(() => readOption(incoming, 'craft', ['1', '2'] as const, '1') === '2' ? 2 : 1)
  const [flown, setFlown] = useState({ target: 'jupiter' as BodyId | null, away: 0 })
  const [still, setStill] = useState(() => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const today = useMemo(() => daysSince2000(Date.now()), [])
  const live = useRef<Live>(null as unknown as Live); live.current ??= { spread, at, start: today, today, eye: new Vector3() }
  const flight = useRef<Flight>({ throttle: 0, target: 'jupiter', speed: 0 }), names = useRef<Names>(new Map()), shown = useRef(0)
  useShareableState({ state: mode === 'visit' ? { mode, body, more } : mode === 'real' ? { mode, step, spread: Math.round(spread * 100) / 100 } : mode === 'time' ? { mode, centre, told: phase === 'told' } : mode === 'voyager' ? { mode, craft } : { mode } })
  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)'), change = () => setStill(query.matches)
    query.addEventListener('change', change)
    return () => query.removeEventListener('change', change)
  }, [])

  const view = useMemo<View>(() => mode === 'visit' ? { mode, body, more } : mode === 'real' ? { mode, step } : mode === 'time' ? { mode, centre } : { mode: 'family' }, [mode, body, more, step, centre])
  const counted = useMemo(() => mode === 'time' ? count(centre, today) : null, [mode, centre, today])

  const tick = useCallback((dt: number) => {
    const l = live.current
    if (parting) { l.spread = Math.min(1, l.spread + dt / (still ? .1 : 7)); if (l.spread === 1) { setParting(false); setSpread(1) } }
    if (running) { l.at = Math.min(1, l.at + dt / COUNT_SECONDS); if (l.at === 1) { setRunning(false); setAt(1); setPhase('told') } }
    if ((shown.current += dt) < .12) return
    shown.current = 0
    if (parting) setSpread(l.spread)
    if (running) setAt(l.at)
    if (mode === 'real' && step === 'fly') {
      const target = flight.current.target
      setFlown({ target, away: target ? away(target, l) : 0 })
    }
  }, [parting, running, still, mode, step])

  const quiet = () => { setParting(false); setRunning(false); setMore(false) }
  const visit = (next: BodyId) => { quiet(); setBody(next); setMode('visit') }
  const real = (next: RealStep) => {
    quiet(); setStep(next); setMode('real')
    if (next === 'apart') { live.current.spread = 0; setSpread(0) }
    if (next === 'fly') {
      const [x, y, z] = placeOf('earth', today)
      // Looking past the Earth towards Jupiter, with the Earth on the right (below on a phone).
      const home = new Vector3(x, y, z), ahead = new Vector3(...placeOf('jupiter', today)).sub(home).normalize(), right = new Vector3(-ahead.z, 0, ahead.x).normalize(), tall = window.innerWidth < window.innerHeight * .9
      live.current.eye.copy(home).multiplyScalar(AU).addScaledVector(ahead, -10).addScaledVector(right, tall ? -.5 : -2.9).add(new Vector3(0, tall ? 1.4 : -.25, 0))
      flight.current = { throttle: 0, target: 'jupiter', speed: 0 }; setThrottle(0); setFlown({ target: 'jupiter', away: away('jupiter', live.current) })
    }
  }
  const time = (next: Centre, start: boolean) => { quiet(); setCentre(next); setMode('time'); live.current.at = 0; setAt(0); setPhase(start ? 'count' : 'ask'); setGuess(null); if (start) setRunning(true) }
  const enter = (next: ModeId) => {
    controls.registerInteraction()
    if (next === 'visit') return visit(body)
    if (next === 'real') return real('apart')
    if (next === 'time') return time('earth', false)
    quiet(); setMode(next)
  }
  // A shared link to the free flight begins beside the Earth too.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (mode === 'real' && step === 'fly') real('fly') }, [])
  const answer = (id: PlanetId) => { setGuess(id); live.current.at = 0; setAt(0); setPhase('count'); setRunning(true) }
  const push = (value: number) => { setThrottle(value); flight.current.throttle = value }
  const aim = (id: BodyId) => { flight.current.target = id; setFlown({ target: id, away: away(id, live.current) }) }
  const pick = (id: BodyId) => { if (mode === 'real' && step === 'fly') return aim(id); if (mode === 'time' && centre === 'earth' && phase === 'ask') { const guessed = GUESSES.find(g => g === id); return guessed && answer(guessed) } if (mode === 'family' || mode === 'visit' || mode === 'real') visit(id) }
  const pickable = useCallback((id: BodyId) => mode !== 'time' && !(mode === 'real' && step === 'fly') && !(mode === 'visit' && id === body), [mode, step, body])

  // On a phone the row of tabs is wider than the screen: keep the current one in the middle.
  useEffect(() => {
    const tab = document.querySelector<HTMLElement>('.wk-tabs [aria-pressed="true"]'), row = tab?.parentElement
    if (tab && row) row.scrollTo({ left: tab.offsetLeft - (row.clientWidth - tab.offsetWidth) / 2, behavior: still ? 'auto' : 'smooth' })
  }, [mode, body, still])

  const labels = named(view), distances = mode === 'real' && (step === 'fly' || (step === 'apart' && spread > .01))
  const note = useCallback((id: BodyId, units: number) => { const el = names.current.get(id)?.note; if (el) { const text = kilometres(units * UNIT_KM, english); if (el.textContent !== text) el.textContent = text } }, [english])
  const stop = stopOf(body), family = BODIES[body].parent ? moonsOf(BODIES[body].parent!) : moonsOf(body), story = STORIES[body]
  const following = nextOf(body)
  const ranked = counted ? ranking(counted, at) : []
  const lightYears = 10 ** (throttle * 4), arrival = flown.target && throttle > 0 ? flown.away / (lightYears * LIGHT) : 0

  return (
    <WorldStage id="solar-system" label={tx('太阳系全家福')} controls={controls} shade={mode === 'family' || mode === 'visit' ? 'side' : 'ends'}>
      {mode !== 'voyager' && <Scene view={view} live={live} flight={flight} names={names} reset={reset} still={still} watch={phase === 'ask' ? null : counted} onTick={tick} onPick={pick} onDistance={note} pickable={pickable} />}
      {mode === 'voyager' && <Suspense fallback={null}><VoyagerJourney key={craft} mission={craft} controls={controls} onMission={setCraft} /></Suspense>}

      {mode !== 'voyager' && <div className="ss-names" data-view={mode} data-step={mode === 'real' ? step : undefined}>
        {labels.map((id, i) => (
          <div key={id} className="ss-name" data-odd={i % 2 === 1 || undefined} data-aim={(mode === 'real' && step === 'fly' && flown.target === id) || undefined} style={{ visibility: 'hidden' }}
            ref={el => { if (el) names.current.set(id, { holder: el, note: distances ? el.querySelector('small') : null }); else names.current.delete(id) }}>
            <Pin always label={tx(BODIES[id].name)} onClick={() => pick(id)} />
            {distances && <small />}
          </div>
        ))}
      </div>}

      {mode === 'family' && (
        <WorldTitle opening kicker={tx('大小按真实比例')} title={tx('太阳系全家福')}
          text={<>{tx('太阳和八颗行星站在一起，谁大谁小，一眼就能看清。')}<br />{tx('你知道吗？平均算下来，离地球最近的行星不是金星，是水星。')}</>}>
          <Action primary icon={Binoculars} onClick={() => visit('sun')}>{tx('从太阳出发')}</Action>
          <Action icon={Question} onClick={() => time('earth', false)}>{tx('为什么是水星')}</Action>
        </WorldTitle>
      )}

      {mode === 'visit' && (
        <>
          <Tabs label={tx('选择看法')} value={stop} onChange={visit} tabs={STOPS.map(id => ({ id, label: tx(BODIES[id].name) }))} />
          <WorldTitle kicker={facts(body, tx, english)} title={tx(BODIES[body].name)} text={tx(more && story.more ? story.more.text : story.text)}>
            {story.more && <Action primary={!more} onClick={() => setMore(m => !m)}>{tx(more ? story.more.back : story.more.act)}</Action>}
            {following && <Action primary={!story.more || more} icon={ArrowRight} onClick={() => visit(following)}>{`${tx('下一站：')}${tx(BODIES[following].name)}`}</Action>}
            {!following && <Action primary icon={ArrowsOutLineHorizontal} onClick={() => real('apart')}>{tx('它们到底隔多远')}</Action>}
            {body === 'moon' && <Action icon={ArrowsOutLineHorizontal} onClick={() => real('row')}>{tx('排给我看')}</Action>}
            {BODIES[body].parent && <Action icon={ArrowLeft} onClick={() => visit(BODIES[body].parent!)}>{`${tx('回到')}${tx(BODIES[BODIES[body].parent!].name)}`}</Action>}
          </WorldTitle>
          <Loading id={body} radar={more} />
        </>
      )}

      {mode === 'real' && (
        <>
          <Tabs label={tx('选择看法')} value={step} onChange={real} tabs={[{ id: 'apart', label: `1 ${tx('还原距离')}` }, { id: 'row', label: `2 ${tx('地月之间')}` }, { id: 'fly', label: `3 ${tx('自己飞')}` }]} />
          {step === 'apart' && (
            <>
              <WorldTitle title={tx(spread < .98 ? '合影里的距离是假的' : '大小没变，只是都太远了')}
                text={tx(spread < .98 ? '真要这么近，早就乱套了。从地球旁边看出去，把真实距离还给它们。' : '除了身边的地球和月球，其余行星全都小得看不见，只剩名字。太阳系里，几乎全是空的。')}>
                <Action primary={spread < .98} icon={spread < .98 ? Play : ArrowCounterClockwise} onClick={() => { if (spread >= .98) { live.current.spread = 0; setSpread(0) } setParting(true) }}>{tx(spread < .98 ? '把距离还回去' : '再看一次')}</Action>
                <Action primary={spread >= .98} icon={ArrowRight} onClick={() => real('row')}>{tx('下一步')}</Action>
              </WorldTitle>
              <Transport label={tx('真实距离')} value={spread} start={tx('合影')} end={tx('真实')} playing={parting} playLabel={tx(parting ? '暂停' : '播放')}
                onPlay={() => { if (!parting && spread >= .98) { live.current.spread = 0; setSpread(0) } setParting(p => !p) }} onChange={v => { setParting(false); live.current.spread = v; setSpread(v) }} />
            </>
          )}
          {step === 'row' && (
            <WorldTitle title={tx('七颗行星，塞得进地球和月球之间')} text={tx('大小和距离都是真的。连木星和土星都放得下，还略有富余。土星侧着放，光环竖起来，不占地方。')}>
              <Action primary icon={ArrowRight} onClick={() => real('fly')}>{tx('下一步')}</Action>
              <Action icon={ArrowLeft} onClick={() => real('apart')}>{tx('上一步')}</Action>
            </WorldTitle>
          )}
          {step === 'fly' && (
            <>
              <WorldTitle title={tx(throttle === 0 ? '试试用光速飞' : lightYears < 40 ? '已经是光速了，窗外几乎没动' : '这么快，才看得出在前进')}
                text={tx(throttle === 0 ? '什么都没有比光更快。先用光速朝木星飞，看看会发生什么。' : lightYears < 40 ? '光从这里到木星，也要走半个多小时。推动滑块，把速度再加上去。' : '点一个名字就朝它飞，拖动画面可以换方向。这种速度现实里做不到。')}>
                {throttle === 0 && <Action primary icon={Lightning} onClick={() => push(.0001)}>{tx('以光速出发')}</Action>}
                {throttle > 0 && lightYears < 40 && <Action primary icon={FastForward} onClick={() => push(.55)}>{tx('再快一百多倍')}</Action>}
                {throttle > 0 && <Action icon={ArrowCounterClockwise} onClick={() => real('fly')}>{tx('回到地球')}</Action>}
                <Action icon={Broadcast} onClick={() => enter('voyager')}>{tx('跟着旅行者飞')}</Action>
              </WorldTitle>
              <Transport label={tx('速度')} value={throttle} start={tx('停')} end={tx('1 万倍光速')} readout={throttle === 0 ? tx('停着') : `${tx('光速')} × ${Math.round(lightYears).toLocaleString('en-US')}`}
                note={flown.target ? `${tx(BODIES[flown.target].name)} · ${kilometres(flown.away * UNIT_KM, english)}${arrival > 1 ? ` · ${tx('还要')} ${duration(arrival, english)}` : ''}` : tx('自由飞行中')} onChange={push} />
            </>
          )}
        </>
      )}

      {mode === 'time' && (
        <>
          <WorldTitle title={title()} text={words()}>
            {centre === 'earth' && phase === 'ask' && GUESSES.map(id => <Action key={id} onClick={() => answer(id)}><i className="ss-dot" style={{ background: BODIES[id].tone }} />{tx(BODIES[id].name)}</Action>)}
            {phase === 'told' && centre !== 'neptune' && <Action primary icon={ArrowRight} onClick={() => time(CENTRE_IDS[CENTRE_IDS.indexOf(centre) + 1], true)}>{`${tx('换到')}${tx(BODIES[CENTRE_IDS[CENTRE_IDS.indexOf(centre) + 1]].name)}${tx('上再数一遍')}`}</Action>}
            {phase === 'told' && centre === 'neptune' && <Action primary icon={Broadcast} onClick={() => enter('voyager')}>{tx('跟着旅行者飞')}</Action>}
          </WorldTitle>
          {phase !== 'ask' && (
            <Card kicker={tx('地日距离 = 1')} title={`${tx('平均离')}${tx(BODIES[centre].name)}${tx('多远')}`}>
              <ol className="ss-rank">
                {ranked.slice(0, centre === 'earth' ? 3 : 4).map((n, i) => (
                  <li key={n.id} data-first={i === 0 || undefined}><span>{tx(BODIES[n.id].name)}</span><i style={{ width: `${n.mean / ranked[Math.min(ranked.length, centre === 'earth' ? 3 : 4) - 1].mean * 100}%` }} /><b>{n.mean.toFixed(centre === 'neptune' ? 3 : 2)}</b></li>
                ))}
              </ol>
            </Card>
          )}
          <Transport label={tx('时间')} value={at} playing={running} playLabel={tx(running ? '暂停' : '播放')} readout={dateText(today + at * CENTRES[centre] * 365.25, english, centre === 'earth' || centre === 'mars')}
            onPlay={() => { if (at >= 1) { live.current.at = 0; setAt(0) } if (phase === 'ask') setPhase('count'); setRunning(r => !r) }}
            onChange={v => { setRunning(false); live.current.at = v; setAt(v); if (phase === 'ask') setPhase('count'); if (v >= 1) setPhase('told') }} />
        </>
      )}

      <ModeBar label={tx('选择看法')} value={mode} onChange={enter} modes={[
        { id: 'family', label: tx('全家福'), icon: Planet }, { id: 'visit', label: tx('逐颗看'), icon: Binoculars }, { id: 'real', label: tx('真实距离'), icon: ArrowsOutLineHorizontal },
        { id: 'time', label: tx('快进'), icon: FastForward }, { id: 'voyager', label: tx('旅行者'), icon: Broadcast },
      ]} />
      {mode === 'family' && <Hint>{tx('点一颗星球就飞过去')}</Hint>}
      {mode === 'visit' && <Hint>{tx(family.length && !BODIES[body].parent ? '卫星其实远得多，点它飞过去' : '拖动转着看 · 滚轮或双指缩放')}</Hint>}
      {mode !== 'voyager' && !(mode === 'real' && step === 'fly') && <Tools><Tool icon={ArrowCounterClockwise} label={tx('复位')} onClick={() => { setMore(false); setReset(n => n + 1) }} /></Tools>}
    </WorldStage>
  )

  function title() {
    if (centre !== 'earth') return phase === 'told' ? tx('还是水星') : `${tx('从')}${tx(BODIES[centre].name)}${tx('上数一数')}`
    if (phase === 'ask') return tx('离地球最近的行星，是哪一颗？')
    if (phase === 'count') return tx('一天一天数过去')
    return tx(guess === 'mercury' ? '你猜对了，是水星' : '是水星')
  }
  function words() {
    if (centre !== 'earth') return phase === 'told' ? tx('八颗行星里，除了水星自己，其他七颗平均最近的邻居都是它。越靠近太阳的，绕到对面时离得越不远。') : `${tx('这次数')} ${CENTRES[centre]} ${tx('年，让外面的行星也多绕几圈。')}`
    if (phase === 'ask') return tx('先猜一个，再让时间快进 8 年，把每一天的距离都记下来。')
    if (phase === 'count') return tx('金线连着此刻离地球最近的那一颗。看它换得有多勤。')
    const share = Math.round((ranked.find(n => n.id === 'mercury')?.share ?? 0) * 100)
    return `${tx('金星能靠得最近，也常常跑到太阳另一边，离得很远。水星紧挨着太阳，再远也有限。这 8 年里，最近的是水星的日子占')} ${share}%${tx('。')}`
  }
}

function Loading({ id, radar }: { id: BodyId; radar: boolean }) {
  const tx = useExperienceI18n(), state = usePictureState(id, radar)
  if (state !== 'failed') return null
  return <div className="ss-failed" role="status" data-experience-overlay="true">{tx('近景没有加载出来')}<Action onClick={retryPictures}>{tx('重试')}</Action></div>
}

const away = (id: BodyId, l: Live) => {
  if (id === 'sun') return l.eye.length()
  const [x, y, z] = placeOf((BODIES[id].parent ?? id) as PlanetId, l.today)
  return gap([x * AU, y * AU, z * AU], l.eye.toArray())
}
/** The Sun, the planets outwards, each followed by its moons. */
function nextOf(id: BodyId): BodyId | null {
  const all: BodyId[] = STOPS.flatMap((s: StopId): BodyId[] => [s, ...moonsOf(s)])
  return all[all.indexOf(id) + 1] ?? null
}
function facts(id: BodyId, tx: (s: string) => string, english: boolean) {
  const { km } = BODIES[id], times = km / BODIES.earth.km
  const size = id === 'earth' ? tx('直径 12,756 公里') : times > 1.5 ? `${tx('直径是地球的')} ${times > 20 ? Math.round(times) : times.toFixed(1)} ${tx('倍')}` : `${tx('直径')} ${english ? Math.round(km * 2).toLocaleString('en-US') : Math.round(km * 2).toLocaleString('en-US')} ${tx('公里')}`
  return size
}
export function kilometres(km: number, english: boolean): string {
  if (english) return km >= 1e9 ? `${(km / 1e9).toFixed(2)} billion km` : km >= 1e6 ? `${(km / 1e6).toFixed(km < 1e7 ? 1 : 0)} million km` : `${(Math.round(km / 1000) * 1000).toLocaleString('en-US')} km`
  return km >= 1e8 ? `${(km / 1e8).toFixed(1)} 亿公里` : km >= 1e4 ? `${Math.round(km / 1e4).toLocaleString('en-US')} 万公里` : `${Math.round(km).toLocaleString('en-US')} 公里`
}
function duration(seconds: number, english: boolean): string {
  const [n, zh, en] = seconds >= 5400 ? [seconds / 3600, '小时', 'h'] : seconds >= 90 ? [seconds / 60, '分钟', 'min'] : [seconds, '秒', 's']
  return `${n < 10 ? n.toFixed(1) : Math.round(n)} ${english ? en : zh}`
}
function dateText(days: number, english: boolean, months: boolean): string {
  const d = dateOf(days)
  if (!months) return english ? String(d.getUTCFullYear()) : `${d.getUTCFullYear()} 年`
  return english ? d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', timeZone: 'UTC' }) : `${d.getUTCFullYear()} 年 ${d.getUTCMonth() + 1} 月`
}
export { SolarSystem as worldRenderer }
