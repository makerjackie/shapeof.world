import { useMemo } from 'react'

import { GuideTour, type GuideStep } from '~/components/experiences/GuideTour'
import { useExperienceI18n } from '~/i18n/experience'

import type { PhaseId } from './mission'

/** Optional tour. Every claim is backed in SOURCES.md; model choices are named as such. */
const STOPS: ReadonlyArray<{ phase: PhaseId; title: string; body: string; durationMs: number }> = [
  {
    phase: 'liftoff',
    title: '一次完整的往返',
    body: '这枚一级火箭先把二级送上去，再自己飞回来，落在下游海上的无人平台上。（这一幕按 5 倍速播放。）',
    durationMs: 7000,
  },
  { phase: 'flip', title: '在 60 千米高处掉头', body: '关机、分离以后，空气已经极稀薄，冷气推进器把箭体翻过来，尾巴朝前。', durationMs: 8000 },
  {
    phase: 'boostback',
    title: '返航点火',
    body: '三台发动机点火，把向前的速度减到零再反过来，往回飞一点。这里的平台只在下游 82 千米；真实的海上回收多半只减速、不掉头。',
    durationMs: 9000,
  },
  { phase: 'entry', title: '再入点火', body: '落回稠密大气之前再点三台，把速度降下来。', durationMs: 8000 },
  { phase: 'gridfins', title: '栅格舵', body: '四片栅格舵打开，靠气流控制姿态和落点（舵面的摆动是示意）。', durationMs: 7000 },
  {
    phase: 'landingBurn',
    title: '悬停不了',
    body: '这里只点一台发动机（真实任务点一到三台）。开到最小，推力也比快空了的箭体重，所以只能算准时刻点一次火。打开“受力”能看到推力、重力和阻力。',
    durationMs: 10000,
  },
  {
    phase: 'legs',
    title: '速度和高度同时到零',
    body: '油门能在 60% 到 100% 之间调，所以点火时刻有一个窗口；但推力始终大于重力，速度只能在落地那一刻到零。早了会停在半空再飞上去，晚了会撞上甲板。',
    durationMs: 11000,
  },
]

export function RocketGuide({ onStep }: { onStep: (phase: PhaseId) => void }) {
  const tx = useExperienceI18n()
  const steps = useMemo<Array<GuideStep>>(
    () =>
      STOPS.map((stop) => ({
        title: tx(stop.title),
        body: tx(stop.body),
        action: () => onStep(stop.phase),
        replay: () => onStep(stop.phase),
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
      stagePlan={[{ position: 'top-left', mobilePosition: 'top-left', tone: 'light', treatment: 'caption', width: 'narrow', motion: 'fade' }]}
    />
  )
}
