import { useEffect, useRef, useState, type RefObject } from 'react'
import { Pause, Play } from '@phosphor-icons/react'
import { useExperienceI18n } from '~/i18n/experience'
import { CANDLE_REGIONS, FRAME, type CandleRegion } from './model'
import { useCandleSound } from './useCandleSound'
import { CandleStage } from './CandleStage'
import { WorldTitle } from '~/components/experiences/world-ui'
import type { CandleStep } from '../journey'
import { useWorldReducedMotion } from '~/lib/world-motion'
import { useShareableState } from '~/components/experiences/useShareableState'

export default function CandleScene({ step, select, startPaused, onPause, audioGesture }: {
  audioGesture: RefObject<boolean>
  step: CandleStep; select(step: CandleStep): void; startPaused: boolean; onPause(paused: boolean): void
}) {
  const tx = useExperienceI18n()
  const micro = step === 'micro'
  const region: CandleRegion = micro ? 'whole' : step
  const calm = useWorldReducedMotion()
  const [paused,setPaused] = useState(startPaused || calm)
  useEffect(() => { if (calm) setPaused(true) },[calm])
  const [ready,setReady] = useState(false)
  const [failed,setFailed] = useState(false)
  useCandleSound(step,paused || !ready,audioGesture)
  useShareableState({ state: { at:step, hold:paused }, summary: tx(micro ? '微重力下的烛火' : '烛火的各层') })
  const stage=useRef<HTMLDivElement>(null),[size,setSize]=useState({w:0,h:0})
  const data=CANDLE_REGIONS.find(r=>r.id===region)!
  const pins=[...CANDLE_REGIONS.slice(1)].sort((a,b)=>b.y-a.y)
  useEffect(()=>{const ro=new ResizeObserver(([e])=>setSize({w:e.contentRect.width,h:e.contentRect.height}));ro.observe(stage.current!);return()=>ro.disconnect()},[])
  const project=(x:number,y:number)=>({x:size.w/2+x/FRAME.scale*size.h,y:size.h/2-(y-FRAME.offset)/FRAME.scale*size.h})
  const gap = Math.max(44, .45 / FRAME.scale * size.h)
  const origin = Math.max(0, Math.min(size.h - 2*gap - 40, project(0,.74).y - gap - 20))
  const labels = pins.map((r,index) => ({
    ...r, point:project(r.x,r.y), y:origin + index*gap,
    x:Math.min(size.w - 98, size.w/2 + Math.max(60,.11*size.h)),
  }))
  return <div className="cf-world cf-candle" data-ready={ready} data-microgravity={micro}>
    <WorldTitle title={tx('蜡烛')} text={tx(micro ? '示意，依据 NASA 实验观察' : '层流烛火，放大观察')} />
    <div className="cf-candle-stage" ref={stage}><CandleStage gravity={micro?0:1} peel={!micro&&region!=='whole'?1:0} focus={data.focus} transport={region==='core'||region==='outer'||micro} paused={paused} label={tx('烛火光学示意：点选焰心、内焰和外焰')} onReady={()=>setReady(true)} onError={()=>setFailed(true)}/>
      {!micro && ready && region !== 'whole' && size.h >= 128 &&
        <div className="cf-candle-pins">
          <svg aria-hidden="true">{labels.map(({ id, point, x, y }) =>
            <path key={id} d={`M${point.x} ${point.y} L${x} ${y+20}`}/>)}</svg>
          {labels.map(({ id, label, x, y }) =>
            <button key={id} style={{ left:x, top:y }} aria-pressed={region===id}
              onClick={() => select(id)}>{tx(label)}</button>)}
        </div>}
      {failed&&<p className="cf-candle-error">{tx('当前设备无法绘制烛火，仍可阅读各层说明。')}</p>}
    </div>
    <aside className="cf-candle-copy" data-experience-overlay="true">
      <nav className="cf-candle-tabs" aria-label={tx('烛火的各层')}>{CANDLE_REGIONS.map(r=><button key={r.id} aria-pressed={!micro&&region===r.id} onClick={()=>select(r.id)}>{tx(r.label)}</button>)}</nav>
      <h2>{tx(micro?'没有浮力，烛火变成蓝色圆顶':data.title)}</h2>
      <p>{tx(micro?'静止空气中的微重力烛火主要靠分子扩散补氧。这里依据实验做示意；篝火模型未算这种扩散。':data.body)}</p>
      <p className="cf-candle-fact">{tx(micro?'微重力形态是示意，不是篝火模型的计算结果':data.fact)}</p>
      {region!=='whole'&&!micro&&<small>{tx('冷热关系是定性解释，不提供模拟温度读数。')}</small>}
      <div className="cf-candle-actions"><button aria-pressed={micro} onClick={()=>{select(micro ? 'whole' : 'micro')}}>{tx(micro?'回到地球':'看微重力')}</button><button aria-label={tx(paused?'播放烛火':'暂停烛火')} onClick={()=>{setPaused(!paused);onPause(!paused)}}>{paused?<Play size={17}/>:<Pause size={17}/>}</button></div>
      {micro?<a href="https://www.nasa.gov/image-article/candle-flame-1g-vs-microgravity/" target="_blank" rel="noreferrer">{tx('NASA：查看真实实验图')} ↗</a>:<details><summary>{tx('蜡消失后，去了哪里？')}</summary><p>{tx('碳、氢与氧重组为二氧化碳和水。这里举甲烷的例子，蜡分子更复杂：')}</p><p className="cf-candle-equation">CH₄ + 2 O₂ → CO₂ + 2 H₂O</p><p>{tx('原子账本：碳 1=1，氢 4=4，氧 4=4。')}</p><p>{tx('断键需要能量，成键释放能量。整个燃烧反应释放得更多，能量差成为热。')}</p><p>{tx('高温下H、O、OH参与反应接力；传播、分支和终止决定燃烧能否继续。')}</p></details>}
      <small className="cf-candle-legend">{tx(micro ? '示意，依据 NASA 实验观察' : '烛火光学示意')} · {tx('气流声为音效')}</small>
    </aside>
    <p className="cf-candle-reference">{tx('文献蜡烛：77±9 W · 高42±1 mm，非本画面实测。')} <a href="https://tsapps.nist.gov/publication/get_pdf.cfm?pub_id=101159" target="_blank" rel="noreferrer">NIST ↗</a></p>
  </div>
}
