import { Campfire as Seat, Drop, Fire } from '@phosphor-icons/react'
import { StepBar } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { nearest, STEPS, type Chapter, type MainStep, type Stop } from './journey'

const SECONDS: Partial<Record<MainStep, number>> = { log: 9, wind: 8, water: 10 }

export function FireSteps({ now, go, done, act }: { now: Stop; go(stop: Stop): void; done: boolean; act(): void }) {
  const tx = useExperienceI18n()
  return <StepBar<Chapter> world="campfire" now={nearest(now)} shown={done} label={tx('选择体验')}
    chapters={[
      { id: 'sit', label: tx('坐下'), icon: Seat },
      { id: 'burn', label: tx('怎么烧'), icon: Fire },
      { id: 'out', label: tx('怎么灭'), icon: Drop },
    ]}
    steps={STEPS.map(({ id, chapter, title }) => ({ id, chapter, title: tx(title), seconds: SECONDS[id], enter: () => go(id),
      show: id === 'watch' ? undefined : act }))}/>
}
