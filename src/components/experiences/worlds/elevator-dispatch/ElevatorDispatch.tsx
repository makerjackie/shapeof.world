import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ArrowCounterClockwise, ArrowsLeftRight, HandTap, Info, Keyboard, SlidersHorizontal, UsersThree } from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareableState, useShareCapture } from '~/components/experiences/useShareableState'
import { Card, Hint, StepBar, Tabs, Tool, Tools, Transport, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { readBoolean, readNumber, readOption } from '~/lib/share-state'
import { useWorldReducedMotion } from '~/lib/world-motion'
import { rules, type Person, type Rule, type Run } from './model'
import { Stage, type Anchor, type Hit } from './scene/stage'
import { delivered, facts, HEAVY, HER, LAB, longest, many, meanWait, oldSteps, PRESS, queueAt, runOf, sendings, stepIds, USUAL, type StepId } from './story'
import { useLiftSound } from './sound'
import { isUpright, viewOf } from './views'
import { Spread } from './Spread'
import './styles/elevator-dispatch.css'

const ID = 'elevator-dispatch', LIFTS = ['A', 'B', 'C'] as const
type Chapter = 'watch' | 'pick' | 'compare' | 'ask' | 'lab'
type Session = { step: StepId; /** the lift the visitor sent, or -1 */ sent: number; /** the long waiter counts for more */ fair: boolean; rule: Rule; /** the rule before the last switch, to set the two queues side by side */ was: Rule | null; rush: number; done: boolean }
type Scene = { runs: Run[]; from: number; /** where the picture sets in, if later than `from` */ start?: number; until: number; pace: number; loop: boolean; playing: boolean }

const names: Record<Rule, string> = { nearest: '谁近派谁', total: '算好再派', fair: '照顾久等的', ask: '先问几楼' }

export function ElevatorDispatch({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n(), incoming = useIncomingShareState(), calm = useWorldReducedMotion()
  const say = useCallback((text: string, values: Record<string, string | number> = {}) => Object.entries(values).reduce((s, [k, v]) => s.replace('{' + k + '}', String(v)), tx(text)), [tx])
  const [s, set] = useState<Session>(() => {
    const old = readOption(incoming, 'step', ['', ...stepIds, 'ride', 'report'] as const, ''), step = old ? oldSteps[old] ?? old as StepId : 'lobby', rule = readOption(incoming, 'rule', ['', ...rules, 'zone'] as const, '')
    return { step, sent: readNumber(incoming, 'sent', 0, { min: 0, max: 3 }) - 1, fair: readBoolean(incoming, 'fair', false), rule: rule === 'zone' ? 'ask' : rule || 'nearest', was: null, rush: Math.round(readNumber(incoming, 'rush', LAB.rush, { min: 40, max: 120 }) / 5) * 5, done: false }
  })
  const [time, setTime] = useState(0), [playing, setPlaying] = useState(true), [who, setWho] = useState<Hit | null>(null), [about, setAbout] = useState(false), [broken, setBroken] = useState(false), [ready, setReady] = useState(false), [moved, setMoved] = useState(false)
  const host = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), stage = useRef<Stage | null>(null), latest = useRef(s); latest.current = s
  const [box, setBox] = useState({ w: 1440, h: 900 }), root = useRef<HTMLDivElement>(null), [head, setHead] = useState({ key: '', px: 0 })
  const { step } = s, trial = useMemo(() => sendings(), []), sent = s.sent >= 0 ? trial[s.sent] : null
  const usual = useMemo(() => step === 'forgot' ? longest(runOf(USUAL.seed, USUAL.rush, 'total'), USUAL.from, 300) : null, [step]), fairly = usual && runOf(USUAL.seed, USUAL.rush, 'fair').people[usual.id]

  const scene = useMemo<Scene>(() => {
    const { seed, rush } = USUAL, run = (rule: Rule) => runOf(seed, rush, rule)
    if (step === 'pick') return s.sent < 0 ? { runs: [trial[1].run], from: PRESS, until: PRESS, pace: 4, loop: false, playing: false } : { runs: [trial[s.sent].run], from: PRESS, until: Math.min(75, Math.max(40, trial[s.sent].arrive + 8)), pace: 4, loop: false, playing: true }
    if (step === 'compare') return { runs: [run('nearest'), run('total')], from: USUAL.from, start: USUAL.start, until: USUAL.until, pace: 10, loop: false, playing: true }
    if (step === 'forgot') { const p = longest(run('total'), USUAL.from, 300), q = run('fair').people[p.id]; return { runs: [run(s.fair ? 'fair' : 'total')], from: p.at - 6, until: (s.fair ? q.board : p.board) + 26, pace: s.fair ? 6 : 12, loop: false, playing: true } }
    if (step === 'ask') return { runs: [runOf(HEAVY.seed, HEAVY.rush, 'total'), runOf(HEAVY.seed, HEAVY.rush, 'ask')], from: HEAVY.from, start: HEAVY.start, until: HEAVY.until, pace: 12, loop: false, playing: true }
    if (step === 'lab') return { runs: [runOf(LAB.seed, s.rush, s.rule, LAB.length)], from: LAB.from, until: LAB.until, pace: 8, loop: true, playing: true }
    if (step === 'end') return { runs: [run('fair')], from: 150, until: 520, pace: 4, loop: true, playing: true }
    return { runs: [run('nearest')], from: 178, until: 470, pace: 4, loop: true, playing: true }
  }, [step, s.sent, s.fair, s.rule, s.rush, trial])

  // ---- the picture
  useEffect(() => {
    let t: Stage
    try { t = stage.current = new Stage(canvas.current!, host.current!) } catch (e) { console.error(e); setBroken(true); return }
    t.onTime = setTime; t.onEnd = () => { setPlaying(false); set(x => ({ ...x, done: true })) }; t.onReady = () => setReady(true); t.onRest = setMoved
    t.load().catch(e => { console.error(e); setBroken(true) }); if (import.meta.env.DEV) (window as unknown as { __lift?: Stage }).__lift = t
    const watch = new ResizeObserver(() => setBox({ w: host.current!.clientWidth, h: host.current!.clientHeight })); watch.observe(host.current!)
    return () => { watch.disconnect(); t.dispose(); stage.current = null }
  }, [])
  useEffect(() => { if (stage.current) stage.current.still = calm }, [calm])
  const cut = useRef(true)
  useEffect(() => { const t = stage.current; if (!t) return; t.setView(viewOf(step, box.w, box.h, usual?.from, head.px), cut.current, step === 'lobby' && !isUpright(box.w, box.h) ? { y: 4.4, zoom: .52, sy: .62 } : undefined); if (ready) cut.current = false }, [step, box, ready, usual, head])
  const running = useRef<StepId | null>(null)
  useEffect(() => {
    const t = stage.current; if (!t) return
    // Another rule for the same minute: in the lab the clock runs on, so only the queue changes.
    const now = latest.current.step, stay = now === 'lab' && running.current === 'lab', start = stay ? t.time : scene.start ?? scene.from; running.current = ready ? now : null
    t.setPace(scene.pace); t.setRuns(scene.runs); t.from = scene.from; t.until = scene.playing ? scene.until : Infinity; t.loop = scene.loop; t.seek(start); t.playing = scene.playing
    setPlaying(scene.playing); setTime(start); setWho(null)
  }, [scene, ready])
  // The other rules are worked out ahead, one at a time, so that switching shows at once.
  useEffect(() => {
    if (step !== 'lab') return; const left = [...rules]; let timer = 0
    const next = () => { const rule = left.shift(); if (!rule) return; runOf(LAB.seed, s.rush, rule, LAB.length); timer = window.setTimeout(next, 60) }
    timer = window.setTimeout(next, 500); return () => window.clearTimeout(timer)
  }, [step, s.rush])
  useShareCapture(useCallback(() => stage.current?.snapshot() ?? null, []))

  const move = useCallback((patch: Partial<Session>) => { setAbout(false); set(x => ({ ...x, done: false, ...patch })) }, [])
  const { call } = useLiftSound(scene.runs[scene.runs.length - 1], time, playing)
  const send = useCallback((car: number) => { call(); move({ step: 'pick', sent: car }) }, [call, move])
  useEffect(() => { const t = stage.current; if (t) t.onTap = hit => { const now = latest.current; if (now.step === 'pick' && now.sent < 0 && hit.car !== null) return send(hit.car); setWho(old => hit.person === null || old && old.person === hit.person && old.tower === hit.tower ? null : hit) } }, [send])
  const play = (on: boolean) => { const t = stage.current; if (!t) return; if (on && t.time >= t.until - .01) t.seek(scene.start ?? scene.from); t.playing = on; setPlaying(on) }
  const seek = (v: number) => { const t = stage.current; if (!t) return; t.seek(v); t.playing = false; setPlaying(false); setTime(v) }
  const follow = (a: Anchor) => (el: HTMLElement | null) => { const t = stage.current; if (!t || !el) return; t.anchors.set(el, a); return () => { t.anchors.delete(el) } }

  useShareableState({
    state: { step, ...(step === 'pick' && s.sent >= 0 ? { sent: s.sent + 1 } : {}), ...(step === 'forgot' && s.fair ? { fair: true } : {}), ...(step === 'lab' ? { rule: s.rule, rush: s.rush } : {}) },
    question: tx('三部电梯，为什么我还在等？'), summary: tx('电梯慢，慢在停'),
  })

  const chapters = [
    { id: 'watch', label: tx('早高峰'), icon: UsersThree }, { id: 'pick', label: tx('派一次'), icon: HandTap }, { id: 'compare', label: tx('比一比'), icon: ArrowsLeftRight }, { id: 'ask', label: tx('先问几楼'), icon: Keyboard }, { id: 'lab', label: tx('自己管'), icon: SlidersHorizontal },
  ] as const
  const steps: Step<Chapter>[] = [
    { id: 'lobby', chapter: 'watch', title: tx('三部电梯，为什么我还在等？'), enter: () => move({ step: 'lobby' }) },
    { id: 'pick', chapter: 'pick', title: tx('有人按了，派哪部去？'), enter: () => move({ step: 'pick', sent: -1 }), show: () => send(0), seconds: s.sent < 0 ? 7 : 16 },
    { id: 'compare', chapter: 'compare', title: tx('派之前，先算一算'), enter: () => move({ step: 'compare' }), seconds: 24 },
    { id: 'forgot', chapter: 'compare', title: tx('平均短了，有人却被忘了'), enter: () => move({ step: 'forgot', fair: false }), show: () => move({ step: 'forgot', fair: true }), seconds: 26 },
    { id: 'ask', chapter: 'ask', title: tx('进门先说去几楼'), enter: () => move({ step: 'ask' }), seconds: 24 },
    { id: 'lab', chapter: 'lab', title: tx('换你来管'), enter: () => move({ step: 'lab', was: null }), seconds: 20 },
    { id: 'end', chapter: 'lab', title: tx('电梯慢，慢在停'), enter: () => move({ step: 'end' }), seconds: 12 },
  ]
  const shown = step === 'pick' ? s.sent >= 0 : step === 'forgot' ? s.fair : false
  const sec = (v: number) => Math.round(v), min = (v: number) => (v / 60).toFixed(1)
  const words = (): { title: string; text: string } => {
    if (step === 'pick') {
      if (!sent) return { title: tx('有人按了，派哪部去？'), text: tx('四楼这位要去八楼。A 离她最近，里面已经有七个人。B 空着，停在八楼。C 正要接大堂排好的六个人。').replace(/\b([ABC]) /g, '$1\u00a0') }
      const n = { n: sent.hit.people, one: sec(sent.hit.each), wait: sec(sent.wait) }
      return s.sent === 0 ? { title: tx('最近的那部，拖慢了七个人'), text: say('她 {wait} 秒就上了车。可车里的人都要陪着多停一站，每人晚到 {one} 秒。', n) }
        : s.sent === 1 ? { title: tx('最远的那部，反而最省'), text: say('她等了 {wait} 秒，比叫 A 多等几秒。B 本来就空着，全楼只有一个人因此晚到。', n) }
          : { title: tx('大堂的人，眼看着电梯走了'), text: say('C 丢下排好的队先去接她。她等了 {wait} 秒，后面 {n} 个人都得再等一趟。', n) }
    }
    if (step === 'compare') return { title: tx('派之前，先算一算'), text: tx('两栋楼，同一批人，同一分钟。左边谁近派谁。右边先算一遍，怎么派，大家加起来等得最少。') }
    if (step === 'forgot' && usual && fairly) return s.fair ? { title: tx('等久了的人，说话要更响'), text: say('改一条规矩：等过一分钟，他的时间就越算越重。这次 {n} 秒就有车来接，全楼平均只多等 {d} 秒。', { n: sec(fairly.wait), d: sec(meanWait(runOf(USUAL.seed, USUAL.rush, 'fair'), USUAL.from, USUAL.until) - meanWait(runOf(USUAL.seed, USUAL.rush, 'total'), USUAL.from, USUAL.until)) }) }
      : { title: tx('平均短了，有人却被忘了'), text: say('还是右边那栋。{f} 楼这位想下楼，可每次一算，专门停下来接一个人都不划算。', { f: usual.from }) }
    if (step === 'ask') return { title: tx('进门先说去几楼'), text: tx('人再多一半，怎么算都不够用。右边在大堂先按楼层，每部只跑两三层，停得少，回来得快。') }
    if (step === 'lab') return { title: tx('换你来管'), text: s.was ? say('还是这批人，还是这一分钟。{a}，排着 {m} 人。{b}，排着 {n} 人。', { a: whole(tx(names[s.was])), m: queueAt(runOf(LAB.seed, s.rush, s.was, LAB.length), time), b: whole(tx(names[s.rule])), n: queueAt(scene.runs[0], time) }) : tx('换一种派法，看大堂的队伍。再拖一拖人数，多来几个人，队伍就收不住了。') }
    return { title: tx('电梯慢，慢在停'), text: say('一楼直上八楼只要 {a} 秒，中间每停一站，再加 {b} 秒。让顺路的人坐同一部，整栋楼都快。', { a: sec(facts.express), b: sec(facts.stop) }) }
  }
  const person: Person | null = who && who.person !== null ? scene.runs[who.tower]?.people[who.person] ?? null : null
  const tell = (p: Person) => time < p.board ? say(p.to === 1 ? '下楼 · 等了 {n} 秒' : '去 {f} 楼 · 等了 {n} 秒', { f: p.to, n: Math.max(0, Math.floor(time - p.at)) }) : say(p.to === 1 ? '下楼 · 等了 {n} 秒才上车' : '去 {f} 楼 · 等了 {n} 秒才上车', { f: p.to, n: Math.round(p.wait) })
  const upright = isUpright(box.w, box.h), twin = scene.runs.length === 2, opening = step === 'lobby', { title, text } = words(), started = time > scene.from + 25
  const tower = (i: number) => step === 'ask' ? { name: tx(names[i ? 'ask' : 'total']), before: tx('送上去'), value: delivered(scene.runs[i], HEAVY.from, time), unit: tx('人') } : { name: tx(names[i ? 'total' : 'nearest']), before: tx('平均等'), value: Math.round(meanWait(scene.runs[i], USUAL.from, time)), unit: tx('秒') }

  // On an upright page the building begins where the words end. Within one step it only ever moves down.
  useLayoutEffect(() => {
    const el = root.current?.querySelector<HTMLElement>('.wk-title'), key = [step, box.w, box.h].join(); if (!el || !upright) return
    const px = el.offsetTop + el.offsetHeight; setHead(old => old.key === key && old.px >= px ? old : { key, px })
  }, [step, box, upright, title, text])

  return (
    <WorldStage id={ID} label={tx('三部电梯，为什么我还在等？')} controls={controls} shade="none">
      <div ref={root} className="el-world" data-step={step} data-ready={ready || undefined} data-sent={s.sent >= 0 ? LIFTS[s.sent] : undefined} data-fair={s.fair || undefined}>
        <div ref={host} className="el-stage"><canvas ref={canvas} role="img" aria-label={say('一栋剖开的八层办公楼，三部电梯正在运人，现在有 {n} 个人在等。', { n: scene.runs[0].people.filter(p => p.at <= time && p.board > time).length })} /></div>
        {twin && <i className="el-seam" style={{ left: `${(viewOf(step, box.w, box.h).cut ?? .5) * 100}%`, top: upright ? head.px : 0 }} />}
        {broken && <p className="el-broken" role="status">{tx('这台设备画不出三维画面，换一个新一点的浏览器试试。')}</p>}
        <div className="el-marks" data-experience-overlay="true">
          {ready && twin && scene.runs.map((r, i) => { const v = tower(i); return <div key={step + i} ref={follow({ tower: i, at: [0, 34.1, 0] })} className="el-sum" data-best={i === 1 || undefined}><div><h3>{v.name}</h3><p><small>{v.before}</small><b>{started ? v.value : 0}</b><small>{v.unit}</small></p></div></div> })}
          {ready && step === 'pick' && LIFTS.map((l, i) => <button key={l} ref={follow({ tower: 0, car: i, dy: 3.05 })} type="button" className="el-lift" data-on={s.sent === i || undefined} data-near={sent && s.sent === i && time > sent.wait - 5 && time < sent.arrive || undefined} aria-label={say('派 {l}', { l })} disabled={s.sent >= 0} onClick={() => send(i)}><span>{l}</span></button>)}
          {ready && step === 'pick' && <div ref={follow({ tower: 0, person: HER })} className="el-who" data-her="true"><p>{sent && time > sent.wait ? say(time > sent.arrive ? '到了' : '在车上') : say('去 8 楼 · 等了 {n} 秒', { n: Math.max(0, Math.floor(time)) })}</p></div>}
          {ready && step === 'forgot' && usual && <div key={String(s.fair)} ref={follow({ tower: 0, person: usual.id })} className="el-who" data-her="true"><p>{tell(scene.runs[0].people[usual.id])}</p></div>}
          {ready && person && !(step === 'pick' && person.id === HER) && !(step === 'forgot' && person.id === usual?.id) && <div key={`${who!.tower}/${person.id}`} ref={follow({ tower: who!.tower, person: person.id })} className="el-who"><p>{tell(person)}</p></div>}
        </div>
        {opening ? <WorldTitle opening title={<Lines text={tx('三部电梯，为什么我还在等？')} />} text={tx('早上八点四十七，整栋楼的人都要上去。')} />
          : <WorldTitle key={step} title={<Lines text={title} />} text={text}>{!upright && aside()}</WorldTitle>}
        {upright && aside()}
        {step === 'lab' && <Transport label={tx('五分钟来多少人')} value={s.rush} min={40} max={120} step={5} onChange={rush => move({ rush, was: null })} start={tx('五分钟来')} readout={say('{n} 人', { n: s.rush })} />}
        {(step === 'compare' || step === 'ask' || step === 'forgot') && !about && <Transport label={tx('时间')} value={Math.min(scene.until, Math.max(scene.from, time))} min={scene.from} max={scene.until} step={1} playing={playing} playLabel={tx(playing ? '暂停' : '播放')} onPlay={() => play(!playing)} onChange={seek} readout={clock(time)} end={say('快放 {n} 倍', { n: scene.pace })} />}
        {(opening || step === 'end') && <Hint>{say('点一个人，看他等了多久 · 快放 {n} 倍', { n: scene.pace })}</Hint>}
        {about && <About />}
        <Tools>
          <Tool icon={Info} label={tx('这栋楼怎么算的')} pressed={about} onClick={() => { setWho(null); setAbout(!about) }} />
          <Tool icon={ArrowCounterClockwise} label={tx(moved ? '回到原来的角度' : '重新开始这一步')} onClick={() => { if (moved) stage.current?.straighten(); else { move({ sent: -1, fair: false }); const t = stage.current; if (t) { t.seek(scene.start ?? scene.from); t.playing = scene.playing; setPlaying(scene.playing) } } }} />
        </Tools>
      </div>
      <StepBar world={ID} label={tx('电梯导览')} chapters={chapters} steps={steps} now={step} shown={shown} />
    </WorldStage>
  )

  /** What there is to choose at this step: under the words, or at the thumb on a phone. */
  function aside() {
    if (step === 'pick') return <div className="el-choices" role="group" aria-label={tx('派哪部去？')} data-experience-overlay="true">
      {LIFTS.map((l, i) => <button key={l} type="button" aria-pressed={s.sent === i} onClick={() => send(i)}><b>{l}</b>{sent ? <span>{say('全楼多花 {n} 秒', { n: sec(trial[i].total) })}</span> : <span>{tx(['最近，有七个人', '空的，在八楼', '正要接大堂'][i])}</span>}</button>)}
    </div>
    if (step === 'forgot') return <Tabs label={tx('怎么算')} value={s.fair ? 'fair' : 'total'} onChange={v => move({ step: 'forgot', fair: v === 'fair' })} tabs={[{ id: 'total', label: tx('只算总数') }, { id: 'fair', label: tx('照顾久等的') }]} />
    if (step === 'lab') return <>
      <Tabs<Rule> label={tx('派法')} value={s.rule} onChange={rule => { if (rule !== s.rule) move({ rule, was: s.rule }) }} tabs={rules.map(id => ({ id, label: tx(names[id]) }))} />
      <p className="el-now" data-experience-overlay="true"><small>{tx('大堂排着')}</small><b key={s.rule}>{queueAt(scene.runs[0], time)}</b><small>{tx('人')}</small></p>
    </>
    return null
  }

  function About() {
    const close = () => setAbout(false)
    if (step === 'compare' || step === 'forgot') return <Card kicker={tx('同一批人')} title={tx('每个人等了多久')} onClose={close} closeLabel={tx('关闭')}>
      <Spread rows={(['nearest', 'total', 'fair'] as const).map(rule => ({ label: tx(names[rule]), waits: runOf(USUAL.seed, USUAL.rush, rule).people.filter(p => p.at >= USUAL.from && p.at < USUAL.until).map(p => p.wait) }))} minutes={tx('分钟')} />
      <p>{say('这只是一个早晨。换 {n} 个不同的早晨再算，三种派法平均等 {a}、{b}、{c} 秒，等得最久的人分别要 {x}、{y}、{z} 分钟。', { n: many.mornings, a: many.nearest.mean, b: many.total.mean, c: many.fair.mean, x: min(many.nearest.longest), y: min(many.total.longest), z: min(many.fair.longest) })}</p>
    </Card>
    if (step === 'ask') return <Card kicker={tx('目的楼层派梯')} title={tx('人少的时候，它不占便宜')} onClose={close} closeLabel={tx('关闭')}>
      <p>{tx('它省的是停站。早上大家都从大堂往上走，最有用。午饭时上上下下都有人，它反而可能更慢。')}</p>
      <p>{tx('厂商和研究者给的提升从一成到一倍都有，要看楼有多高、人有多少。这里固定分了楼层，真实的系统会边算边改。')}</p>
    </Card>
    return <Card kicker={tx('这栋楼')} title={tx('人是编的，电梯的快慢是真的')} onClose={close} closeLabel={tx('关闭')}>
      <p>{tx('电梯每秒 1.6 米，开门 1.8 秒，关门 2.9 秒，每人进出 1 秒，都是英国电梯设计手册里办公楼的常用数。轿厢不大，最多进 8 个人。')}</p>
      <p>{tx('谁几点来、去几楼，是按早高峰的样子随机排的。衣服越红，等得越久。人走路的快慢没有跟着快放。')}</p>
    </Card>
  }
}

/** The page breaks the question after the comma, wherever the language puts it. */
function Lines({ text }: { text: string }) { const [, first, gap, rest] = /^(.*?[，,])(\s*)(.+)$/.exec(text) ?? []; return rest ? <><span className="el-line">{first}</span>{gap || <wbr />}<span className="el-line">{rest}</span></> : <>{text}</> }
/** A name that never breaks over two lines. */
const whole = (name: string) => /[\u4e00-\u9fff]/.test(name) ? [...name].join('\u2060') : name.replaceAll(' ', '\u00a0')
const clock = (t: number) => { const s = 8 * 3600 + 43 * 60 + Math.floor(t); return `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}` }
