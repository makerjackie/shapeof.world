import { useMemo } from 'react'

import { GuideTour, type GuideStep } from '~/components/experiences/GuideTour'
import { useExperienceI18n } from '~/i18n/experience'

import type { PhaseId } from './mission'

/** Optional tour. Draft copy for the scaffold; claims to be sourced before C2. */
const STOPS: ReadonlyArray<{ phase: PhaseId; title: string; body: string; durationMs: number }> = [
  {
    phase: 'liftoff',
    title: '一次完整的往返',
    body: '这枚一级火箭先把二级送上去，再自己飞回来，落在下游海上的无人平台上。',
    durationMs: 7000,
  },
  { phase: 'flip', title: '在太空边缘掉头', body: '关机、分离以后，冷气推进器把箭体翻过来，尾巴朝前。', durationMs: 8000 },
  { phase: 'boostback', title: '返航点火', body: '三台发动机点火，先抵消向前飞的速度，再往回飞。', durationMs: 8000 },
  { phase: 'entry', title: '再入点火', body: '落回稠密大气之前再点一次火，把速度降下来。', durationMs: 8000 },
  { phase: 'gridfins', title: '栅格舵', body: '四片栅格舵打开，靠气流控制姿态和落点。', durationMs: 7000 },
  {
    phase: 'landingBurn',
    title: '悬停不了',
    body: '只点一台发动机。开到最小，推力也比快空了的箭体重，所以只能算准时刻点一次火。',
    durationMs: 10000,
  },
  {
    phase: 'legs',
    title: '速度和高度同时到零',
    body: '着陆前几秒，四条着陆腿展开。点火早了会停在半空再飞上去，晚了会撞上地面。',
    durationMs: 10000,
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
