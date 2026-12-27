import type { ReactNode } from 'react'
import { ArrowCounterClockwise, ArrowUUpLeft, Crosshair, SpeakerHigh, SpeakerSlash } from '@phosphor-icons/react'
import { Action, Tool, Tools, Transport, WorldTitle } from '~/components/experiences/world-kit'
import { gardenEventSecond, gardenAt, gardenRetention, peakSample, spots, trialSpeed, type Spot, type Surface } from '../garden-replay'
import { bayDepth, CREST_MM, STORM_SECONDS, streetDepth, SUMP_L } from '../model'
import { Choice, Group, pct, seconds, type UI, type Words } from './common'

const surfaceName = (soil: Surface, {t}: Words) => soil ? t('透水','Porous') : t('低渗','Dense')

function reading(spot: Spot, soil: Surface, elapsed: number) {
  const sample = gardenAt(soil,elapsed)
  const depth = spot==='site' ? streetDepth(sample.rain) : bayDepth(sample.rain)
  const level = spot==='sump' ? pct(sample.rain.sump/SUMP_L) : depth.toFixed(1)+' mm'
  const rate = spot==='site' ? sample.overLps : spot==='ramp' ? sample.rampLps : sample.pumpLps
  return {level, flow:rate.toFixed(1)+' L/s'}
}

export function trialSummary({j, l}: UI) {
  const {soil, spot} = j.trial!
  const {level,flow} = labels(spot,l)
  const value = reading(spot,soil,j.d.rain.duration)
  return [surfaceName(soil,l), seconds(j.d.rain.duration), level+' '+value.level, flow+' '+value.flow].join(' · ')
}

function afterRain({j,l:{t}}: UI) {
  const {soil, spot} = j.trial!
  const sample = gardenAt(soil,STORM_SECONDS)
  if (spot==='sump') return sample.pumpLps>0
    ? t('雨停了，泵还在排出集水坑里的存水。','The rain has stopped. The pumps are still draining the sump.')
    : t('雨停时，集水坑里的泵处于停机状态。','The rain has stopped. The sump pumps are off.')
  return sample.overLps>0
    ? t('雨停了，路面积水还在漫过坡顶。换种园地再看。','The rain has stopped. Road water is still spilling onto the ramp.')
    : t('雨停了，没有路面积水漫过坡顶。换种园地再看。','The rain has stopped. No road water is spilling onto the ramp.')
}

function labels(spot: Spot, {t}: Words) {
  if (spot === 'site') return {
    title:t('园地能留住多少雨？', 'Change the soil'),
    text:t('两处各自汇水。换种园地，看路面积水怎样变化。',
      'Separate basins, same rain. Change the soil and watch the road.'),
    level:t('路面积水','Road depth'), flow:t('漫过坡顶','Over crest'),
  }
  if (spot === 'ramp') return {
    title:t('车库会进水吗？', 'Will the ramp flood?'),
    text:t('两处各自汇水。小区路面积水超过 ' + CREST_MM + ' mm 才会漫过坡顶。',
      'Same rain, separate basins. Road water spills when deeper than ' + CREST_MM + ' mm.'),
    level:t('坡底积水','Ramp depth'), flow:t('流入坡道','Ramp inflow'),
  }
  return {
    title:t('双泵跟得上吗？', 'Can two pumps cope?'),
    text:t('集水坑到 53% 开泵，超过 75% 加开一台。退到 14% 时停泵。',
      'One pump at 53%, two above 75%. Both stop at 14%.'),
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
      <span>{t('园地留雨','Garden holds')}</span><span>{level}</span><span>{flow}</span>
    </div>
    <div role="group" aria-label={t('只换园地渗透性。百分比表示园地留住的本地降雨。','Change garden permeability. Percentages show the share of rain held on the garden.')}>
      {([0,1] as const).map(k=>{
        const value=reading(spot,k,j.d.rain.duration)
        return <Choice key={k} pressed={soil===k} onClick={()=>j.setTrial({soil:k})}>
          <span>{surfaceName(k,l)} <b>{gardenRetention(k)}%</b></span>
          <span><span className="nh-voice">{level} </span>{value.level}</span>
          <span><span className="nh-voice">{flow} </span>{value.flow}</span>
        </Choice>
      })}
    </div>
  </div>
}

export function GardenReplay({j, l, links, toggleSound}: UI & { links:ReactNode; toggleSound:()=>void }) {
  const {t} = l
  const {spot} = j.trial!
  const {title,text} = labels(spot,l)
  const elapsed = j.d.rain.duration
  const event = gardenEventSecond(spot)
  const jump = j.paused && elapsed===peakSample && event!==undefined && event!==peakSample
  const button = !jump ? t('看雨峰','Peak rain')
    : spot==='sump' ? t('看双泵','Pump 2') : t('看漫流','First spill')
  const note = elapsed===STORM_SECONDS ? afterRain({j,l})
    : !j.paused || elapsed!==event ? text
    : spot==='sump'
      ? t('低渗组的集水坑在 0.25 秒内超过 75%，第二台泵启动。',
        'With dense soil, the sump tops 75% in 0.25 s. Pump 2 starts.')
      : t('低渗组在接下来的 0.25 秒内漫过 '+CREST_MM+' mm 坡顶。',
        'With dense soil, water tops '+CREST_MM+' mm in the next 0.25 s.')
  return <>
    <WorldTitle className="nh-rain-title"
      kicker={t('教学模型 · 街区 4,320 m² / 小区 18,480 m²','Model · Street 4,320 m² / Site 18,480 m²')}
      title={title} text={note} more={<Comparison j={j} l={l}/>}>
      <Action outline onClick={()=>j.setTrial({t:jump ? event : peakSample})}>{button}</Action>
      {links}
    </WorldTitle>
    <Transport label={t('同一场雨，15 分钟','Same storm, 15 minutes')} min={0} max={STORM_SECONDS} step={1}
      value={elapsed} onChange={value=>j.setTrial({t:value})} start={trialSpeed+'×'}
      readout={seconds(elapsed)+' / 15∶00 · '+j.o.rain+' mm/h'}
      onPlay={()=>j.playTrial()} playing={!j.paused}
      playLabel={!j.paused?t('暂停降雨回放','Pause storm'):elapsed===STORM_SECONDS?t('重放同一场雨','Replay storm'):t('播放降雨','Play storm')}/>
    <Tools>
      <Tool icon={ArrowUUpLeft} label={t('回到小区导览','Back to the tour')} onClick={()=>j.leaveTrial()}/>
      <Tool icon={Crosshair} label={t('对准观察点','Center view')} onClick={()=>j.changeView()}/>
      <Tool icon={j.sound?SpeakerHigh:SpeakerSlash} pressed={j.sound} label={t('环境声','Ambient sound')} onClick={toggleSound}/>
      <Tool icon={ArrowCounterClockwise} label={t('重置这场雨','Reset storm')} onClick={()=>j.setTrial({t:0,soil:0,spot:'ramp'})}/>
    </Tools>
  </>
}
