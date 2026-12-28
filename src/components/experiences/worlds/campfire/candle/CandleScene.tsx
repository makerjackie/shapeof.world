import { useEffect, useRef, useState, type RefObject } from 'react'
import { ArrowCounterClockwise, Pause, Play } from '@phosphor-icons/react'
import { Action, Tool, Tools, WorldTitle } from '~/components/experiences/world-kit'
import { useShareableState } from '~/components/experiences/useShareableState'
import { useExperienceI18n } from '~/i18n/experience'
import { useWorldReducedMotion } from '~/lib/world-motion'
import type { CandleStep, Stop } from '../journey'
import { CandleStage } from './CandleStage'
import { CANDLE_REGIONS, FRAME, type CandleRegion } from './model'
import { useCandleSound } from './useCandleSound'

/** An aside: one candle, its three layers, and the same flame without weight. */
export default function CandleScene({ step, select, startPaused, audioGesture }: {
  audioGesture: RefObject<boolean>
  step: CandleStep; select(step: Stop): void; startPaused: boolean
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
  const data = CANDLE_REGIONS.find(r => r.id === region)!
  const title = micro ? '没有上下，烛火变成蓝色圆顶' : data.title
  useShareableState({ state: { at: step, hold: paused }, summary: tx(title) })
  const stage = useRef<HTMLDivElement>(null)
  const [size,setSize] = useState({ w: 0, h: 0 })
  useEffect(() => {
    const observer = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }))
    observer.observe(stage.current!)
    return () => observer.disconnect()
  },[])
  const project = (x: number, y: number) => ({ x: size.w/2+x/FRAME.scale*size.h, y: size.h/2-(y-FRAME.offset)/FRAME.scale*size.h })
  const gap = Math.max(44,.45/FRAME.scale*size.h)
  const origin = Math.max(0,Math.min(size.h-2*gap-40,project(0,.74).y-gap-20))
  const labels = CANDLE_REGIONS.slice(1).sort((a,b) => b.y-a.y).map((r,index) => ({
    ...r, point: project(r.x,r.y), y: origin+index*gap, x: Math.min(size.w-98,size.w/2+Math.max(60,.11*size.h)),
  }))
  return <div className="cf-world cf-candle" data-ready={ready} data-microgravity={micro}>
    <WorldTitle key={step} title={tx(title)}
      text={tx(micro ? '热气不再往上走，空气只能慢慢渗进来。按 NASA 在太空里做的实验画成。' : data.body)}>
      <Action outline onClick={() => select(micro ? 'whole' : 'micro')}>{tx(micro ? '回到地球' : '拿掉重力')}</Action>
      <Action onClick={() => select('watch')}>{tx('回到火边')}</Action>
    </WorldTitle>
    <div className="cf-candle-stage" ref={stage}>
      <CandleStage gravity={micro ? 0 : 1} peel={!micro && region !== 'whole' ? 1 : 0} focus={data.focus}
        transport={region === 'core' || region === 'outer' || micro} paused={paused}
        label={tx('烛火光学示意：点选焰心、内焰和外焰')} onReady={() => setReady(true)} onError={() => setFailed(true)}/>
      {!micro && ready && size.h >= 128 && <div className="cf-candle-pins">
        <svg aria-hidden="true">{labels.map(({ id, point, x, y }) =>
          <path key={id} d={`M${point.x} ${point.y} L${x} ${y+20}`}/>)}</svg>
        {labels.map(({ id, label, x, y }) =>
          <button key={id} type="button" style={{ left: x, top: y }} aria-pressed={region === id} onClick={() => select(id)}>{tx(label)}</button>)}
      </div>}
      {failed && <p className="cf-candle-error">{tx('当前设备无法绘制烛火，仍可阅读各层说明。')}</p>}
    </div>
    <Tools>
      <Tool icon={paused ? Play : Pause} label={tx(paused ? '播放烛火' : '暂停烛火')} onClick={() => setPaused(!paused)}/>
      <Tool icon={ArrowCounterClockwise} label={tx('重来')} onClick={() => { setPaused(calm); select('whole') }}/>
    </Tools>
    <p className="cf-candle-reference">{tx('示意图，不是计算结果')} · <a target="_blank" rel="noreferrer"
      href={micro ? 'https://www.nasa.gov/image-article/candle-flame-1g-vs-microgravity/' : 'https://tsapps.nist.gov/publication/get_pdf.cfm?pub_id=101159'}>{micro ? 'NASA' : 'NIST'} ↗</a></p>
  </div>
}
