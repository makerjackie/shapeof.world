import { ArrowCounterClockwise, ArrowLeft, ArrowUUpLeft, CaretRight, Drop, Eye, Flask, Gauge, Info,
  MagnifyingGlassPlus, Palette, Pause, Play, Scales, Snowflake, Wind } from '@phosphor-icons/react'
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
import { Scene } from './Scene'
import { usePanel } from './usePanel'

type Pick = { choose: (id:ReactionId) => void }
type Props = Pick & { controls: ExperienceControls; lab: Reactor; leave: () => void }

export function Picker({ choose, current }: Pick & { current?: ReactionId }) {
  const tx = useExperienceI18n()
  return <div className="bl-choices">
    {ids.map(id => {
      const page = book[id]
      return <button key={id} type="button" className="bl-choice-rx" data-rx={id}
        style={{ '--bl-tint':page.color } as CSSProperties}
        aria-pressed={id===current} onClick={() => choose(id)}>
        <i aria-hidden="true"/><span>{tx(page.label)}<small>{mixture(id)}</small></span>
      </button>
    })}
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

const mmol = (n:number) => n.toFixed(3) + ' mmol'
const ions: Record<string,string> = {
  Ca:'Ca²⁺', OH:'OH⁻', CO2:'CO₂', CaCO3:'CaCO₃', HCO3:'HCO₃⁻', FeMetal:'Fe', Fe2:'Fe²⁺', Fe3:'Fe³⁺',
  Cl:'Cl⁻', Ag:'Ag⁺', NO3:'NO₃⁻', Na:'Na⁺', AgCl:'AgCl', Cu:'Cu²⁺', CuOH2:'Cu(OH)₂', CuMetal:'Cu',
  SO4:'SO₄²⁻', H3O:'H₃O⁺', MnO2:'MnO₂', O2:'O₂', FeOH3:'Fe(OH)₃', H2O2:'H₂O₂',
}
function DoseCurve({ lab, mini=false }: { lab:Reactor; mini?:boolean }) {
  const tx = useExperienceI18n()
  const r = lab.reading
  const data = Array.from({length:25},(_,i)=>amount(reaction(r.id,i,r.stock)))
  const max = r.ph == null ? Math.max(...data) : 14
  const x = (n:number)=> 11+n*11
  const y = (v:number)=> 74-63*v/max
  const path = data.map((v,i)=> x(i)+','+y(v)).join(' ')
  const other = lab.frozen ? lab.A : lab.B
  const overlay = other && other.stock===r.stock ? reaction(r.id,other.log.length,other.stock) : null
  return <div className="bl-plot">
    <div className="bl-field"><span>{tx(r.ph != null ? '酸碱度' : '理论产量')}</span><b>{reading(r)}</b></div>
    <svg viewBox="0 0 286 97" aria-hidden="true">
      <path d="M11 11H275 M11 42.5H275 M11 74H275" stroke="#b2dce331" fill="none"/>
      <polyline points={path} fill="none" stroke="#93c7d080" strokeWidth="1.6" strokeDasharray="3 4"/>
      <polyline points={path.split(' ').slice(0,r.doses+1).join(' ')} fill="none" stroke={book[r.id].color} strokeWidth="2.4"/>
      <path d={'M'+x(r.doses)+' 74V'+y(amount(r))} stroke="#d2f0e7" strokeDasharray="2 2"/>
      {overlay && <circle cx={x(overlay.doses)} cy={y(amount(overlay))} r="6" fill="#10263d" stroke="#fed296" strokeWidth="1.7"/>}
      <circle cx={x(r.doses)} cy={y(amount(r))} r="4.3" fill="#edfdf6"/>
      {[0,4,8,12,16,20,24].map(n=><text key={n} x={x(n)} y="91" textAnchor="middle" fontSize="11" fill="#abcbd9">{n}</text>)}
    </svg>
    {!lab.frozen && !mini && <Slider label={tx('累计加入份数')} min={0} max={24} step={1} value={r.doses}
      readout={r.doses+' / 24'} onChange={value => lab.amount(value)} />}
  </div>
}

function Facts({ lab, frame }: { lab:Reactor; frame:LabFrame }) {
  const tx = useExperienceI18n()
  const r = lab.reading, page = book[r.id]
  const [view, show] = useState('ions')
  const ionic = view === 'ions' || r.id === 'oxygen'
  return <>
    {r.id !== 'oxygen' && <Tabs label={tx('方程式')} value={view} onChange={show}
      tabs={[{id:'ions',label:tx('净离子式')},{id:'full',label:tx('化学方程式')}]}/>}
    <div className="bl-reaction-equation" aria-live="polite">
      <span data-current={!r.secondary}>{ionic ? page.equation : page.molecular}</span>
      {r.id==='lime' && <span data-current={!!r.secondary}>{ionic ? clearing : 'CaCO₃ + CO₂ + H₂O → Ca(HCO₃)₂(aq)'}</span>}
    </div>
    <DoseCurve lab={lab}/>
    <small>{tx('每份 0.010 mmol。拖滑杆回看。')}</small>
    {r.id==='iron' && r.stock===12 && <small>{tx('24 份后仍有铁离子，可调低起始量。')}</small>}
    <div className="bl-field"><span>{page.add} · {tx('累计加入')} × {r.doses}</span><b>{mmol(r.doses*.01)}</b></div>
    {r.id!=='oxygen' && <>
      <div className="bl-field"><span>{page.start} · {tx('起始量')}</span><b>{mmol(r.stock*.01)}</b></div>
      {!lab.frozen && <Tabs label={tx('改变起始量')} value={String(r.stock)} onChange={s=>lab.amount(r.doses,Number(s))}
        tabs={[4,8,12].map(n=>({id:String(n),label:mmol(n*.01)}))}/>}
      <div className="bl-field"><span>{tx('起始物剩余')}</span><b>{mmol(r.left)}</b></div>
      <div className="bl-field"><span>{tx('加入物过量')}</span><b>{mmol(r.excess)}</b></div>
    </>}
    {r.id==='neutral' && !lab.frozen && <Action icon={Eye} onClick={()=>{ lab.A.dye=!lab.A.dye; lab.notify() }}>
      {tx(lab.A.dye ? '隐藏指示剂' : '显示指示剂')} · BTB</Action>}
    {(r.id==='oxygen' || r.id==='chalk') && <>
      <div className="bl-field"><span>{tx('杯内气体')}</span><b>{mmol(frame.active.gas)}</b></div>
      <div className="bl-field"><span>{tx('已逸出')}</span><b>{mmol(frame.active.escaped)}</b></div>
    </>}
    <small>{tx(page.details)}</small>
    {r.ph==null && <small>{tx('计量上限，未求平衡或速率。')}</small>}
    <details><summary>{tx('物种清单（不含水）')}</summary>
      {Object.entries(r.particles).map(([k,v])=>ions[k] && <div className="bl-field" key={k}><span>{ions[k]}</span>
        <b>{v>0 && v<.0005 ? v.toExponential(2)+' mmol' : mmol(v)}</b></div>)}
    </details>
  </>
}
function Readout({ lab,frame }: {lab:Reactor;frame:LabFrame}) {
  const tx = useExperienceI18n()
  if (lab.B && frame.cups.length===1) return <div className="bl-swap" data-experience-overlay="true" style={{top:frame.active.bottom+4}}>
    <Tabs label={tx('切换烧杯')} value={lab.state.cup} onChange={id=>lab.select(id as 'A'|'B')}
      tabs={(['A','B'] as const).map(id=>({id,label:id+' · '+reading(reaction(lab.reactionId,lab[id]!.log.length,lab[id]!.stock))}))}/>
  </div>
  return <>{frame.cups.map(c => <button key={c.id} className="bl-sample" data-experience-overlay="true"
    type="button" style={{ left:c.cx,top:c.bottom+3 }} aria-label={(lab.B ? c.id+' · ' : '')+tx('方程与计量')}
    onClick={()=>{if (lab.state.cup!==c.id) lab.select(c.id);lab.toggle('facts')}}>
    {lab.B && <small>{c.id} · {tx(c.frozen ? '留样' : '当前')}　</small>}
    {reading(c.reaction!)} <CaretRight size={13} aria-hidden="true"/>
  </button>)}</>
}

export function Atlas({ lab, controls, choose, leave }:Props) {
  const tx = useExperienceI18n(), {locale}=useI18n()
  const [,redraw]=useReducer(n=>n+1,0)
  const update=useCallback(()=>redraw(),[])
  const [size,setSize]=useState<Viewport>({width:1280,height:800,quality:'high',clean:false,dpr:1,locale})
  const {lens,paused,slow,cup}=lab.state
  const r=lab.reading, page=book[r.id], frame=lab.frame(size), c=frame.active
  const text = r.id==='neutral' && !lab.current.dye ?
    tx(r.ph! < 7 ? '酸性' : r.ph! > 7 ? '碱性' : '中性') + ' · pH ' + r.ph!.toFixed(2) : tx(story(r))
  const packed=useShareableState({state:lab.share(),summary:tx(page.title)+' · '+reading(r),question:tx(page.stages[0])})
  useReactionAddress(lab,packed)
  const chapters = [
    { id:'solid',label:tx('沉淀'),icon:Snowflake },
    { id:'change',label:tx('中和与置换'),icon:Palette },
    { id:'gas',label:tx('放气'),icon:Wind },
  ] as const
  const steps: Step<Family>[] = ids.map(id=>({
    id,chapter:book[id].family,title:tx(book[id].title),enter:()=>choose(id),
    show:()=>{ if (lab.panel) lab.toggle(null); if (!lab.busy || paused) lab.show() },
    seconds:lab.busy ? 13 : 6,
  }))
  const open = lab.panel, pick = open==='reactions'
  const ref = usePanel(open)
  const toggle = () => lab.toggle('reactions')
  const label = r.id==='lime' ? r.doses>=r.stock ? '继续通气' : '通入二氧化碳' : '加一份'
  const pin = !open && !lens.open && !lab.busy && r.doses>0
  const eq = r.secondary ? clearing : page.equation
  return <WorldStage id="beaker-lab" label={tx('烧杯里下雪了')} controls={controls} shade="none">
    <div className="bl-lab bl-atlas" data-state={r.id} data-n={r.doses} data-stock={r.stock}
      data-panel={open ?? undefined} data-micro={lens.open || undefined} data-busy={lab.busy || undefined}
      data-cup={cup} data-paused={paused || undefined} data-slow={slow || undefined}
      data-dye={lab.current.dye} data-lang={locale} data-paired={lab.B ? frame.cups.length : undefined}>
      <Scene lab={lab} locale={locale} label={tx(lens.open ? '微观粒子，点选或拖动回放' : '点按加料，拖动选位，划水轻搅')}
        onUpdate={update} onSize={setSize}/>
      <WorldTitle key={r.id+String(lens.open)} title={tx(page.title)}
        text={lens.open ? eq : lab.frozen ? tx('留样已冻结。切回 A 杯继续。') : text}
        more={!lens.open && <><div className="bl-dose" aria-live="polite">
          {lab.B && <b>{cup} · </b>}{mixture(r.id)}
          <span>{r.doses} / 24</span>{r.ph==null && <span>{tx('计量示意')}</span>}
          {paused && <span>{tx('已暂停')}</span>}{slow && <span>0.25×</span>}
        </div>
        {r.doses>0 && !open && size.width>=980 && size.height>=660 && size.width>size.height &&
          <button type="button" className="bl-mini" aria-label={tx('打开读数曲线')} onClick={()=>lab.toggle('facts')}>
            <DoseCurve lab={lab} mini/>
          </button>}
        </>}>
        {lens.open ? <Action icon={ArrowLeft} outline onClick={()=>lab.zoom(false)}>{tx('回到烧杯')}</Action> :
          lab.frozen ? <Action icon={ArrowLeft} outline onClick={()=>lab.select('A')}>{tx('切回 A 杯')}</Action> :
          (lab.demonstrating || lab.busy && paused) ? <Action outline icon={paused ? Play : Pause} onClick={()=>lab.pause()}>{tx(paused ? '继续' : '暂停')}</Action> :
          r.doses===24 ? <Action outline icon={ArrowCounterClockwise} onClick={()=>lab.reset()}>{tx('复位')}</Action> :
          <Action outline icon={r.id==='lime' ? Wind : Drop} onClick={()=>lab.drop()}>{tx(label)}</Action>}
        {!lens.open && <Action icon={Flask} onClick={toggle}>{tx('换个反应')}</Action>}
      </WorldTitle>
      {lens.open ? <Transport label={tx('微观回放')} value={lens.progress} playing={lens.playing}
        onPlay={()=>lab.playFilm()} playLabel={tx(lens.playing ? '暂停回放' : '播放回放')} onChange={v=>lab.seek(v)}
        start={tx('之前')} end={tx('之后')} note={tx('整杯已暂停 · 粒子数量、尺度和速度为示意')} /> : <>
        {!open && !size.clean && <Readout lab={lab} frame={frame}/>}
        {pin && <Pin label={tx('回看粒子变化')} x={c.focus.x+Math.min(55,.16*c.width)} y={c.focus.y} onClick={()=>lab.zoom(true)}/>}
        <Tools>
          <Tool label={tx('回原实验台')} icon={ArrowLeft} onClick={leave}/>
          <Tool label={tx(paused ? '继续' : '暂停')} icon={paused ? Play : Pause} onClick={()=>lab.pause()}/>
          <Tool label={tx(slow ? '恢复原速' : '四分之一速')} icon={Gauge} pressed={slow} onClick={()=>{lab.state.slow=!slow;lab.notify()}}/>
          <Tool label={tx(lab.B ? '收起留样' : '留样对比')} icon={Scales} pressed={!!lab.B} onClick={()=>lab.snapshot()}/>
          <Tool label={tx('方程与计量')} icon={Info} pressed={open==='facts'} onClick={()=>lab.toggle('facts')}/>
          {!lab.frozen && <Tool label={tx('撤销上次操作')} icon={ArrowUUpLeft} onClick={()=>lab.undo()}/>}
          <Tool label={tx('复位')} icon={ArrowCounterClockwise} onClick={()=>lab.reset()}/>
        </Tools>
      </>}
      {open && <div ref={ref} className="bl-panels" key={open} data-tab={open}>
        <Card title={tx(pick ? '常见反应' : '方程与计量')} kicker={pick ? '01 — 08' : cup+' · '+c.volume+' mL'}
          closeLabel={tx('关闭')} onClose={()=>lab.toggle(null)}>
          {pick ? <><Picker choose={choose} current={r.id}/><Action icon={ArrowLeft} onClick={leave}>{tx('回原实验台')}</Action></>
            : <><Facts lab={lab} frame={frame}/>
              <div className="bl-actions">
                {r.doses>0 && <Action icon={MagnifyingGlassPlus} onClick={()=>lab.zoom(true)}>{tx('回看粒子变化')}</Action>}
                <Action icon={Scales} onClick={()=>lab.snapshot()}>{tx(lab.B ? '收起留样' : '留样对比')}</Action>
              </div></>}
        </Card>
      </div>}
      <StepBar world="beaker-lab" label={tx('常见反应')} chapters={chapters} steps={steps} now={r.id}
        shown={lab.shown && !lab.frozen && !lens.open}/>
    </div>
  </WorldStage>
}
