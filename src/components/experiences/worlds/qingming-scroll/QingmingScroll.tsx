import { useCollector } from '~/components/cabinet/collect'
import { ArrowCounterClockwise, ArrowUUpLeft, Bird, Bridge, FrameCorners, Moon, PersonSimpleWalk, Play, Scroll, Sun, SunHorizon } from '@phosphor-icons/react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareableState } from '~/components/experiences/useShareableState'
import { Action, Card, Hint, StepBar, Tool, Tools, Transport, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { useSiteBgm } from '~/lib/site-bgm'
import { readNumber, readOption } from '~/lib/share-state'
import { COVER, DAY_SHOT, FOLK_NOTES, LAB_SHOT, NOTES, PLACES, SPOTS, STOPS, type Note, type NoteId, type PlaceId, type StopId } from './content'
import type { View } from './camera'
import { listenKeys } from './hands'
import { give } from './model'
import { CROPS, Ribbon } from './Ribbon'
import { Scene, type Mark } from './Scene'
import { Ambience } from './sound'
import type { LabReport, LabStage, World } from './world'
import './styles/qingming-scroll.css'

const modes = ['scroll', 'bridge', 'walk', 'day'] as const
type ModeId = (typeof modes)[number]
type StepId = Exclude<LabStage, 'off'>
const STEPS: readonly StepId[] = ['gap', 'three', 'four', 'woven', 'pull', 'load']
const HOURS = { dawn: 6.3, noon: 12, dusk: 18.3, night: 21.4 } as const
type HourId = keyof typeof HOURS
const MORNING = 8.2, NIGHT = 21.2, BANDS: Record<HourId, string> = { dawn: '清晨', noon: '正午', dusk: '黄昏', night: '夜里' }
const DAYTALK: Record<HourId, { title: string; text: string }> = {
  dawn: { title: '五更天，茶坊先点灯', text: '天还没亮，茶坊就开门了。河上有雾，早到的船正等着靠岸。' },
  noon: { title: '正午，街上最挤', text: '原画画的就是白天。画家不画影子，这里的影子是我们加的。' },
  dusk: { title: '太阳落山，店还开着', text: '以前的城，天黑要关坊门，不许上街。到了北宋，汴京的店可以一直开到半夜。' },
  night: { title: '夜市，三更才散', text: '书里说，州桥夜市卖肉干、包子和冰凉的甜水，每样不过十五文，“直至三更”。画里没有夜景，这里的灯是照着书补的。' },
}
type Lesson = { title: string; text: string; act?: string; done?: { title: string; text: string } }
const LESSONS: Record<StepId, Lesson> = {
  gap: { title: '河宽约十八米，木头只有七米', text: '把桥面揭开看看，尺寸是学者按原画推算的。汴河上船多，水又急，立了柱子就会被撞。可是一根木头怎么也够不到对岸。', act: '推出去试试', done: { title: '掉下去了', text: '伸出去一小半，它就翻进了河里。得想别的办法。' } },
  three: { title: '那就三根，首尾相接', text: '两头斜着撑，中间一根平放，刚好拱过河。接头是用绳子和钉子绑的，会转。现在有东西托着，放手会怎样？', act: '放手', done: { title: '塌了', text: '接头一转，整排就往一边倒。三根木头自己站不住。' } },
  four: { title: '换一排，四根的', text: '两头短，中间长，接头错开了地方。这次能行吗？', act: '放手', done: { title: '也塌了', text: '四根也站不住。单独看，哪一排都撑不起自己。' } },
  woven: { title: '两排插在一起，再穿五根横木', text: '这一排的接头，正好落在那一排木头的腰上，中间垫一根横木。现在再放手。', act: '放手', done: { title: '它站住了', text: '每个接头想往下掉，都被另一排的木头托住；另一排想往下掉，又被这一排托住。七米的木头，就这样跨过了十八米的河，中间一根柱子也不用。' } },
  pull: { title: '抽掉一根横木，行不行？', text: '五根横木，点一根把它抽走。猜猜哪根最不要紧。', done: { title: '哪一根都少不了', text: '少一处托着，接头就松了，两排木头一起掉下来。再点一次，把它放回去。' } },
  load: { title: '铺上桥面，让人上来', text: '拖动滑块，让桥上的人多起来。人越多，木头之间压得越紧。桥下空空的，大船正好过去。' },
}

/** One line on how to move, for a mouse and for fingers. */
const HOW: Record<View | 'lab', readonly [string, string]> = {
  air: ['拖动画面 · 右键换角度 · 一直放大就落到街上', '单指拖动画面，双指换角度和缩放，一直放大就落到街上'],
  foot: ['拖动看四周 · W A S D 走路 · 点地面走过去 · 滚轮一直缩小就升空', '左边摇杆走路，拖动看四周'],
  boat: ['拖动看两岸 · W A S D 在船上走 · 点岸上就下船', '摇杆在船上走，拖动看两岸，点岸上就下船'],
  lab: ['拖动绕着看 · 右键拖动平移 · 滚轮缩放', '单指转，双指移动和缩放'],
}
const WALK: Record<View, readonly [string, string]> = {
  foot: ['随便逛逛', '点地面就走过去，点船就上船。点人或者亮点，看看他们在做什么。'],
  boat: ['坐船看两岸', '船被纤夫拉着，慢慢往上游走。拖动看看两岸，也可以点人。'],
  air: ['从空中看', '双击一处就飞过去。一直放大，就落到街上。'],
}
/** On a boat other than the one that is being towed. */
const MOORED = ['站在船头', '走到船边看看水，点岸上就下船。'] as const
/** Where the visitor left the tour. */
type From = { mode: 'scroll'; stop: StopId | 'cover' } | { mode: 'day' } | { mode: 'bridge'; step: StepId }

const upright = () => window.innerWidth < window.innerHeight * 0.9

export function QingmingScroll({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n(), incoming = useIncomingShareState()
  const ids = useMemo(() => ['cover', ...STOPS.map(s => s.id)] as const, [])
  const [mode, setMode] = useState<ModeId>(() => readOption(incoming, 'mode', modes, 'scroll'))
  const [stop, setStop] = useState<StopId | 'cover'>(() => readOption(incoming, 'at', ids, 'cover'))
  const [lesson, setLesson] = useState<StepId>(() => readOption(incoming, 'step', STEPS, 'gap'))
  const [hour, setHour] = useState(() => readNumber(incoming, 'hour', MORNING, { min: 5, max: 23.5 })), [playing, setPlaying] = useState(false)
  const [place, setPlace] = useState<PlaceId | null>(() => readOption(incoming, 'place', Object.keys(PLACES) as PlaceId[], 'top'))
  const [report, setReport] = useState<LabReport>({ settled: 'none', beams: [true, true, true, true, true] }), [tried, setTried] = useState(false), [people, setPeople] = useState(120)
  const [note, setNote] = useState<{ note: Note; key: string } | null>(null), [original, setOriginal] = useState(false), [ready, setReady] = useState(false)
  const [seen, setSeen] = useState<{ view: View; free: boolean }>({ view: 'air', free: false }), [from, setFrom] = useState<From | null>(null), [known, setKnown] = useState<Partial<Record<View | 'lab', boolean>>>({}), touch = useMemo(() => typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches, [])
  const engine = useRef<World | null>(null), air = useRef<Ambience | null>(null), still = useMemo(() => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches, []), stick = useRef<HTMLDivElement>(null)
  useShareableState({ state: mode === 'scroll' ? { mode, at: stop, hour } : mode === 'bridge' ? { mode, step: lesson } : mode === 'walk' ? { mode, place: place ?? 'top', hour } : { mode, hour } })
  // Sound starts with the first tap or key and follows the visitor's choice in the other worlds: off there is off here.
  const { muted } = useSiteBgm()
  useEffect(() => {
    const a = air.current = new Ambience(), look = () => a.rest(document.hidden)
    document.addEventListener('pointerup', a.wake); document.addEventListener('keydown', a.wake); document.addEventListener('visibilitychange', look)
    return () => { document.removeEventListener('pointerup', a.wake); document.removeEventListener('keydown', a.wake); document.removeEventListener('visibilitychange', look); a.close(); air.current = null }
  }, [])
  useEffect(() => { air.current?.mute(muted) }, [muted])
  const index = stop === 'cover' ? -1 : STOPS.findIndex(s => s.id === stop), here = STOPS[index]
  const opening = useRef({ mode, stop, lesson, hour, place })

  const visit = useCallback((w: World, id: StopId | 'cover', seconds?: number) => {
    const s = STOPS.find(q => q.id === id); w.setLab('off'); w.eye.go(s ? upright() ? { ...s.shot, ...s.tall } : s.shot : COVER, seconds ?? (s ? 4 : 3.4)); w.bloom(s ? s.shot.at[0] : 0, s ? s.shot.at[2] : 0, 700, 46, 1.6)
  }, [])
  const teach = useCallback((w: World, step: StepId, seconds = 2.6) => { w.hour = MORNING; const mine = w.eye.free && w.lab !== 'off'; w.setLab(step); if (!mine) w.eye.go(LAB_SHOT, seconds); w.bloom(0, 0, step === 'load' ? 700 : 25, step === 'load' ? 46 : 9, 1.4); w.crowdOn(people / 400) }, [people])
  const land = useCallback((w: World, id: PlaceId, seconds = 2.4) => { w.setLab('off'); w.bloom(0, 0, 900, 46, 3); const p = PLACES[id].at; if (!p) { w.board(w.towed, seconds); return } const s = w.eye.space(p[0], p[1]); w.eye.walk(s.x, s.z, p[2], 0.03, seconds) }, [])
  const begin = useCallback((w: World) => {
    const o = opening.current; w.eye.calm = still; w.eye.onChange = () => changed.current(); w.onReport = r => setReport(r); w.hour = o.hour; setReady(true)
    if (o.mode === 'bridge') teach(w, o.lesson, 0)
    else if (o.mode === 'walk') land(w, o.place ?? 'top', 0)
    else if (o.mode === 'day') { w.eye.go(DAY_SHOT, 0); w.bloom(0, 0, 700, 40, 9, 700) }
    else if (o.stop !== 'cover') { visit(w, o.stop, 0); w.bloom(0, 0, 700, 40, 9, 700) }
    // The painting first; then the colour runs out from the bridge.
    else if (still) w.bloom(0, 0, 700, 40, 9, 700)
    else { w.bloom(0, 0, 0, 34, 1, 0); setTimeout(() => { if (engine.current === w) w.bloom(0, 0, 700, 40, 0.62) }, 1500) }
  }, [land, still, teach, visit])

  const home: From | null = mode === 'scroll' ? { mode, stop } : mode === 'day' ? { mode } : mode === 'bridge' ? { mode, step: lesson } : from
  // Coming down into the street from any view is the same as choosing to walk.
  const changed = useRef(() => {}); changed.current = () => {
    const w = engine.current; if (!w) return; const view = w.eye.view; setSeen({ view, free: w.eye.free }); if (view === 'air' || current.current === 'walk') return
    current.current = 'walk'; w.setLab('off'); setFrom(home); setMode('walk'); setPlace(null); setNote(null); setOriginal(false); setPlaying(false)
  }
  const current = useRef(mode); current.current = mode
  const time = (h: number) => { setHour(h); if (engine.current) engine.current.hour = h }
  /** Everything another chapter may have left on the table, put away. Someone who chose the hour keeps it within a chapter. */
  const clear = (next: ModeId) => { if (current.current !== next && current.current !== 'scroll') time(MORNING); current.current = next; setFrom(null); setNote(null); setOriginal(false); setPlaying(false); setMode(next) }
  const collector = useCollector()
  const crossing = useRef(false)
  const move = (id: StopId | 'cover') => {
    crossing.current = mode === 'scroll' && stop !== 'bridge' && id === 'bridge' && !!engine.current && collector.manual
    clear('scroll'); setStop(id); if (engine.current) visit(engine.current, id)
  }
  const frame = () => {
    const w = engine.current
    air.current?.frame(w)
    if (!crossing.current || !w) return
    if (current.current !== 'scroll' || w.eye.free) crossing.current = false
    else if (!w.eye.gliding && stop === 'bridge') {
      crossing.current = false
      void collector.give({ id: 'qingming-scroll' })
    }
  }
  const open = (step: StepId) => { clear('bridge'); setHour(MORNING); setLesson(step); setTried(false); if (engine.current) teach(engine.current, step) }
  const watch = (id: HourId) => { const w = engine.current; if (w && current.current !== 'day') { w.setLab('off'); w.eye.go(DAY_SHOT, 3); w.bloom(0, 0, 700, 46, 3) } clear('day'); time(HOURS[id]); if (id === 'dawn') setPlaying(!still) }
  /** Back to the picture the words are about. */
  const back = () => {
    const w = engine.current; if (!w || !home) return; setFrom(null); setNote(null)
    if (home.mode === 'scroll') { move(home.stop); return }
    setMode(home.mode); if (home.mode === 'day') { w.setLab('off'); w.eye.go(DAY_SHOT, 2.4) } else { if (mode !== 'bridge') { setLesson(home.step); setTried(false); teach(w, home.step) } else w.eye.go(LAB_SHOT, 1.6) }
  }
  const go = (id: PlaceId) => { clear('walk'); setPlace(id); if (engine.current) land(engine.current, id) }
  /** Down into the street at the hour the picture shows. */
  const stepIn = () => { const now = hour, was = home; go('top'); time(now); setFrom(was) }
  const act = () => { const w = engine.current; if (!w) return; setTried(true); if (lesson === 'pull') w.pull(2); else if (lesson === 'load') setPeople(400); else w.release() }
  useEffect(() => { engine.current?.crowdOn(people / 400) }, [people])
  // The day runs by itself until someone takes the slider.
  useEffect(() => { if (!playing) return; let last = performance.now(), h = hour, id = 0; const run = (t: number) => { h += Math.min(0.1, (t - last) / 1000) * 0.62; last = t; if (h >= 22.4) { time(22.4); setPlaying(false); return } time(h); id = requestAnimationFrame(run) }; id = requestAnimationFrame(run); return () => cancelAnimationFrame(id) /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [playing])
  const moved = (v = engine.current?.eye.view) => { const key = current.current === 'bridge' ? 'lab' : v; if (key) setKnown(k => k[key] ? k : { ...k, [key]: true }) }
  const handled = useRef(moved); handled.current = moved
  useEffect(() => listenKeys(window, () => engine.current?.eye, () => handled.current(), () => current.current !== 'walk'), [])
  const tap = (x: number, y: number) => {
    const w = engine.current; if (!w || mode === 'bridge') return
    const hit = w.touch(x, y); if (hit.actor) { const n = FOLK_NOTES[hit.actor.kind]; if (n) setNote({ note: n, key: `folk-${hit.actor.index}` }); return }
    setNote(null); if (hit.boat !== undefined) { setPlace(hit.boat === w.towed ? 'boat' : null); w.board(hit.boat, 1.3); return }
    if (hit.deck) { w.eye.pace(hit.deck); moved(); return } if (!hit.ground) return
    if (w.eye.ashore(hit.ground.x, hit.ground.z)) { setPlace(null); return } w.eye.walkTo(hit.ground.x, hit.ground.z); if (w.eye.goingTo) moved()
  }
  const marks = useMemo<Mark[]>(() => {
    if (mode === 'scroll' && here) return here.pins.map((p, i) => ({ id: `${p.note}|${i}`, label: tx(p.label), at: p.at, always: note?.key === `${p.note}|${i}` }))
    if (mode === 'walk') return SPOTS.map((p, i) => ({ id: `${p.note}|${i}`, label: tx(p.label), at: p.at, always: note?.key === `${p.note}|${i}` }))
    return []
  }, [mode, here, note, tx])
  const twice = (x: number, y: number) => { setNote(null); engine.current?.eye.dive(x, y); moved() }
  const pin = (id: string) => { const key = id.split('|')[0] as NoteId; setOriginal(false); setNote({ note: NOTES[key], key: id }) }
  const bend = useMemo(() => give(people).crown * 1000, [people]), band: HourId = hour < 9 ? 'dawn' : hour < 16.4 ? 'noon' : hour < 19.2 ? 'dusk' : 'night', dark = hour > 19 || hour < 5.6
  const L = LESSONS[lesson], fell = report.settled === 'fell', held = report.settled === 'held', finished = lesson === 'woven' ? held : fell, told = finished && L.done ? L.done : L

  const walk = seen.view === 'boat' && place !== 'boat' ? MOORED : WALK[seen.view]
  const strolled = useRef<PlaceId>('top'); if (place) strolled.current = place
  const now = mode === 'scroll' ? stop : mode === 'bridge' ? `b-${lesson}` : mode === 'day' ? `d-${band}` : `w-${place ?? strolled.current}`
  const steps: Step<ModeId>[] = [
    { id: 'cover', chapter: 'scroll', title: tx('走进清明上河图'), enter: () => move('cover') },
    ...STOPS.map(s => ({ id: s.id, chapter: 'scroll' as const, title: `${tx(s.name)} · ${tx(s.title)}`, enter: () => move(s.id) })),
    ...STEPS.map(id => ({ id: `b-${id}`, chapter: 'bridge' as const, title: tx(LESSONS[id].title), enter: () => open(id), show: act })),
    ...(Object.keys(HOURS) as HourId[]).map(id => ({ id: `d-${id}`, chapter: 'day' as const, title: tx(BANDS[id]), enter: () => watch(id) })),
    ...(Object.keys(PLACES) as PlaceId[]).map(id => ({ id: `w-${id}`, chapter: 'walk' as const, title: tx(PLACES[id].name), enter: () => go(id) })),
  ]
  const lost = seen.free && <Action icon={ArrowUUpLeft} onClick={back}>{tx(mode === 'scroll' && here ? '回到讲解的画面' : '回到刚才的画面')}</Action>

  return (
    <WorldStage id="qingming-scroll" label={tx('走进清明上河图')} controls={controls} shade="none">
      <Scene first={mode === 'bridge' ? LAB_SHOT : mode === 'day' ? DAY_SHOT : here?.shot ?? COVER} engine={engine} marks={marks} near={mode !== 'walk' ? 1e9 : seen.view === 'air' ? 130 : 34} onReady={begin} onTap={tap} onTwice={twice} onMoved={moved} onPin={pin} onFrame={frame} />
      <div className="qm-shade" data-view={mode === 'scroll' && stop === 'cover' ? 'cover' : mode} data-dark={dark || undefined} data-ready={ready || undefined} aria-hidden="true" />
      {mode === 'scroll' && stop === 'cover' && (
        <WorldTitle opening={!seen.free} kicker={tx('北宋 张择端')} title={tx('走进清明上河图')} text={tx('九百年前的汴京，画在一卷五米多长的绢上。现在，走进去。')}>
          {lost}
        </WorldTitle>
      )}
      {mode === 'scroll' && here && (
        <WorldTitle key={here.id} kicker={tx(here.name)} title={tx(here.title)} text={tx(here.text)}>
          <Action outline icon={FrameCorners} onClick={() => { setNote(null); setOriginal(o => !o) }}>{tx(original ? '收起原画' : '看原画')}</Action>
          {lost}
        </WorldTitle>
      )}
      {mode === 'scroll' && here && <Ribbon label={tx('在画卷上的位置')} at={here ? here.px : null} stops={STOPS.map(s => ({ id: s.id, px: s.px, name: tx(s.name) }))} onPick={id => move(id as StopId)} />}
      {mode === 'scroll' && here && original && (
        <figure className="qm-original" data-experience-overlay="true"><img src={CROPS[here.id]} alt={`${tx('原画')} · ${tx(here.name)}`} /><figcaption>{tx('张择端《清明上河图》，故宫博物院藏')}</figcaption></figure>
      )}
      {mode === 'bridge' && (
        <>
          <WorldTitle key={told.title} title={tx(told.title)} text={tx(told.text)}>
            {L.act && <Action outline icon={tried ? ArrowCounterClockwise : Play} onClick={() => tried ? open(lesson) : act()}>{tx(tried ? '再来一次' : L.act)}</Action>}
            {lesson === 'pull' && tried && <Action outline icon={ArrowCounterClockwise} onClick={() => open('pull')}>{tx('全部放回去')}</Action>}
            {lost}
          </WorldTitle>
          {lesson === 'pull' && (
            <div className="qm-beams wk-glass" role="group" aria-label={tx('五根横木')} data-experience-overlay="true">
              {report.beams.map((on, i) => <button key={i} type="button" aria-pressed={on} onClick={() => { setTried(true); engine.current?.pull(i) }}><i aria-hidden="true" /><span>{tx('横木')} {i + 1}</span></button>)}
            </div>
          )}
          {lesson === 'load' && <Transport label={tx('桥上有多少人')} value={people} min={0} max={400} step={10} start={tx('空')} end={tx('挤满')} readout={`${people} ${tx('人')}`} onChange={v => { setTried(true); setPeople(v) }} note={(bend < 0.095 ? tx('桥顶压弯不到 0.1 毫米。只算木头，没算绳结松动。人画少了一些。') : tx('桥顶压弯约 {n} 毫米。只算木头，没算绳结松动。人画少了一些。').replace('{n}', bend.toFixed(1)))} />}
        </>
      )}
      {mode === 'walk' && (
        <>
          {!note && <WorldTitle key={now} kicker={place ? tx(PLACES[place].name) : tx('自由走')} title={tx(walk[0])} text={tx(walk[1])}>{from && <Action icon={ArrowUUpLeft} onClick={back}>{tx('回到讲解的画面')}</Action>}</WorldTitle>}
          {seen.view !== 'air' && <Stick box={stick} engine={engine} label={tx('按住往前走')} onUse={moved} />}
        </>
      )}
      {mode === 'day' && (
        <>
          <WorldTitle key={band} kicker={tx(BANDS[band])} title={tx(DAYTALK[band].title)} text={tx(DAYTALK[band].text)}><Action outline icon={PersonSimpleWalk} onClick={stepIn}>{tx('就这样下去走走')}</Action>{lost}</WorldTitle>
          <Transport label={tx('几点钟')} value={hour} min={5} max={23.5} step={0.01} start={tx('五更')} end={tx('三更')} readout={`${Math.floor(hour)}:${String(Math.floor(hour % 1 * 60)).padStart(2, '0')}`} playing={playing} playLabel={tx(playing ? '停下' : '过一天')} onPlay={() => { if (!playing && hour > 22) time(5); setPlaying(p => !p) }} onChange={v => { setPlaying(false); time(v) }} />
        </>
      )}
      {note && mode !== 'bridge' && <Card title={tx(note.note.title)} kicker={note.note.from && tx(note.note.from)} onClose={() => setNote(null)} closeLabel={tx('关闭')}><p>{tx(note.note.text)}</p></Card>}
      <StepBar world="qingming-scroll" label={tx('选择怎么看')} steps={steps} now={now} shown={mode === 'bridge' && tried} chapters={[
        { id: 'scroll', label: tx('沿画卷走'), icon: Scroll }, { id: 'bridge', label: tx('拆虹桥'), icon: Bridge }, { id: 'day', label: tx('一日晨昏'), icon: SunHorizon }, { id: 'walk', label: tx('自由走'), icon: PersonSimpleWalk },
      ]} />
      {!known[mode === 'bridge' ? 'lab' : seen.view] && mode !== 'day' && !(mode === 'scroll' && !here) && <Hint>{tx(HOW[mode === 'bridge' ? 'lab' : seen.view][touch ? 1 : 0])}</Hint>}
      <Tools>
        {mode === 'walk' && <Tool icon={seen.view === 'air' ? PersonSimpleWalk : Bird} label={tx(seen.view === 'air' ? '落到街上' : '升到空中')} onClick={() => { const e = engine.current?.eye; if (seen.view === 'air') e?.descend(); else e?.rise() }} />}
        {mode !== 'day' && mode !== 'bridge' && <Tool icon={dark ? Sun : Moon} label={tx(dark ? '回到白天' : '看看夜里')} pressed={dark} onClick={() => time(dark ? MORNING : NIGHT)} />}
      </Tools>
    </WorldStage>
  )
}

/** For the left thumb: push to walk, sideways to step aside. */
function Stick({ box, engine, label, onUse }: { box: React.RefObject<HTMLDivElement | null>; engine: React.MutableRefObject<World | null>; label: string; onUse: () => void }) {
  const knob = useRef<HTMLSpanElement>(null)
  const set = (e: React.PointerEvent<HTMLDivElement>) => { const r = e.currentTarget.getBoundingClientRect(), m = r.width / 2, x = Math.max(-1, Math.min(1, (e.clientX - r.left - m) / m)), y = Math.max(-1, Math.min(1, (e.clientY - r.top - m) / m)); if (engine.current) engine.current.eye.stick = { x, y }; if (knob.current) knob.current.style.transform = `translate(${x * m * 0.6}px, ${y * m * 0.6}px)` }
  const stop = () => { onUse(); if (engine.current) engine.current.eye.stick = { x: 0, y: 0 }; if (knob.current) knob.current.style.transform = '' }
  useEffect(() => { const e = engine; return () => { if (e.current) e.current.eye.stick = { x: 0, y: 0 } } }, [engine])
  return <div ref={box} className="qm-stick wk-glass" role="application" aria-label={label} data-experience-overlay="true" onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); set(e) }} onPointerMove={e => { if (e.currentTarget.hasPointerCapture(e.pointerId)) set(e) }} onPointerUp={stop} onPointerCancel={stop}><span ref={knob}><PersonSimpleWalk aria-hidden="true" /></span></div>
}
