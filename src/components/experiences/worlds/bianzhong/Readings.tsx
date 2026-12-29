import { useExperienceI18n } from '~/i18n/experience'
import { HZ, SIDE, START_CENTS, STRIKES, filedPair, roundPair, type Strike } from './model'
import { mark, type Turn } from './performance'
import { partials } from './sound'

function tail(mode: Strike, round: number, centre: number) {
  const [,loss] = partials(mode,HZ,round)[mode===SIDE ? 1 : 0]
  const hz = roundPair(HZ,round)[mode]
  const length = Math.min(270,66/loss)
  let path = ''
  for (let i=0;i<=Math.ceil(length*2);i++) {
    const x = i*.5
    const amp = 11*(Math.exp(-x*loss/22)-.045)
    const y = centre+Math.sin(x*.00285*hz)*amp
    path += `${i ? 'L':'M'}${x} ${y.toFixed(1)}`
  }
  return path
}

export function Ringing({turn}: {turn: Turn}) {
  const tx = useExperienceI18n()
  const {round, struck} = turn
  return <div className="bianzhong-decay">
    <svg viewBox="0 0 278 55" aria-hidden="true">
      {STRIKES.map(mode=><path key={mode}
        d={tail(mode,round,27+(mode===SIDE ? 13:-13)*(1-round))}
        opacity={!struck || mode===struck ? 1 : .57}/>)}
    </svg>
    <span>{tx('余音长短示意')}</span>
  </div>
}

export function Tuning({cents}: {cents: number}) {
  const tx = useExperienceI18n()
  const y = 36-cents*28/START_CENTS
  return <div className="bianzhong-tuning" data-tuned={cents===0}>
    <svg viewBox="0 0 282 55" aria-hidden="true">
      {cents<0 ? <path d="M1 36 H119 L132 41 M155 33 L161 36 H281" opacity=".64"/> :
        <path d="M1 36 H281" opacity={cents===0 ? 1 : .6}/>}
      <path d={`M1 ${y} H138`} className="bianzhong-current"/>
      <circle cx="139" cy={y} r="3.5"/>
    </svg>
    <div>
      <span>{tx('模拟')} {filedPair(cents).face.toFixed(1)} {tx('赫兹')}</span>
      <span>{tx('目标')} {HZ.face} {tx('赫兹')}</span>
    </div>
  </div>
}

export function First({turn,reduced}: {turn: Turn; reduced: boolean}) {
  const tx = useExperienceI18n()
  const {act,heard,struck} = turn
  if (act==='see') return <div className="bianzhong-rate">{reduced
    ? tx('振幅放大示意，定格在起伏最大时') : tx('振动放慢 1000 倍，振幅放大示意')}</div>
  const names = {face:tx('正中'),side:tx('旁边')}
  return struck && <div className="bianzhong-pitches" aria-live="polite">
    {STRIKES.map(mode=>(heard & mark(mode))!==0 && (
      <span key={mode} data-place={mode} data-lit={struck===mode}>{names[mode]} <b>{HZ[mode]}</b> {tx('赫兹')}</span>
    ))}
  </div>
}

