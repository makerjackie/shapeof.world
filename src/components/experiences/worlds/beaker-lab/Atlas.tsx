import { ArrowCounterClockwise, ArrowLeft, ArrowUUpLeft, CirclesThree, Flask, Info, Palette, Play, Snowflake, Wind } from '@phosphor-icons/react'
import { useCallback, useEffect, useReducer, useRef, useState, type CSSProperties } from 'react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useShareableState } from '~/components/experiences/useShareableState'
import { Action, Card, Pin, Slider, StepBar, Tabs, Tool, Tools, Transport, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { useI18n } from '~/i18n'
import { useExperienceI18n } from '~/i18n/experience'
import { encodeShareState, withShareState } from '~/lib/share-state'
import { parseWorldPath } from '~/lib/world-urls'
import { Reactor, ids } from './atlas-runner'
import { reaction, type ReactionId } from './chemistry/atlas'
import { amount, book, clearing, mixture, reading, story, type Family } from './reactionWords'
import type { Viewport } from './layout'
import type { LabFrame } from './frame'
import { BottleButtons } from './Readings'
import { Scene } from './Scene'
import { usePanel } from './usePanel'

type Pick = { choose: (id:ReactionId) => void }
type Props = Pick & { controls: ExperienceControls; lab: Reactor; leave: () => void }

/** Eight little glasses on a shelf, each with what it looks like when it is over. */
const looks: Record<ReactionId, { water: string; bed?: string; gas?: boolean }> = {
  lime: { water: '#e9efe6', bed: '#fbfaf2' }, copper: { water: '#bfe0ea', bed: '#3f9fd6' }, iron: { water: '#ecd9ab', bed: '#a5542c' },
  silver: { water: '#e8ece6', bed: '#f7f2e2' }, neutral: { water: '#58bf78' }, plate: { water: '#6db7dd', bed: '#b9683f' },
  chalk: { water: '#e3ebe2', bed: '#d8cda9', gas: true }, oxygen: { water: '#dfe9e4', bed: '#33302c', gas: true },
}
function Glass({ id }: { id: ReactionId }) {
  const { water, bed, gas } = looks[id]
  return <svg viewBox="0 0 40 46" aria-hidden="true">
    <path d="M7 17H33V38Q33 42 29 42H11Q7 42 7 38Z" fill={water}/>
    {bed && <path d="M7 35Q14 31 20 34T33 34V38Q33 42 29 42H11Q7 42 7 38Z" fill={bed}/>}
    {gas && [[14, 29, 1.7], [21, 23, 2.3], [26, 30, 1.5], [17, 20, 1.3], [27, 20, 1.8]].map(([x, y, r]) => <circle key={x} cx={x} cy={y} r={r} fill="#fff" stroke="#8aa39a" strokeWidth=".7"/>)}
    <path d="M4.5 5Q7 6 7 10V38Q7 42 11 42H29Q33 42 33 38V10Q33 6 35 5" fill="none" stroke="#5b776a" strokeWidth="1.5" strokeLinecap="round"/>
    <path d="M7 17H33" stroke="#fff" strokeWidth="1.2"/><path d="M10.5 11V37" stroke="#ffffffc0" strokeWidth="1.8" strokeLinecap="round"/>
  </svg>
}
export function Picker({ choose, current }: Pick & { current?: ReactionId }) {
  const tx = useExperienceI18n()
  return <div className="bl-choices">
    {ids.map(id => <button key={id} type="button" className="bl-choice-rx" data-rx={id} aria-pressed={id===current} onClick={() => choose(id)}>
      <Glass id={id}/><span>{tx(book[id].label)}<small>{mixture(id)}</small></span>
    </button>)}
  </div>
}

export function address(packed: string, push: boolean, flush = false) {
  if (parseWorldPath(location.pathname)?.worldId !== 'beaker-lab') return
  const page = withShareState(location.href, packed)
  const cinema = document.querySelector('.experience-page')?.getAttribute('data-guide-autoplay') === 'true'
  const state = { ...history.state, beakerLab:undefined }
  try {
    if (flush) History.prototype.replaceState.call(history, state, '', page)
    else history[push && !cinema ? 'pushState' : 'replaceState'](state,'',page)
  } catch { /* The share action can still publish the sample. */ }
}
function useReactionAddress(lab: Reactor, packed: string) {
  const last = useRef({ lab, time:0, lens:lab.state.lens.open, value:'' })
  useEffect(() => {
    const save = () => address(encodeShareState(lab.share()),false,true)
    const hide = () => { if (document.hidden) save() }
    window.addEventListener('pagehide',save)
    document.addEventListener('visibilitychange',hide)
    return () => {
      window.removeEventListener('pagehide',save)
      document.removeEventListener('visibilitychange',hide)
    }
  }, [lab])
  useEffect(() => {
    if (document.hidden) return
    const prev = last.current, lens = lab.state.lens.open
    if (prev.lab === lab && prev.value === packed) return
    const switched = prev.lab === lab && prev.lens !== lens
    const write = () => {
      address(packed, switched)
      last.current = { lab, time:performance.now(), lens, value:packed }
    }
    const same = (s:string) => s.replace(/,(age|p|x):[^,]*/g,'')
    const gap = same(prev.value) === same(packed) ? 740 : 160
    const delay = prev.time + gap - performance.now()
    if (switched || prev.lab !== lab || delay <= 0) { write(); return }
    const url = location.href
    const task = window.setTimeout(() => { if (location.href === url && !document.hidden) write() }, delay)
    return () => window.clearTimeout(task)
  },[lab,packed])
}

/** How much comes out of each portion. The dot is where we are; the slider goes there and back. */
function DoseCurve({ lab }: { lab:Reactor }) {
  const tx = useExperienceI18n(), r = lab.reading
  const data = Array.from({length:25},(_,i)=>amount(reaction(r.id,i,r.stock)))
  const max = r.ph == null ? Math.max(...data) : 14
  const x = (n:number)=> 6+n*9.5, y = (v:number)=> 66-58*v/max
  const line = (n:number)=> data.slice(0,n).map((v,i)=> x(i)+','+y(v)).join(' ')
  return <div className="bl-plot">
    <svg viewBox="0 0 240 74" aria-hidden="true">
      <path d="M2 66.5H238" stroke="currentColor" opacity=".35"/>
      <polyline points={line(25)} fill="none" stroke="currentColor" opacity=".4" strokeWidth="1.6" strokeDasharray="3 4"/>
      <polyline points={line(r.doses+1)} fill="none" className="is-done"/>
      <circle cx={x(r.doses)} cy={y(amount(r))} r="4.6"/>
    </svg>
    {!lab.frozen && <Slider label={tx('倒了几份')} min={0} max={24} step={1} value={r.doses} readout={r.doses+' / 24'} onChange={value => lab.amount(value)} />}
    <span><i>{tx('倒了几份')}</i><b>{r.doses}</b></span>
  </div>
}

function Facts({ lab }: { lab:Reactor }) {
  const tx = useExperienceI18n(), r = lab.reading, page = book[r.id]
  return <>
    <strong className="bl-equation" aria-live="polite">{r.secondary ? 'CaCO₃ + CO₂ + H₂O → Ca(HCO₃)₂' : page.molecular}</strong>
    <DoseCurve lab={lab}/>
    <p>{tx(page.details)}</p>
    <p className="bl-care">{tx('屏幕里的演示，快慢和气泡大小都是示意。请勿照做。')}</p>
  </>
}

export function Atlas({ lab, controls, choose, leave }:Props) {
  const tx = useExperienceI18n(), {locale}=useI18n()
  const [,redraw]=useReducer(n=>n+1,0)
  const update=useCallback(()=>redraw(),[])
  const [size,setSize]=useState<Viewport>({width:1280,height:800,quality:'high',clean:false,dpr:1,locale})
  const {lens,paused,cup}=lab.state
  const r=lab.reading, page=book[r.id], frame=lab.frame(size), c=frame.active
  const [name,value]=reading(r)
  const packed=useShareableState({state:lab.share(),summary:tx(page.title)+' · '+name+' '+value,question:tx(page.stages[0])})
  useReactionAddress(lab,packed)
  const chapters = [
    { id:'solid',label:tx('沉淀'),icon:Snowflake },
    { id:'change',label:tx('中和与置换'),icon:Palette },
    { id:'gas',label:tx('冒泡'),icon:CirclesThree },
  ] as const
  const steps: Step<Family>[] = ids.map(id=>({
    id,chapter:book[id].family,title:tx(book[id].title),enter:()=>choose(id),
    show:()=>{ if (lab.panel) lab.toggle(null); if (!lab.busy || paused) lab.show() },
    seconds:lab.busy ? 13 : 6,
  }))
  const open = lab.panel, pick = open==='reactions'
  const ref = usePanel(open)
  const position = { '--x': c.cx+'px', '--y': c.bottom+'px', '--w': c.width+'px' } as CSSProperties
  return <WorldStage id="beaker-lab" label={tx('烧杯里下雪了')} controls={controls} shade="none">
    <div className="bl-lab bl-atlas" data-state={r.id} data-n={r.doses} data-stock={r.stock}
      data-panel={open ?? undefined} data-micro={lens.open || undefined} data-busy={lab.busy || undefined}
      data-cup={cup} data-paused={paused || undefined} data-dye={lab.current.dye} data-lang={locale} data-paired={lab.B ? 'true' : undefined}>
      <Scene lab={lab} locale={locale} label={tx(lens.open ? '放大看粒子，点选或拖动回放' : '实验台。点瓶子倒一份，在杯里划一下搅一搅')}
        onUpdate={update} onSize={setSize}/>
      <WorldTitle key={r.id+String(lens.open)} title={tx(page.title)}
        text={lens.open ? r.secondary ? clearing : page.equation : lab.frozen ? tx('它停在留样那一刻，拿来跟现在比。') : tx(story(r))}>
        {lens.open ? <Action icon={ArrowLeft} outline onClick={()=>lab.zoom(false)}>{tx('回到烧杯')}</Action> :
          lab.frozen ? <Action icon={ArrowLeft} outline onClick={()=>lab.select('A')}>{tx('回到现在这杯')}</Action> :
          paused ? <Action outline icon={Play} onClick={()=>lab.pause()}>{tx('继续')}</Action> :
          r.id==='lime' ? <Action outline icon={Wind} onClick={()=>lab.drop()}>{tx('通点气')}</Action> : null}
        {!lens.open && <Action icon={Flask} onClick={()=>lab.toggle('reactions')}>{tx('换个反应')}</Action>}
      </WorldTitle>
      {lens.open ? <Transport label={tx('微观回放')} value={lens.progress} playing={lens.playing}
        onPlay={()=>lab.playFilm()} playLabel={tx(lens.playing ? '暂停回放' : '播放回放')} onChange={v=>lab.seek(v)}
        start={tx('之前')} end={tx('之后')} note={tx('粒子的大小、数量和快慢都是示意')} /> : <>
        {!open && !size.clean && <BottleButtons frame={frame} pour={()=>lab.tip()}/>}
        {!open && !size.clean && (lab.B ? <div className="bl-pair" data-experience-overlay="true">
          <Tabs label={tx('切换烧杯')} value={cup} onChange={id=>lab.select(id as 'A'|'B')} tabs={(['A','B'] as const).map(id=>({
            id,label:tx(id==='A' ? '现在这杯' : '留的样')+' · '+reading(reaction(lab.reactionId,lab[id]!.log.length,lab[id]!.stock))[1]}))}/>
        </div> : r.doses > 0 && <button className="bl-reading" data-experience-overlay="true" type="button" style={position}
          aria-label={name+' '+value+', '+tx('怎么回事')} onClick={()=>lab.toggle('facts')}><small>{name}</small><strong>{value}</strong></button>)}
        {!open && !lab.busy && r.doses>0 && <Pin label={tx('放大看看')} x={c.focus.x+Math.min(55,.16*c.width)} y={c.focus.y} onClick={()=>lab.zoom(true)}/>}
        <Tools>
          <Tool label={tx('怎么回事')} icon={Info} pressed={open==='facts'} onClick={()=>lab.toggle('facts')}/>
          {!lab.frozen && r.doses>0 && <Tool label={tx('退一步')} icon={ArrowUUpLeft} onClick={()=>lab.undo()}/>}
          <Tool label={tx('重来')} icon={ArrowCounterClockwise} onClick={()=>lab.reset()}/>
        </Tools>
      </>}
      {open && <div ref={ref} className="bl-panels" key={open} data-tab={open}>
        <Card title={tx(pick ? '另外八种反应' : '怎么回事')} closeLabel={tx('关闭')} onClose={()=>lab.toggle(null)}>
          {pick ? <><Picker choose={choose} current={r.id}/><Action icon={ArrowLeft} onClick={leave}>{tx('回到下雪那杯')}</Action></> : <Facts lab={lab}/>}
        </Card>
      </div>}
      <StepBar world="beaker-lab" label={tx('另外八种反应')} chapters={chapters} steps={steps} now={r.id}
        shown={lab.shown && !lab.frozen && !lens.open}/>
    </div>
  </WorldStage>
}
