import { useCallback, useState } from 'react'
import { ArrowCounterClockwise, ArrowsVertical, HouseLine, Info, Lightning, Moon, Package, Plant, Power, Stack, Sun, SunHorizon, Trash } from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useShareableState } from '~/components/experiences/useShareableState'
import { Action, Card, Hint, StepBar, Tool, Tools, Transport, WorldStage, WorldTitle } from '~/components/experiences/world-kit'
import { Readout } from '~/components/experiences/world-ui'
import { useExperienceI18n } from '~/i18n/experience'
import { useIncomingShareState, useStormJourney } from '~/lib/storm-to-garage/journey'
import { useWorldReducedMotion } from '~/lib/world-motion'
import { clock, litHomes, partOfDay, spoken } from './day'
import { limitOf, start, timed, type Guide, type Live } from './director'
import { evening, topRide } from './evening'
import { gardenAt, gardenRetention } from './garden-replay'
import { bound, GENERATOR_DELAY } from './model'
import { Scene, type Reading } from './Scene'
import { describe, restore } from './share'
import { useCompoundSound } from './sound'
import { homeward, steps, story, type StepId } from './story'
import { motion, nearestFloor } from './tower/mechanics'
import './styles/inside-a-neighborhood.css'

const icons = { water: Power, lift: ArrowsVertical, garden: Stack, parcel: Package, waste: Trash, storm: Plant, windows: Lightning } as const
const id = 'inside-a-neighborhood'

export function InsideANeighborhood({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n(), incoming = useIncomingShareState(), reduced = useWorldReducedMotion()
  const [p, set] = useState<Guide>(() => { const g = restore(incoming); return reduced ? { ...g, running: false } : g })
  const [live, report] = useState<Reading>(() => ({ visit: p.visit, hour: story[p.step].hour, t: p.t, action: p.acted ? 1 : 0, cut: 0, done: false }))
  const audio = useCompoundSound()
  const { step, acted, detail } = p, site = story[step]
  // The scene may still be reporting the step before this one.
  const now = live.visit === p.visit ? live : { ...live, hour: site.hour, t: p.t, action: 0, cut: 0, done: false }
  const onReport = useCallback((visit: number, l: Live) => report({ visit, hour: l.hour, t: l.t, action: l.action, cut: l.cut, done: l.done }), [])

  const enter = (to: StepId) => set(c => { const next = start(to, c.visit + 1); return reduced ? { ...next, running: false } : next })
  const inspect = () => set(c => ({ ...c, detail: !c.detail }))
  function act() {
    audio.cue(step === 'parcel' ? 'door' : step === 'waste' ? 'lid' : step === 'storm' ? 'soil' : step === 'lift' ? 'chime' : 'switch')
    set(c => {
      const again = story[c.step].again
      const next = { ...c, trial: c.trial + 1, acted: again || !c.acted, hold: undefined, detail: false }
      if (c.step !== 'storm') return next
      // The same rain from the first drop, on the other soil.
      return { ...next, soil: c.soil ? 0 : 1, t: 0, seek: c.seek + 1, running: !reduced }
    })
  }
  const seek = (t: number) => set(c => ({ ...c, t, seek: c.seek + 1, running: false }))
  const play = () => set(c => {
    const from = !c.running && now.t >= limitOf(c.step) ? 0 : now.t
    return { ...c, t: from, seek: c.seek + 1, running: !c.running || now.done, hold: undefined }
  })
  const reset = () => { audio.cue('reset'); enter(step) }

  const part = evening(now.t).state
  const soaking = step === 'storm' && acted
  const busy = !!site.action && acted && now.action < .9 && !soaking
  const text = step === 'evening' ? homeward[part] : acted && site.after && !busy ? site.after : site.description
  const time = tx(partOfDay(now.hour)) + ' ' + spoken(now.hour)
  const rain = gardenAt(p.soil, step === 'storm' ? now.t : 0)
  const ride = motion(topRide(now.action).liftY, 0), floor = (y: number) => { const n = nearestFloor(y); return n ? tx('{n} 楼').replace('{n}', String(n)) : 'B1' }
  const homes = (n: number) => tx('{n} 户').replace('{n}', String(n))
  const rows: [string, string][] | undefined =
    step === 'water' ? acted ? [[tx('街上的水压'), '0.28 MPa'], [tx('够得着'), floor(25.3)]] : [[tx('泵送到'), floor(72)]] :
    step === 'lift' ? [[tx('轿厢'), floor(ride.cabin)], [tx('对重'), floor(ride.counterweight)]] :
    step === 'garden' && acted ? [[tx('车库深'), tx('5.2 米')], [tx('车位'), tx('186 个')]] :
    step === 'storm' ? [[tx('草地留住'), gardenRetention(p.soil) + '%'], [tx('漫进车库'), Math.round(rain.overLps) + ' L/s']] :
    step === 'windows' ? acted ? [[tx('亮灯'), homes(0)], [tx('备用发电机'), tx(now.cut > GENERATOR_DELAY ? '接手了' : '正在启动')]] : [[tx('亮灯'), homes(litHomes(now.hour))]] :
    step === 'night' ? [[tx('亮灯'), homes(litHomes(now.hour))]] : undefined

  const state = describe(p, now.t)
  const trail = useStormJourney('garage', step === 'storm' ? state : null, incoming)
  useShareableState({ state: trail.state ?? state, summary: time + ' · ' + tx(text) })
  const chapters = [
    { id: 'dawn', label: tx('清早'), icon: SunHorizon }, { id: 'day', label: tx('白天'), icon: Sun },
    { id: 'dusk', label: tx('傍晚'), icon: HouseLine }, { id: 'night', label: tx('夜里'), icon: Moon },
  ] as const
  const minute = (t: number) => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0')

  return <WorldStage id={id} label={tx('走进一个小区')} controls={controls} shade="none">
    <Scene guide={p} audio={audio} report={onReport} hold={view => set(c => ({ ...c, hold: view }))} />
    <WorldTitle key={step} opening={step === 'home'} kicker={time} title={tx(site.title)} text={tx(text)}>
      {site.action && <>
        <Action outline icon={icons[step as keyof typeof icons]} onClick={act}>{tx(acted && site.undo ? site.undo : site.action)}</Action>
        {step === 'storm' && trail.links}
      </>}
    </WorldTitle>
    {detail && <Card kicker={tx('再说一点')} title={tx(site.title)} onClose={inspect} closeLabel={tx('关闭说明')}><p>{tx(site.note)}</p></Card>}
    {rows && !detail && <Readout className="nh-meter" rows={rows} />}
    {timed(step) && !detail && <Transport min={0} max={limitOf(step)} step={step === 'evening' ? .002 : step === 'storm' ? 1 : .05}
      label={tx(step === 'evening' ? '回家的路' : step === 'storm' ? '这场雨下到' : '几点了')} value={bound(now.t, 0, limitOf(step))} onChange={seek}
      playing={p.running && !now.done} onPlay={play} playLabel={tx(now.done ? '重放' : p.running ? '暂停' : '继续')}
      readout={step === 'evening' ? tx(['下坡', '充电', '车库', '电梯', '走廊', '进门', '客厅', '客厅', '浴室', '厨房', '电视'][part]) : step === 'storm' ? minute(now.t) + ' / 15:00' : clock(now.hour)} />}
    <StepBar world={id} label={tx('选择时刻')} chapters={chapters} now={step} shown={p.trial > 0}
      steps={steps.map(s => ({
        id: s.id, chapter: s.chapter, title: tx(s.title), enter: () => enter(s.id), show: story[s.id].action ? act : undefined,
        seconds: s.id === 'evening' ? 84 : s.id === 'night' ? 32 : s.id === 'storm' ? 32 : s.id === 'windows' ? 16 : s.id === 'lift' ? 16 : s.id === 'home' ? 9 : 8,
      }))} />
    {step !== 'home' && !detail && <Tools>
      <Tool icon={Info} label={tx('再说一点')} onClick={inspect} />
      <Tool icon={ArrowCounterClockwise} label={tx('重来')} onClick={reset} />
    </Tools>}
    {step === 'home' && <Hint>
      <span className="nh-mouse">{tx('拖动旋转 · 滚轮缩放')}</span>
      <span className="nh-touch">{tx('拖动旋转 · 双指缩放')}</span>
    </Hint>}
  </WorldStage>
}
