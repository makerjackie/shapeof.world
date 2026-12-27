import type { ReactNode } from 'react'
import { ArrowCounterClockwise, ArrowUUpLeft, Crosshair, SpeakerHigh, SpeakerSlash } from '@phosphor-icons/react'
import { Action, Tool, Tools, Transport, WorldTitle } from '~/components/experiences/world-kit'
import { gardenAt, gardenRetention, spots, trialSpeed, type Spot, type Surface } from '../garden-replay'
import { bayDepth, CREST_MM, STORM_SECONDS, streetDepth, SUMP_L } from '../model'
import { Choice, Group, pct, seconds, type UI, type Words } from './common'

const surfaceName = (soil: Surface, {t}: Words) => soil ? t('透水','Porous') : t('低渗','Dense')

export function trialSummary({j, l}: UI) {
  const {t} = l
  return surfaceName(j.trial!.soil, l) + ' · ' + seconds(j.d.rain.duration)
    + t(' 坡底积水 ', ' at ramp foot ') + bayDepth(j.d.rain).toFixed(1) + ' mm'
}

function labels(spot: Spot, {t}: Words) {
  if (spot === 'site') return {
    title:t('园地能留住多少雨？', 'How much stays in the soil?'),
    text:t('两处各自汇水。点选一种园地，看留在土里的雨怎样改变路面积水。',
      'Separate catchments, same rain. Try a different soil and watch the road.'),
    level:t('路面积水','Road depth'), flow:t('漫过坡顶','Over crest'),
  }
  if (spot === 'ramp') return {
    title:t('车库会进水吗？', 'Will the ramp flood?'),
    text:t('两处各自汇水。小区路面积水超过 ' + CREST_MM + ' mm，才会越过坡顶，和坡道上的雨汇合。',
      'Separate catchments, same rain. Above ' + CREST_MM + ' mm, road water joins the rain on the ramp.'),
    level:t('坡底积水','Ramp depth'), flow:t('流入坡道','Ramp inflow'),
  }
  return {
    title:t('双泵跟得上吗？', 'Can the pumps keep up?'),
    text:t('集水坑到 53% 开泵，超过 75% 加开一台。退到 14% 时停泵。',
      'One pump starts at 53% full. A second helps above 75%. Both stop at 14%.'),
    level:t('集水坑','Sump full'), flow:t('泵排量','Pumped'),
  }
}

function Comparison({j,l}: UI) {
  const {spot,soil} = j.trial!
  const {t} = l
  const {level,flow} = labels(spot,l)
  const names = {site:t('小区','Site'), ramp:t('坡道','Ramp'), sump:t('集水坑','Sump')}
  return <div className="nh-rain-table">
    <Group label={t('观察位置','Viewpoint')}>
      {spots.map(k=><Choice key={k} pressed={spot===k} onClick={()=>j.setTrial({spot:k})}>{names[k]}</Choice>)}
    </Group>
    <div className="nh-rain-head" aria-hidden="true">
      <span>{t('园地留雨','Rain held')}</span><span>{level}</span><span>{flow}</span>
    </div>
    <div role="group" aria-label={t('只换园地渗透性。百分比表示园地留住的本地降雨。','Change garden permeability. Percentages show the share of rain held on the garden.')}>
      {([0,1] as const).map(k=>{
        const sample=gardenAt(k,j.d.rain.duration)
        const depth=spot==='site'?streetDepth(sample.rain):bayDepth(sample.rain)
        const reading=spot==='sump'?pct(sample.rain.sump/SUMP_L):depth.toFixed(1)+' mm'
        const rate=spot==='site'?sample.overLps:spot==='ramp'?sample.rampLps:sample.pumpLps
        return <Choice key={k} pressed={soil===k} onClick={()=>j.setTrial({soil:k})}>
          <span>{surfaceName(k,l)} <b>{gardenRetention(k)}%</b></span>
          <span><span className="nh-voice">{level} </span>{reading}</span>
          <span><span className="nh-voice">{flow} </span>{rate.toFixed(1)} L/s</span>
        </Choice>
      })}
    </div>
  </div>
}

export function GardenReplay({j, l, links, toggleSound}: UI & { links:ReactNode; toggleSound:()=>void }) {
  const {t} = l
  const {title,text} = labels(j.trial!.spot,l)
  const elapsed = j.d.rain.duration
  return <>
    <WorldTitle className="nh-rain-title"
      kicker={t('教学模型 · 街区 4,320 m² / 小区 18,480 m²','Model · Street 4,320 m² / Site 18,480 m²')}
      title={title} text={text} more={<Comparison j={j} l={l}/>}>
      <Action outline onClick={()=>j.setTrial({t:480})}>{t('看雨峰','Peak rain')}</Action>
      {links}
    </WorldTitle>
    <Transport label={t('同一场雨，15 分钟','Same storm, 15 minutes')} min={0} max={STORM_SECONDS} step={1}
      value={elapsed} onChange={value=>j.setTrial({t:value})} start={trialSpeed+'×'}
      readout={seconds(elapsed)+' / 15∶00 · '+j.o.rain+' mm/h'}
      onPlay={()=>j.playTrial()} playing={!j.paused}
      playLabel={!j.paused?t('暂停降雨回放','Pause storm'):elapsed===STORM_SECONDS?t('重放同一场雨','Replay storm'):t('播放降雨','Play storm')}/>
    <Tools>
      <Tool icon={ArrowUUpLeft} label={t('回到小区导览','Back to the tour')} onClick={()=>j.enter('storm')}/>
      <Tool icon={Crosshair} label={t('对准观察点','Center view')} onClick={()=>j.changeView()}/>
      <Tool icon={j.sound?SpeakerHigh:SpeakerSlash} pressed={j.sound} label={t('环境声','Ambient sound')} onClick={toggleSound}/>
      <Tool icon={ArrowCounterClockwise} label={t('重置这场雨','Reset storm')} onClick={()=>j.setTrial({t:0,soil:0,spot:'ramp'})}/>
    </Tools>
  </>
}
