import { markWorldSound } from '~/lib/app-bridge'
import { ArrowCounterClockwise, ArrowsOutLineHorizontal, Binoculars, Broadcast, FastForward, ListMagnifyingGlass, Planet } from '@phosphor-icons/react'
import { lazy, Suspense, useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useRegisterExperienceCapabilities } from '~/components/experiences/ExperienceCapabilities'
import { GUIDE_AUTOPLAY_EVENT, GUIDE_AUTOPLAY_STATE_EVENT } from '~/components/experiences/guide-events'
import { useIncomingShareState, useShareableState } from '~/components/experiences/useShareableState'
import { Action, Hint, Pin, StepBar, Tool, Tools, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { useI18n } from '~/i18n'
import { useExperienceI18n } from '~/i18n/experience'
import { BODIES, type BodyId, type PlanetId } from './bodies'
import { aim, arrive, destination, LIGHT_MARK, speedFor, startAtEarth, throttleFor } from './flight'
import { isTall } from './frame'
import { EMPTY } from './gap'
import type { Names } from './labels'
import { keyOf, named } from './layout'
import { METRICS, ranking, UNIT_KM, watch, type Metric } from './model'
import { Compare, DestinationList, kilometres, Real, Visit } from './panels'
import { ORBIT_SECONDS } from './satellites'
import { Scene } from './Scene'
import { advancePulse, freshSignal, guessSeconds } from './signal'
import { useSolarAudio, useSoundTool } from './sound'
import { retryPictures, usePictureState } from './textures'
import { CENTRES_LIST, freshPose, GUESSES, guided, headline, onRoute, publish, readTour, SCALES, SEGMENTS, startIndex, stepId, visit, visitChapter, visits, voyage, voyageId, type Chapter, type Page } from './tour'
import './styles/solar-system.css'

export { kilometres } from './panels'
const VoyagerJourney = lazy(() => import('./voyager/VoyagerJourney'))
const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
const tall = () => isTall(window.innerWidth, window.innerHeight)
const COUNT_SECONDS = 7

export function SolarSystem({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n(), en = useI18n().locale === 'en', incoming = useIncomingShareState()
  const [first] = useState(() => readTour(incoming, tall(), reduced()))
  const [page, setPage] = useState<Page>(first.page), [still, setStill] = useState(reduced)
  const [seen, setSeen] = useState(first.shown), [reset, setReset] = useState(0), [list, setList] = useState(false)
  const [metric, setMetric] = useState<Metric>(first.metric), [guess, setGuess] = useState<PlanetId | null>(first.guess)
  const [segment, setSegment] = useState(() => first.page.mode === 'voyager' ? startIndex(first.page) : 0)
  const backingAway = useRef(false)
  const [automatic, setAutomatic] = useState(false)
  const live = useRef(first.live), flight = useRef(first.flight), names = useRef<Names>(new Map())
  const running = useRef(false), review = useRef(0), rowTime = useRef(0), report = useRef(0), changed = useRef(false)
  const [, refresh] = useReducer((n: number) => n + 1, 0)
  const sound = useSolarAudio(), speaker = useSoundTool()
  useRegisterExperienceCapabilities('solar-system-sound', { hasWorldAudio: true })
  const { mode } = page, now = stepId(page, segment), l = live.current, f = flight.current
  const gap = page.mode === 'visit' && page.orbit && page.body === 'earth'
  const shown = seen || page.mode === 'real' && page.step === 'row'
  const signal = page.mode === 'real' && page.step === 'signal'
  const fly = page.mode === 'real' && page.step === 'fly'
  const watchFor = page.mode === 'time' ? page.centre : null
  const counted = useMemo(() => watchFor ? watch(watchFor, l.today) : null, [watchFor, l.today])
  const distances = fly || (page.mode === 'real' && page.step === 'apart' && l.spread > .01)

  const result = page.mode === 'time' && counted && l.at >= 1 ? ranking(counted, l.at, metric)[0] : null
  // In the hands-free replay, show the actual sampled encounter without
  // shortening the interval used to rank the planets.
  const reviewAt = automatic && metric === 'closest' && counted && result ? result.closestAt / (counted.samples - 1) : undefined

  const suspendTour = useCallback(() => {
    if (automatic) window.dispatchEvent(new CustomEvent(GUIDE_AUTOPLAY_EVENT, { detail: { worldId: 'solar-system', playing: false } }))
    changed.current = true
  }, [automatic])
  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)')
    const change = () => {
      setStill(query.matches)
      if (query.matches) {
        if (backingAway.current) l.orbit = EMPTY
        backingAway.current = false; running.current = false; f.throttle = f.speed = 0; f.demo = null
        window.dispatchEvent(new CustomEvent(GUIDE_AUTOPLAY_EVENT, { detail: { worldId: 'solar-system', playing: false } }))
      }
    }
    const auto = (e: Event) => {
      const { worldId, playing } = (e as CustomEvent).detail ?? {}
      if (worldId === 'solar-system') setAutomatic(!!playing)
    }
    query.addEventListener('change', change); window.addEventListener(GUIDE_AUTOPLAY_STATE_EVENT, auto)
    return () => { query.removeEventListener('change', change); window.removeEventListener(GUIDE_AUTOPLAY_STATE_EVENT, auto) }
  }, [f])

  const enter = (next: Page) => {
    // A new body already has a pitch of its own at the next sound update.
    if (next.mode !== 'voyager' && (page.mode === 'voyager' || keyOf(next) !== keyOf(page))) markWorldSound()
    running.current = false; review.current = rowTime.current = 0; changed.current = true
    f.demo = null; f.throttle = f.speed = 0
    l.at = l.orbit = l.spread = l.elapsed = 0; l.row = .5; l.pose = freshPose(); l.restore = null
    l.signal = freshSignal()
    // Without motion, start where both worlds are already in the picture.
    if (still && next.mode === 'visit' && next.orbit && next.body === 'earth') l.orbit = EMPTY
    backingAway.current = !still && next.mode === 'visit' && next.orbit && next.body === 'earth'
    setList(false); setSeen(false); setMetric('mean'); setGuess(null)
    if (next.mode === 'voyager') setSegment(startIndex(next))
    if (next.mode === 'real' && next.step === 'fly') startAtEarth(f, l.eye, tall())
    if ((next.mode === 'visit' && next.orbit && next.body !== 'earth' || next.mode === 'time' && next.centre !== 'earth') && !still) {
      running.current = true; setSeen(true)
    }
    setReset(n => n + 1); setPage(next)
  }

  const tick = (dt: number) => {
    if (page.mode === 'voyager') return
    if (!still && !list) l.elapsed += dt
    if (backingAway.current && !list) {
      l.orbit = Math.min(EMPTY, l.orbit + dt * EMPTY / 1.5)
      if (l.orbit === EMPTY) backingAway.current = false
      changed.current = true
    }
    if (running.current && !list) {
      if (signal) {
        l.signal.progress = advancePulse(l.signal.progress, dt)
        if (l.signal.progress >= 1) running.current = false
      } else if (page.mode === 'time') {
        l.at = Math.min(1, l.at + dt / (page.centre === 'earth' && !guess && !automatic ? 2.2 : COUNT_SECONDS))
        if (l.at >= 1) running.current = false
      } else if (page.mode === 'real' && page.step === 'apart') {
        l.spread = Math.min(1, l.spread + dt / 1.6)
        if (l.spread >= 1) running.current = false
      } else if (page.mode === 'real' && page.step === 'row') {
        rowTime.current += dt
        l.row = .5 - .5 * Math.sin(rowTime.current * Math.PI / 4)
        if (rowTime.current >= 8) { running.current = false; l.row = .5; rowTime.current = 0 }
      } else if (page.mode === 'visit' && page.orbit) {
        l.orbit = Math.min(1, l.orbit + dt / (gap ? 3.65 : ORBIT_SECONDS))
        if (l.orbit >= 1) running.current = false
      }
      changed.current = true
    }
    if (automatic && page.mode === 'time' && page.centre === 'earth' && l.at === 1 && !list && !document.hidden) {
      review.current += dt
      const nextMetric = METRICS[Math.min(2, Math.floor(review.current / 3))]
      if (metric !== nextMetric) setMetric(nextMetric)
    }
    const nearest = counted && seen ? counted.current(reviewAt ?? l.at).id : null
    sound.current?.update({ scene: page, progress: signal ? l.signal.progress : l.orbit + l.at + l.spread, speed: fly ? f.speed : 0, nearest, moving: running.current })
    if ((report.current += dt) >= .095) {
      report.current = 0
      if (changed.current || fly || page.mode === 'visit' && page.body === 'jupiter') { changed.current = false; refresh() }
    }
  }
  const toggle = () => {
    if (signal) {
      l.signal.large = !l.signal.large
      refresh()
    } else if (page.mode === 'visit') {
      if (page.body === 'jupiter') l.elapsed = 6
      setPage({ ...page, more: !page.more }); setSeen(true)
    } else if (fly) {
      if (f.arrived) return enter(page)
      seek(speedFor(f.throttle) > 1.1 || !f.throttle ? LIGHT_MARK : throttleFor(500))
    }
  }
  const play = (demo = false) => {
    if (gap) {
      backingAway.current = false
      if (still) { l.orbit = l.orbit >= 1 ? EMPTY : 1; setSeen(l.orbit === 1) }
      else {
        l.orbit = l.orbit >= 1 ? EMPTY : Math.max(EMPTY, l.orbit)
        running.current = !running.current; setSeen(true)
      }
      refresh()
      return
    }
    if (signal) {
      if (l.signal.progress >= 1) l.signal.progress = 0
      if (!l.signal.progress) l.signal.demo = demo
      running.current = !still && !running.current
      if (still) l.signal.progress = 1
      setSeen(true); refresh()
      return
    }
    if (fly) {
      if (f.arrived) { startAtEarth(f, l.eye, tall()); setReset(n => n + 1) }
      seek(f.throttle ? 0 : LIGHT_MARK)
      return
    }
    if (still && page.mode === 'real' && page.step === 'apart') {
      l.spread = l.spread >= 1 ? 0 : 1; setSeen(l.spread > 0); refresh(); return
    }
    if (l.at >= 1) { l.at = 0; review.current = 0 }
    if (l.spread >= 1) l.spread = 0
    if (l.orbit >= 1) l.orbit = 0
    running.current = !running.current
    setSeen(true); refresh()
  }
  function seek(value: number) {
    suspendTour(); backingAway.current = false; running.current = false
    if (signal) {
      l.signal.estimate = guessSeconds(value); l.signal.progress = 0; l.signal.demo = false
      refresh()
      return
    }
    setSeen(!gap || value > EMPTY)
    if (page.mode === 'time') { l.at = value; review.current = 0 }
    if (page.mode === 'visit') l.orbit = value
    if (page.mode === 'real') {
      if (page.step === 'apart') l.spread = value
      else if (page.step === 'row') {
        l.row = value
        rowTime.current = value === .5 ? 0 : 4 + 4 / Math.PI * Math.asin(2 * value - 1)
      } else {
        f.demo = null; f.throttle = value
        if (value > 0) f.arrived = false
      }
    }
    refresh()
  }
  const playByHand = () => { suspendTour(); play() }
  const playback = { playing: running.current, play: playByHand, seek }
  const show = () => {
    setSeen(true)
    if (signal) {
      l.signal.large = false
      play(true)
    } else if (gap) play()
    else if (fly) {
      if (!f.target) startAtEarth(f, l.eye, tall())
      if (still) arrive(f, l.eye, tall() ? 1.85 : 1.14)
      else { f.demo = 0; f.throttle = LIGHT_MARK }
    } else if (still) {
      if (page.mode === 'time') l.at = 1
      if (page.mode === 'real' && page.step === 'apart') l.spread = 1
    } else play()
    refresh()
  }

  const answer = (id: PlanetId) => {
    suspendTour(); setGuess(id); setSeen(true)
    l.at = still ? 1 : 0; review.current = 0; running.current = !still
  }
  const pick = (id: BodyId) => {
    suspendTour(); setList(false)
    if (signal && id === 'moon' && !list) { play(); return }
    if (fly && destination(id)) { aim(f, id); refresh(); return }
    if (page.mode === 'time' && !seen && page.centre === 'earth') {
      const guessed = GUESSES.find(candidate => candidate === id)
      if (guessed) answer(guessed)
      return
    }
    if (page.mode === 'time') return
    enter(visit(id))
  }
  const pickable = (id: BodyId) => signal ? id === 'moon' : page.mode === 'time' ? !seen && page.centre === 'earth' && GUESSES.some(g => g === id)
    : !(page.mode === 'visit' && page.body === id) && !(fly && f.target === id)
  const resetCamera = () => {
    suspendTour()
    if (signal) {
      running.current = false; l.signal = freshSignal()
      setSeen(false)
    }
    if (fly) startAtEarth(f, l.eye, tall())
    if (page.mode === 'visit' && page.more) setPage({ ...page, more: false })
    l.pose = freshPose(); setReset(n => n + 1)
  }
  const note = (id: BodyId, units: number) => {
    const el = names.current.get(id)?.note
    if (el) {
      const text = kilometres(units * UNIT_KM, en)
      if (el.textContent !== text) el.textContent = text
    }
  }
  // Keep the current detour in its original place until the visitor moves on.
  const include = (id: string) => onRoute(id, now)
  const steps: Step<Chapter>[] = [
    { id: 'family', chapter: 'inner', title: headline('family', tx), enter: () => enter({ mode: 'family' }) },
    ...visits.filter(v => include(keyOf(v))).map(v => {
      const id = keyOf(v)
      return { id, chapter: visitChapter(v.body), title: guided(id) ? headline(id, tx)
        : tx(BODIES[v.body].name) + (v.orbit ? ' · ' + tx('卫星轨道') : ''),
        enter: () => enter(v), show: id === 'orbit-earth' ? show : undefined, seconds: v.orbit && !guided(id) ? ORBIT_SECONDS + 1 : 6 }
    }),
    ...SCALES.filter(include).map(step => ({
      id: step, chapter: 'real' as const, title: headline(step, tx),
      enter: () => enter({ mode: 'real', step }), show, seconds: !seen ? 5 : step === 'fly' ? 16 : 6,
    })),
    ...CENTRES_LIST.filter(centre => include('near-' + centre)).map(centre => ({
      id: 'near-' + centre, chapter: 'time' as const, title: centre === 'earth' ? headline('near-earth', tx) : tx(BODIES[centre].name) + ' · ' + tx('谁最近'),
      enter: () => enter({ mode: 'time', centre }), show, seconds: seen ? COUNT_SECONDS + (centre === 'earth' ? 9.5 : 4) : 5,
    })),
    ...([1, 2] as const).flatMap(mission => SEGMENTS[mission].flatMap(({ title }, index) => {
      const id = voyageId(mission, index)
      return include(id) ? [{ id, chapter: 'voyager' as const, title: guided(id) ? headline(id, tx)
        : tx(mission === 1 ? '旅行者 1 号' : '旅行者 2 号') + ' · ' + tx(title),
        enter: () => enter(voyage(mission, index, still)), seconds: 8 }] : []
    })),
  ]
  const stop = steps.find(s => s.id === now)
  const summary = page.mode === 'visit' && !page.orbit
    ? tx(BODIES[page.body].name) + ' · ' + tx('直径') + ' ' + (2 * BODIES[page.body].km).toLocaleString('en-US') + ' ' + tx('公里')
    : fly ? tx('光速飞行') + ' · ' + tx(f.target ? BODIES[f.target].name : '自由飞行')
      : result ? tx({ mean: '平均最近', closest: '曾经最靠近', share: '最近次数最多' }[metric]) + ' · ' + tx(BODIES[result.id].name)
        : page.mode === 'time' && counted && seen ? tx(BODIES[page.centre].name) + ' · ' + tx('此刻最近') + ' · ' + tx(BODIES[counted.current(l.at).id].name)
        : stop?.title
  useShareableState({ state: publish(page, l, f, seen, metric, guess), summary })
  return (
    <WorldStage id="solar-system" label={tx('太阳系全家福')} controls={controls} shade="side">
      <div className="ss-scene" data-mode={mode} data-step={now}>
        {page.mode !== 'voyager' && <Scene view={page} live={live} flight={flight} names={names} reset={reset} still={still} blocked={list}
          watch={seen ? counted : null} reviewAt={reviewAt} onTick={tick} onPick={pick} onEstimate={signal ? seek : undefined} onDistance={note} pickable={pickable} onInteract={suspendTour} />}
      </div>
      {page.mode === 'voyager' && <Suspense fallback={<WorldTitle title={tx('正在准备航程')} />}>
        <VoyagerJourney key={page.mission} trip={page} still={still} automatic={automatic} sound={sound} onSegment={setSegment}
          onInteract={suspendTour} onExplore={() => { suspendTour(); enter({ mode: 'family' }) }} onMission={mission => enter({ mode: 'voyager', mission, position: 0, camera: 'cinema', play: !still })} />
      </Suspense>}

      {page.mode !== 'voyager' && <div className="ss-names" data-view={mode}>
        {named(page).map(id => <BodyLabel key={id} id={id} names={names.current} distances={distances && (!fly || f.target !== id || automatic)} en={en}
          label={tx(BODIES[id].name)} active={!automatic && (pickable(id) || fly)} onPick={pick} />)}
      </div>}

      {page.mode === 'family' && <WorldTitle key={now} opening kicker={tx('大小照实，距离拉近')} title={tx('太阳系全家福')}
        text={tx('它们之间，隔了多少空地方？点一颗，飞过去看看。')} />}
      {page.mode === 'visit' && <>
        <Visit key={now} page={page} live={l}
          onOrbit={() => { suspendTour(); enter(visit(page.body, true)) }}
          onPerigee={() => { suspendTour(); enter({ mode: 'real', step: 'row' }); l.row = 0 }}
          toggle={() => { suspendTour(); toggle() }} playback={playback} />
        {!page.orbit && <Loading id={page.body} radar={page.more} />}
      </>}
      {page.mode === 'real' && <Real key={now} page={page} live={l} flight={f} playback={playback} toggle={() => { suspendTour(); toggle() }} />}
      {page.mode === 'time' && counted && <Compare key={now} watch={counted} reviewAt={reviewAt} live={l} playback={playback} guess={guess} answer={answer} metric={metric}
        changeMetric={m => { suspendTour(); setMetric(m) }} started={seen} />}

      <StepBar world="solar-system" label={tx('选择航程')} steps={steps} now={now} shown={shown} chapters={[
        { id: 'inner', label: tx('内太阳系'), icon: Planet }, { id: 'outer', label: tx('外太阳系'), icon: Binoculars },
        { id: 'real', label: tx('尺度'), icon: ArrowsOutLineHorizontal }, { id: 'time', label: tx('谁最近'), icon: FastForward },
        { id: 'voyager', label: tx('旅行者'), icon: Broadcast },
      ]} />
      {page.mode !== 'voyager' && <>
        <Hint>{tx(signal ? '单程光时 = 中心距 ÷ 真空光速' : fly ? '拖动转向 · 点名字锁定' : '拖动旋转 · 滚轮或双指缩放')}</Hint>
        <Tools>
          <Tool icon={ListMagnifyingGlass} label={tx(mode === 'time' ? '换一颗行星测量' : fly ? '选择目的地' : '选择星球')} onClick={() => { suspendTour(); setList(true) }} />
          <Tool icon={ArrowCounterClockwise} label={tx(fly ? '回到地球' : '复位')} onClick={resetCamera} />
          <Tool {...speaker} />
        </Tools>
      </>}
      {list && <DestinationList fly={fly} comparing={mode === 'time'} onPick={id => {
        const centre = CENTRES_LIST.find(c => c === id)
        if (mode === 'time' && centre) enter({ mode: 'time', centre })
        else pick(id)
      }} close={() => setList(false)} />}
    </WorldStage>
  )
}

function BodyLabel({ id, names, distances, en, label, active, onPick }: {
  id: BodyId; names: Names; distances: boolean; en: boolean; label: string; active: boolean; onPick: (id: BodyId) => void
}) {
  // Keep a label's last good slot when the counters update.
  const mount = useCallback((el: HTMLDivElement | null) => {
    if (!el) { names.delete(id); return }
    names.set(id, { holder: el, note: distances ? el.querySelector('small') : null, width: label.length * (en ? 8 : 14) + 7 })
  }, [names, id, label, en, distances])
  return <div ref={mount} className="ss-name" data-note={distances || undefined} data-still={!active || undefined}>
    {active ? <Pin always label={label} onClick={() => onPick(id)} /> : <span>{label}</span>}
    {distances && <small />}
  </div>
}

function Loading({ id, radar }: { id: BodyId; radar: boolean }) {
  const tx = useExperienceI18n(), state = usePictureState(id, radar)
  return state === 'failed' ? <div className="ss-failed wk-glass" role="status" data-experience-overlay="true">
    {tx('近景没有加载出来')}<Action outline onClick={retryPictures}>{tx('重试')}</Action>
  </div> : null
}
export { SolarSystem as worldRenderer }
