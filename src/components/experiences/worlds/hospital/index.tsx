import { ArrowCounterClockwise, DoorOpen, Hospital as HospitalIcon, Info, PersonSimpleWalk, SlidersHorizontal, SpeakerHigh, SpeakerSlash } from '@phosphor-icons/react'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareableState } from '~/components/experiences/useShareableState'
import { Action, Card, Hint, StepBar, Tabs, Tool, Tools, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { useWorldReducedMotion } from '~/lib/world-motion'
import { captions } from './content'
import { automatic, enter, publish, restore, type Story } from './model'
import { Building } from './night/Building'
import { NightLine, useSpan } from './night/NightLine'
import { DESK, URGENT, ZHOU, type Change } from './night/model'
import { advance, choices, clock, endOf, enterNight, nightOf, nightStops, publishNight, redo, restOf, restoreNight, shareOf, startOf, sumOf, type NightState, type NightStop } from './night/story'
import { doors, levels, meaning, order, results, states, words, type Door } from './night/words'
import { readPattern } from '~/lib/share-state'
import { arriveAt, isOldLink, isRoom, tour, type HospitalStop } from './stops'
import { useHospitalSound } from './sound'
import './styles/hospital.css'

const RoomView = lazy(() => import('./RoomView'))
const key = 'hospital'
type Chapter = 'whole' | 'follow' | 'change' | 'rooms'
const chapterOf: Record<NightStop, Chapter> = { hospital: 'whole', triage: 'follow', exam: 'follow', board: 'follow', morning: 'follow', change: 'change', rooms: 'rooms' }
type Open = { person: number } | { door: Door } | 'facts' | null

function Hospital({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n(), span = useSpan(), incoming = useIncomingShareState(), reduced = useWorldReducedMotion()
  const { sound, toggle, audio } = useHospitalSound()
  const [asked] = useState(() => readPattern(incoming, 'step', /^[\w-]{1,24}$/, '')), [first] = useState(() => arriveAt(asked))
  const [stop, setStop] = useState<HospitalStop>(first)
  const night = useRef<NightState>(null!), [shown, setShown] = useState<NightState>(() => {
    const s = restoreNight(isRoom(first) ? 'rooms' : first, isRoom(first) || isOldLink(asked) ? {} : incoming)
    return night.current = reduced ? { ...s, running: false, minute: 't' in incoming ? s.minute : restOf(s.stop) } : s
  })
  const [story, setStory] = useState<Story>(() => { const s = isRoom(first) ? restore(first, incoming) : enter('lab'); return reduced ? { ...s, running: false } : s })
  const [open, setOpen] = useState<Open>(null), since = useRef(0), roomShow = useRef<(() => void) | null>(null)
  const write = (s: NightState) => { night.current = s; since.current = 0; setShown(s) }

  function go(next: HospitalStop) {
    setOpen(null); audio.interrupt(); audio.cue('click')
    if (isRoom(next)) { const s = enter(next, story.revision + 1); setStory(reduced ? { ...s, running: false } : s) }
    else {
      const s = enterNight(next, night.current)
      // With motion off the reader sees where each part of the night ends up.
      write(reduced && next !== 'change' ? { ...s, running: false, minute: restOf(next) } : s)
    }
    setStop(next)
  }
  function choose(change: Change) {
    const s = redo(night.current, change)
    setOpen(null); audio.cue('switch'); write(reduced ? { ...s, running: false, minute: endOf(s.stop, s.change) } : s)
  }
  function tick(dt: number, still: boolean) {
    const s = advance(night.current, still ? 0 : dt)
    if (s === night.current) return s
    const before = night.current
    night.current = s; since.current += dt
    const zhou = nightOf(s.change).paths[ZHOU]
    const passed = (at: number | undefined) => at !== undefined && before.minute < at && s.minute >= at
    if (s.stop !== 'hospital' && passed(zhou.arrive)) audio.cue('door')
    if (s.stop !== 'hospital' && (passed(zhou.scan?.[0]) || passed(zhou.left))) audio.cue('lift')
    audio.update(performance.now() / 1000, { zone: 'hospital', moving: true })
    if (since.current > .06 || !s.running) { since.current = 0; setShown(s) }
    return s
  }
  const room = isRoom(stop), at = shown, done = at.minute >= endOf(at.stop, at.change)
  useEffect(() => { if (reduced && night.current.running) write({ ...night.current, running: false }) }, [reduced])
  useEffect(() => {
    if (!open || room) return
    const close = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('dialog[open], .experience-page[data-panel-open="true"], .experience-page[data-overlays-hidden="true"]')) return
      e.preventDefault(); setOpen(null)
    }
    document.addEventListener('keydown', close)
    return () => document.removeEventListener('keydown', close)
  }, [open, room])

  const usual = sumOf('none'), now = sumOf(at.change), quick = nightOf('none').paths[URGENT]
  const fill = (text: string) => {
    const value: Record<string, string> = {
      care: span(usual.care), toBed: span(usual.toBed), up: clock(now.up), saved: span(usual.up - now.up), sooner: span(usual.decided - now.decided), sat: span(endOf('triage', 'fifo') - quick.sit),
      chair: span(usual.toBay - DESK), quick: span(quick.enter - quick.sit),
    }
    return tx(text).replace(/\{(\w+)\}/g, (all, name: string) => value[name] ?? all)
  }
  const result = at.change !== 'none' ? results[at.change] : null
  const said = result ?? words[at.stop], late = 'after' in said && said.after && shareOf(at.stop, at.minute, at.change) > (at.stop === 'board' ? .82 : .9)
  const text = fill(late ? said.after! : said.text)

  // The button shows both beds before it moves on: first the obvious place for one, then the place that helps.
  const demo = () => choose(at.stop === 'triage' ? 'fifo' : at.tried.includes('bay') ? 'bed' : 'bay')
  const steps: Step<Chapter>[] = nightStops.map(id => ({
    id, title: tx(words[id].title), chapter: chapterOf[id], enter: () => go(id), show: choices[id] ? demo : undefined, seconds: id === 'hospital' ? 9 : id === 'rooms' ? 8 : id === 'change' ? 18 : 19,
  }))
  if (room) for (const id of tour(stop)) steps.push({ id, title: tx(captions[id].title), chapter: 'rooms', enter: () => go(id), show: automatic[id] ? () => roomShow.current?.() : undefined, seconds: 12 })
  useShareableState({
    state: room ? publish(story) : publishNight(at),
    summary: room ? tx(captions[stop].title) : [tx(said.title), at.stop === 'hospital' || at.stop === 'rooms' ? '' : clock(at.minute)].filter(Boolean).join(' · '),
  })
  const opening = !room && at.stop === 'hospital', lined = !room && !opening && at.stop !== 'rooms'
  const card = !room && open ? describe(open) : null
  function describe(o: NonNullable<Open>) {
    if (o === 'facts') return { kicker: tx('真实医院也这样？'), title: tx('堵点常常在楼上'), body: <>
      <p>{tx('英国皇家急诊医学院：急诊拥堵最常见的原因，是要住院的人上不了楼。急诊加大一些，短期能缓解；楼上不通，还会再挤满。')} <a href="https://rcem.ac.uk/wp-content/uploads/2021/10/ED_Crowding_Overview_and_Toolkit_Dec2015.pdf#page=9" target="_blank" rel="noreferrer">RCEM</a></p>
      <p>{tx('英格兰 520 多万次住院的记录：到急诊 5 小时后还没住上院，拖得越久，30 天内死亡的风险越高。这是相关，不等于因果。')} <a href="https://doi.org/10.1136/emermed-2021-211572" target="_blank" rel="noreferrer">EMJ 2022</a></p>
      <p>{tx('这里是缩小的模型：6 张诊床，12 张病床，人和时间都是编的。医生人手、抢救室和转院没有算进去。')}</p></>, act: null }
    if ('door' in o) { const d = doors.find(x => x.id === o.door)!; return { kicker: '', title: tx(d.title), body: <p>{tx(d.text)}</p>, act: () => go(d.id) } }
    const p = nightOf(at.change).paths[o.person], m = at.minute, ago = (from: number) => span(Math.max(1, m - from))
    const now = m < p.arrive ? 'before' : m < p.sit ? 'desk' : m < p.enter ? 'chair' : p.scan && m >= p.scan[0] && m < p.scan[1] ? 'scan' : m < p.decided || (!p.admit && m < p.left) ? 'care' : !p.admit ? 'home' : m < p.left ? 'bed' : 'ward'
    const say = tx(states[now]).replace('{n}', ago(now === 'bed' ? p.decided : p.sit)), means = now === 'bed' || now === 'ward' || now === 'home' ? meaning[now] : levels[p.level].rule
    return { kicker: tx(p.id === ZHOU ? '老周 · 虚构病人' : '虚构病人') + ' · ' + tx(levels[p.level].name), title: say, body: <p>{tx(means)}</p>, act: null }
  }
  return (
    <WorldStage id={key} label={tx('把一座医院变透明')} controls={controls} shade="none">
      <div className="hospital-stage" data-stop={stop} data-room={room || undefined}>
        {room ? (
          <Suspense fallback={null}>
            <RoomView story={story} setStory={setStory} audio={audio} sound={sound} toggle={toggle} bindShow={show => { roomShow.current = show }} back={() => go('rooms')} reset={() => go(stop)} />
          </Suspense>
        ) : <>
          <Building snapshot={at} tick={tick} label={tx('一座剖开的医院，从地下的 CT 室到楼顶')} failed={tx('这座医院没能加载出来。请刷新页面再试。')} picked={open && typeof open === 'object' && 'person' in open ? open.person : null}
            pickedDoor={open && typeof open === 'object' && 'door' in open ? open.door : undefined}
            trail={at.stop === 'morning' && done ? at.change : null}
            waits={[tx('候诊') + ' ' + span(usual.toBay - DESK), tx('等床') + ' ' + span(usual.toBed)]} doors={at.stop === 'rooms' ? doors.map(d => ({ id: d.id, label: tx(d.title), floor: d.floor, x: d.x, y: d.y })) : []}
            onView={view => write({ ...night.current, view })} onReset={() => go(at.stop)} onDoor={id => { audio.cue('door'); setOpen({ door: id as Door }) }}
            onPerson={id => { if (id !== null) audio.cue('click'); setOpen(id === null ? null : { person: id < 0 ? ZHOU : id }) }} />
          <WorldTitle key={at.stop + at.change + (late ? 1 : 0)} className="hospital-title" opening={opening}
            title={tx(said.title)} text={text}>
            {at.stop === 'triage' && <Tabs label={tx('谁先看')} value={at.change} onChange={choose} tabs={[{ id: 'none' as Change, label: tx('先看轻重') }, { id: 'fifo' as Change, label: tx(results.fifo.tab) }]} />}
            {at.stop === 'change' && <Tabs label={tx('改一样')} value={at.change} onChange={choose} tabs={order.map(id => ({ id: id as Change, label: tx(results[id].tab) }))} />}
          </WorldTitle>
          {lined && <NightLine minute={at.minute} change={at.change} running={at.running} onScrub={minute => write({ ...night.current, minute, running: false })}
            onPlay={() => { const s = night.current; write({ ...s, running: !s.running, minute: s.running ? s.minute : s.minute >= endOf(s.stop, s.change) ? startOf(s.stop) : s.minute }) }} />}
          {card && <Card kicker={card.kicker} title={card.title} closeLabel={tx('关闭')} onClose={() => setOpen(null)}>{card.body}{card.act && <Action outline icon={DoorOpen} onClick={card.act}>{tx('进去看')}</Action>}</Card>}
          {!card && <Tools>
            <Tool icon={Info} label={tx('真实医院也这样？')} onClick={() => setOpen('facts')} />
            <Tool icon={ArrowCounterClockwise} label={tx('复原这一步')} onClick={() => go(at.stop)} />
            <Tool icon={sound ? SpeakerHigh : SpeakerSlash} pressed={sound} label={tx(sound ? '关闭音效' : '打开音效')} onClick={toggle} />
          </Tools>}
          {(opening || at.stop === 'rooms') && <Hint>{tx('老周和这家医院都是虚构的')}</Hint>}
        </>}
        <StepBar world={key} label={tx('探索医院')} now={stop} shown={room ? story.demonstrated : at.tried.includes(at.stop === 'triage' ? 'fifo' : 'bed')} steps={steps}
          chapters={[
            { id: 'whole', label: tx('全院'), icon: HospitalIcon }, { id: 'follow', label: tx('跟着他'), icon: PersonSimpleWalk },
            { id: 'change', label: tx('改一样'), icon: SlidersHorizontal }, { id: 'rooms', label: tx('进房间'), icon: DoorOpen },
          ]} />
      </div>
    </WorldStage>
  )
}
export { Hospital as worldRenderer }
