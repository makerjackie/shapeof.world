import type { KeyboardEvent } from 'react'
import { carPose, driveAt, landmarks, rampY, run, distance } from '../campus/drive'
import { Choice, Group, Rows, Scale, See, type UI } from './common'
import { focusItem } from '../selection'

const gradeLine=Array.from({length:81},(_,i)=>{
  const m=i*.5
  return (i?'L':'M')+(17+4.95*m).toFixed(2)+' '+(13-7.9*rampY(m)).toFixed(2)
}).join(' ')

export function DriveLab({j,l:{t}}:UI){
  const {s,y,pitch}=carPose(j.drive)
  const route=j.activeFocus==='lane'
  const start=()=>{
    if(j.progress>=.999)j.seek(0)
    if(j.detached)j.changeView()
    j.paused=false;j.playing=true;j.touch()
  }
  const brake=()=>{
    if(j.step==='drive'&&j.playing&&!j.saved){j.playing=false;j.touch()}
  }
  const key=(e:KeyboardEvent<HTMLButtonElement>,pressed:boolean)=>{
    if(e.key!==' '&&e.key!=='Enter')return
    e.preventDefault()
    if(!e.repeat)(pressed?start:brake)()
  }
  const seek=(t:number)=>{j.seek(t);j.changeView()}
  const x=Math.max(0,Math.min(run,s-5.6))
  return <>
    <Group>
      <Choice pressed={!route} onClick={()=>j.seeLane(false)}>{t('驾驶座','Driver')}</Choice>
      <Choice pressed={route} onClick={()=>j.seeLane(true)}>{t('俯看路线','Route view')}</Choice>
    </Group>
    <Group>
      <button className="nh-choice nh-pedal" type="button" aria-pressed={j.playing&&!j.paused}
        onPointerDown={e=>{if(e.isPrimary&&e.button===0){e.currentTarget.setPointerCapture(e.pointerId);start()}}}
        onPointerUp={brake} onPointerCancel={brake} onLostPointerCapture={brake}
        onKeyDown={e=>key(e,true)} onKeyUp={e=>key(e,false)} onBlur={brake}
        onContextMenu={e=>e.preventDefault()}>{t('按住前进，松开暂停','Hold to drive')}</button>
      <Choice onClick={()=>j.play()}>{j.playing&&!j.paused?t('暂停','Pause'):t('自动行驶','Auto drive')}</Choice>
    </Group>
    <Scale label={t('平面行程','Plan distance')} value={s} max={distance} step={.05} display={s.toFixed(1)+' m'} change={m=>seek(driveAt(m))}/>
    <svg className="nh-grade" viewBox="0 0 270 72" aria-label={t('坡道纵剖面，竖向放大','Ramp profile, height exaggerated')} role="img">
      <path d="M6 13 H17 M210 54.08 H240" stroke="currentColor" opacity=".45" fill="none"/>
      <path d={gradeLine+' H240 V68 H17 Z'} fill="#acbaba" opacity=".10"/>
      <path d={gradeLine} fill="none" stroke="#cad6df" strokeWidth="1.8"/>
      <circle cx={17+4.95*x} cy={13-7.9*rampY(x)} r="3.9" fill="#ffcc85"/>
      <text x="10" y="36">±0</text>
      <text x="210" y="38">−5.2 m</text>
      <text x="248" y="59">B1</text>
    </svg>
    <Rows rows={[[t('车身中心标高','Axle midpoint'),y.toFixed(2)+' m'],[t('两轴间坡度','Grade at axles'),(Math.tan(pitch)*100).toFixed(1)+'%']]}/>
    <Group label={t('停在这里','Stop at')}>
      {Object.values(landmarks).map((p,i)=><Choice key={p} onClick={()=>seek(p)}>
        {[t('坡顶','Top'),t('坡中','Ramp'),t('截水沟','Trench'),t('车道','Aisle'),t('充电位','EV bay')][i]}
      </Choice>)}
    </Group>
    <p>{t('车辆沿固定路线转向。坡道长 39 米，两端各用 4 米缓缓变坡，减少底盘碰到折角的机会。剖面只画坡道，竖向放大。','Steering follows a fixed line. Each end of the 39 m ramp changes slope gradually over 4 m for ground clearance. Only the ramp is plotted, with height exaggerated.')}</p>
    <See label={t('看看截水沟下面','Below the trench')} click={()=>focusItem(j,'sump')}/>
    <See label={t('抬头看车库的管线','Explore the ceiling')} click={()=>j.enter('ceiling')}/>
  </>
}
