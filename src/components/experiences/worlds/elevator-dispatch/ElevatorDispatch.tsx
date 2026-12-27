import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowCounterClockwise, ArrowsVertical, ChartBar, Clock, Eye, Person, SlidersHorizontal, UsersThree } from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareableState, useShareCapture } from '~/components/experiences/useShareableState'
import { Action, Card, StepBar, Tabs, Tool, Transport, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { useI18n } from '~/i18n'
import { useExperienceI18n } from '~/i18n/experience'
import { DECISION, MARKED, SEEDS, frameAt, recommend, simulate, type Strategy } from '~/lib/elevator-dispatch'
import { useWorldReducedMotion } from '~/lib/world-motion'
import { cancelWorldFrame, requestWorldFrame, subscribeWorldPlayback } from '~/lib/world-playback'
import { Building } from './Building'
import { advance, depart, lab, pack, pick, report, restore, start, type Method, type Session } from './model'
import { comparison, Details, planLabel, Results, rideStory } from './Results'
import { Skyline } from './Scene'
import { useLiftSound } from './sound'
import { carStory, riderStory } from './story'
import './styles/elevator-dispatch.css'

const none: number[] = []
const id = 'elevator-dispatch'
type Chapter = 'lobby' | 'pick' | 'report' | 'lab'

export function ElevatorDispatch({ controls }: { controls: ExperienceControls }) {
  const { locale } = useI18n()
  const en = locale === 'en'
  const tx = useExperienceI18n()
  const incoming = useIncomingShareState()
  const tower = useRef<HTMLDivElement>(null)
  // Both canvases matter. Capturing only the larger layer would lose the people and cars.
  useShareCapture(useCallback(() => {
    const layers = tower.current?.querySelectorAll('canvas')
    if (!layers?.length || layers[0].width < 2) return null
    const photo = document.createElement('canvas')
    photo.width = 1080
    photo.height = 918
    const ctx = photo.getContext('2d')
    if (!ctx) return null
    const sky = ctx.createLinearGradient(0, 0, 0, photo.height)
    sky.addColorStop(0, '#101e31')
    sky.addColorStop(.64, '#665768')
    sky.addColorStop(1, '#07090d')
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, photo.width, photo.height)
    const ratio = layers[0].width / layers[0].height
    const width = Math.min(1000, 800 * ratio)
    for (const layer of layers) ctx.drawImage(layer, (photo.width - width) / 2, 30, width, width / ratio)
    return photo.toDataURL('image/jpeg', .92)
  }, []))
  const reduced = useWorldReducedMotion()
  const [s, set] = useState(() => restore(incoming))
  const previous = useRef<Session | null>(null)
  useEffect(() => {
    if (s.phase === 'report' && !s.lab) previous.current = { ...s, details: false }
  }, [s])
  const [inspect, setInspect] = useState<number | null>(null)
  const { phase, time, seed, strategy, playing } = s
  const opening = phase === 'lobby', choosing = phase === 'pick' || phase === 'lab'
  const finished = phase === 'report', explore = phase === 'lab'
  const nearest = useMemo(() => simulate(seed), [seed])
  const base = useMemo(() => strategy === 'nearest' ? nearest : simulate(seed, strategy), [nearest, seed, strategy])
  const run = useMemo(() => s.floor ? simulate(seed, strategy, s.floor) : base, [base, seed, strategy, s.floor])
  const rider = run.people[MARKED]
  const moment = finished ? rider.board : time
  const frame = useMemo(() => frameAt(run, moment), [run, moment])
  const { call } = useLiftSound(run, time, playing)
  const speed = opening ? 1 : 4
  useEffect(() => {
    if (!playing) return
    let prev = 0
    const resetClock = () => { prev = 0 }
    const loop = (now: number) => {
      if (document.hidden) resetClock()
      if (!prev) prev = now
      const elapsed = now - prev
      if (elapsed >= (reduced ? 490 : 1000 / 32)) {
        prev = now
        set(previous => advance(previous, run, Math.min(elapsed, reduced ? 670 : 150) * speed / 1000))
      }
      handle = requestWorldFrame(loop)
    }
    let handle = requestWorldFrame(loop)
    const remove = subscribeWorldPlayback({ onPause: resetClock })
    document.addEventListener('visibilitychange', resetClock)
    return () => {
      cancelWorldFrame(handle)
      remove()
      document.removeEventListener('visibilitychange', resetClock)
    }
  }, [playing, run, reduced, speed])
  const plan = planLabel(run, s.method, en)
  const rule = strategy === 'nearest' ? tx('就近派梯') : tx('分区服务')
  const question = tx('三部电梯，为什么我还在等？')
  useShareableState({
    state: pack(s), question,
    summary: finished
      ? plan + ' · ' + (en ? `Mina waited ${rider.wait} s` : `小满等了 ${rider.wait} 秒`)
      : '#' + seed + ' · ' + rule + (phase === 'ride' ? ' · ' + plan : ''),
  })

  const move = (next: Session) => { setInspect(null); set(next) }
  const retry = () => move(s.lab ? lab(s) : pick(s))
  const dispatch = (method: Method, floor?: number) => {
    if (!choosing) return
    const trip = depart(s, base, method, floor)
    if (trip === s) return
    move(trip)
    call()
  }
  const close = () => move({ ...s, details: false, car: null })
  const onFloor = (floor: number) => {
    if (choosing && base.options.includes(floor)) return dispatch('hand', floor)
    if (finished) return
    if (phase === 'ride' && playing && time < DECISION + 1.4) return
    setInspect(floor)
    set({ ...s, car: null, playing: false })
  }
  const selected = s.car !== null ? carStory(locale, frame.cars[s.car], choosing) : null
  const onCar = (car: number) => {
    if (!finished) move({ ...s, playing: false, car: s.car === car ? null : car })
  }
  const group = frame.waiting.filter(p => p.from === inspect)
  const card = selected ?? (inspect === null ? null : {
    title: en ? `Floor ${inspect} · ${group.length} waiting` : `${inspect} 层 · ${group.length} 人候梯`,
    body: choosing ? tx('这里没有可接的呼叫。点亮框内的乘客，B 梯才会出发。')
      : group.length ? riderStory(locale, group.reduce((a, b) => a.at < b.at ? a : b), time)
        : tx('这一层此时没人等电梯。'),
  })
  const nextSeed = SEEDS[(SEEDS.findIndex(n => n === seed) + 1) % SEEDS.length]
  const changeRule = (rule: Strategy) => move(lab(start(seed, rule)))
  const goReport = (second: boolean) => {
    const last = previous.current
    if (!second && explore && last && last.seed === seed && last.strategy === strategy) move(last)
    else move({ ...report(s, run), lab: second })
  }
  const chapters = [
    { id: 'lobby', label: tx('大堂'), icon: Person },
    { id: 'pick', label: tx('派梯'), icon: ArrowsVertical },
    { id: 'report', label: tx('复盘'), icon: ChartBar },
    { id: 'lab', label: tx('试验'), icon: SlidersHorizontal },
  ] as const
  const steps: Step<Chapter>[] = [
    { id: 'lobby', chapter: 'lobby', title: question, enter: () => move(start(seed, strategy)) },
    { id: 'pick', chapter: 'pick', title: tx('先接谁？'), enter: () => move(pick({ ...s, lab: false })),
      show: () => dispatch('demo', base.oldest), seconds: choosing ? 6 : 30 },
    { id: 'report', chapter: 'report', title: tx('比较等待时间'), enter: () => goReport(false) },
    { id: 'lab', chapter: 'lab', title: tx('换个目标'), enter: () => move(lab(s)),
      show: () => dispatch('mean', recommend(base, 'mean')), seconds: choosing ? 7 : 30 },
    { id: 'end', chapter: 'lab', title: tx('再看一次结果'), enter: () => goReport(true) },
  ]
  const now = opening ? 'lobby' : finished ? (s.lab ? 'end' : 'report') : s.lab ? 'lab' : 'pick'
  const story = riderStory(locale, rider, moment)
  const hero = opening ? (en ? question : <>三部电梯，<wbr/><span className="ed-line">为什么我还在等？</span></>) : finished ? tx('等待变了多少？') : explore ? tx('换个目标') :
    choosing ? tx('先接谁？') : plan
  const copy = opening ? tx('满载的 A 梯开走了。帮穿黄衣的小满早点上车，谁会多等？')
    : finished ? comparison({ run, baseline: nearest, en })
    : explore ? tx('同一批人，同一秒。点楼层改派，或选一个目标回放。')
    : choosing ? tx('点一下亮框里的乘客，或把空闲的 B 梯拖到那一层。')
    : time >= DECISION && time < DECISION + 6 && s.method === 'mean' ? tx('逐一回放可选楼层，选出这批人平均等待最短的一次。')
    : time >= DECISION && time < DECISION + 6 && s.method === 'auto' && strategy === 'zone' ? tx('空梯优先服务自己的区域，区内无人呼叫就跨区。')
    : rideStory({ run, baseline: nearest, en }, time)
  const floorName = (floor: number) => en ? 'Floor ' + floor : floor + ' 层'
  const name = en ? 'Mina' : '小满'
  const kicker = finished ? plan + ' · #' + seed :
    opening ? tx('早高峰') + '   08:00' :
    (en ? 'Rush' : '早高峰') + ' #' + seed + '  ·  ' + rule
  const replay = () => move({ ...s, phase: 'ride', time: 0, playing: true, car: null, details: false })
  return (
    <WorldStage id={id} label={question} controls={controls} shade="none">
      <div className="ed-world" data-phase={phase} data-method={s.method} data-rule={strategy}
        data-seed={seed} data-assignment={s.floor} data-details={s.details || undefined}>
        <Skyline/>
        <div className="ed-content">
          <div className="ed-narrative">
            <WorldTitle key={phase} kicker={kicker} title={hero} text={copy} opening={opening}/>
            <div className="ed-summary" data-experience-overlay="true">
              {finished ? <Results run={run} baseline={nearest} en={en} showDetails={() => move({ ...s, details: true })} retry={retry}/> :
                <>
                  {!explore && <>
                    <div className="ed-trace"><span>{name}</span>{story}</div>
                    <div className="ed-count">
                      <UsersThree aria-hidden="true"/>
                      {en ? `${frame.waiting.length} waiting` : `全楼 ${frame.waiting.length} 人在等`}
                      <span>·</span>
                      {en ? `${frame.done.length} of ${run.people.length} arrived` : `${frame.done.length} / ${run.people.length} 人到站`}
                    </div>
                  </>}
                  {phase === 'pick' &&
                    <div className="ed-calls">
                      <p>{en ? 'B is free · One call at 6 s' : '第 6 秒 · B 梯空了 · 只能改派一次'}</p>
                      {base.options.map(f => <Action key={f} onClick={() => dispatch('hand', f)}>
                        <span>{floorName(f)}</span>
                        <span>{f === rider.from ? name : f === run.oldest ? tx('等得最久') : f === base.auto ? tx('自动首选') : tx('候梯中')}</span>
                      </Action>)}
                    </div>}
                  {explore && <div className="ed-lab">
                    <Tabs<Strategy> label={tx('派梯规则')} value={strategy} onChange={changeRule}
                      tabs={[{ id: 'nearest', label: tx('就近派梯') }, { id: 'zone', label: tx('分区服务') }]}/>
                    <p>{strategy === 'zone' ? tx('优先区间为 A 1–3 层、B 4–6 层、C 7–8 层，忙时可跨区。')
                      : tx('空梯先去最近的呼叫层，等满 30 秒优先。')}</p>
                    <div className="ed-actions">
                      <Action outline icon={Eye} onClick={() => dispatch('auto')}>{tx('自动回放')}</Action>
                      <Action icon={ArrowCounterClockwise} onClick={() => move(lab(start(nextSeed, strategy)))}>
                        {tx('换批乘客')} #{nextSeed}
                      </Action>
                    </div>
                    <div className="ed-goals">
                      <Action icon={ChartBar} onClick={() => dispatch('mean', recommend(base, 'mean'))}>{tx('平均最短')}</Action>
                      <Action icon={Clock} onClick={() => dispatch('oldest', recommend(base, 'oldest'))}>{tx('先接最久')}</Action>
                    </div>
                  </div>}
                </>}
            </div>
            {card && <Card kicker={tx('已暂停')} title={card.title} onClose={close} closeLabel={tx('关闭')}>
              <p>{card.body}</p>
              {(opening || phase === 'ride') && <Action onClick={() => move({ ...s, playing: true, car: null })}>{tx('继续')}</Action>}
            </Card>}
            {s.details && <Details run={run} baseline={nearest} en={en} close={close}/>}
          </div>
          <div className="ed-building" ref={tower}>
            <Building frame={frame} options={choosing ? base.options : none} chosen={s.floor ?? run.auto} selectedCar={s.car}
              onFloor={onFloor} onCar={onCar} en={en} reduced={reduced} readOnly={finished}/>
          </div>
          <div className="ed-tools" data-experience-overlay="true">
            {finished ? <div className="ed-still">
              <span>{en ? `Mina boards · ${moment} s` : `小满上车 · 第 ${moment} 秒`}</span>
              <Action icon={Eye} onClick={replay}>{tx('重放')}</Action>
            </div> : choosing ?
              <div className="ed-still"><span>{en ? `Longest wait · floor ${run.oldest}` : `等得最久 · ${run.oldest} 层`}</span>
                {explore ? <span>{en ? 'Auto → ' + floorName(run.auto) : '自动首选 → ' + floorName(run.auto)}</span> :
                  <Action icon={Eye} onClick={() => dispatch('auto')}>{en ? (strategy === 'nearest' ? 'Run nearest' : 'Run zones') : '看' + rule}</Action>}
              </div> :
              <Transport label={tx('模拟时间')} value={time} min={0} max={opening ? DECISION : run.duration} step={.1}
                playing={playing} playLabel={playing ? tx('暂停') : tx('继续')} start={speed + '×'}
                onPlay={() => move({ ...s, playing: !playing, car: null })}
                onChange={t => move({ ...s, time: t, playing: false, car: null })}
                readout={Math.floor(time) + ' / ' + (opening ? DECISION : run.duration) + (en ? ' s' : ' 秒')}/>}
            <Tool icon={ArrowCounterClockwise} label={tx('从大堂重新开始')} onClick={() => move(start(seed, strategy))}/>
          </div>
        </div>
      </div>
      <StepBar world={id} label={tx('调度导览')} chapters={chapters} steps={steps} now={now} shown={phase === 'ride'}/>
    </WorldStage>
  )
}
