import { useMemo } from 'react'

import { GuideTour, type GuideStep } from '~/components/experiences/GuideTour'
import { useExperienceI18n } from '~/i18n/experience'

import type { PhaseId } from './mission'
import type { CameraMode } from './shots'

/** Which panel an act opens next to the picture. */
export type GuidePanel = 'none' | 'forces' | 'compare'

/**
 * One act of the tour. Every claim is backed in SOURCES.md; model choices are named as such.
 * The camera is part of the act: `camera` picks the shot (the ship cameras, legs/deck/phone,
 * only exist in the last 20 s before touchdown), `at` the moment it starts.
 */
export type GuideStop = {
  phase: PhaseId
  title: string
  body: string
  durationMs: number
  camera: CameraMode
  /** Start this many seconds after the event (negative: before it). */
  at: { event: PhaseId; offset: number }
  speed: number
  panel: GuidePanel
}

export const GUIDE_STOPS: ReadonlyArray<GuideStop> = [
  {
    phase: 'liftoff',
    title: '一次完整的往返',
    body: '这枚一级火箭先把二级送上去，再自己飞回来，落在下游海上的无人平台上。（这一幕按 5 倍速播放。）',
    durationMs: 7000,
    camera: 'orbit',
    at: { event: 'liftoff', offset: 0 },
    speed: 5,
    panel: 'none',
  },
  {
    phase: 'flip',
    title: '在 60 千米高处翻转',
    body: '关机、分离以后，空气已经极稀薄，冷气推进器把箭体翻过来，尾巴朝前。',
    durationMs: 8000,
    camera: 'orbit',
    at: { event: 'flip', offset: 0.25 },
    speed: 1,
    panel: 'none',
  },
  {
    phase: 'boostback',
    title: '返航点火',
    body: '三台发动机往回推（推力方向取水平，示意）：受力面板里，推力全在“向下游”那一行（是负的），“向上”那一行是零。水平速度从正变成负，就是掉头往回飞了一点。这里的平台只在下游 82 千米；真实的海上回收多半只减速、不掉头，有的根本不做返航点火。（这一幕按 5 倍速播放。）',
    durationMs: 10000,
    camera: 'orbit',
    at: { event: 'boostback', offset: 0.25 },
    speed: 5,
    panel: 'forces',
  },
  {
    phase: 'entry',
    title: '再入点火',
    body: '落回稠密大气之前再点三台，把速度降下来（这里烧的时长和猛烈程度是示意）。',
    durationMs: 8000,
    camera: 'top',
    at: { event: 'entry', offset: 0.25 },
    speed: 1,
    panel: 'none',
  },
  {
    phase: 'gridfins',
    title: '栅格舵',
    body: '四片栅格舵打开，靠气流控制姿态和落点（舵面的摆动是示意）。',
    durationMs: 7000,
    // The free camera sees the whole stage with the fins at its top; the onboard camera sat
    // beside them with the fins behind it (r4 play review). A camera on the fins is the scene's.
    camera: 'orbit',
    at: { event: 'gridfins', offset: 3 },
    speed: 1,
    panel: 'none',
  },
  {
    phase: 'landingBurn',
    title: '悬停不了',
    body: '这里只点一台发动机（真实任务点一到三台）。开到最低档，推力也大于快空的箭体受到的重力，所以它停不在半空，不能先停住再慢慢落，只能一次烧到底。看金色那一行和受力面板：最小推力 ÷ 重力始终大于 1。',
    durationMs: 10000,
    camera: 'legs',
    at: { event: 'touchdown', offset: -12 },
    speed: 1,
    panel: 'forces',
  },
  {
    phase: 'legs',
    title: '有一个点火窗口',
    body: '悬停不了，但点火时刻不止一个：油门能在 60% 到 100% 之间调，提前约 9 秒到推迟约 10 秒点火都还能落稳。太早，烧得久，点着后空气的刹车也丢了大半，推进剂不够（早端取决于模型的示意数）；太晚，开到满油门也减不下来。窗口里每个时刻要的油门都不一样，所以制导要边烧边算。想自己试，点“你来点火”。',
    durationMs: 11000,
    camera: 'deck',
    at: { event: 'touchdown', offset: -5 },
    speed: 1,
    panel: 'compare',
  },
]

export function RocketGuide({ onStep }: { onStep: (stop: GuideStop) => void }) {
  const tx = useExperienceI18n()
  const steps = useMemo<Array<GuideStep>>(
    () =>
      GUIDE_STOPS.map((stop) => ({
        title: tx(stop.title),
        body: tx(stop.body),
        action: () => onStep(stop),
        replay: () => onStep(stop),
        durationMs: stop.durationMs,
      })),
    [tx, onStep],
  )
  return (
    <GuideTour
      worldId="rocket-landing"
      steps={steps}
      placement="stage"
      kicker={tx('导览')}
      exitLabel={tx('退出导览')}
      stagePlan={[{ position: 'top-left', mobilePosition: 'top-left', tone: 'light', treatment: 'caption', width: 'normal', motion: 'fade' }]}
    />
  )
}
