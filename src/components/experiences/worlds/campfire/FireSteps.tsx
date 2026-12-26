import { CirclesThree, Drop, Fire, Hand, Scan } from '@phosphor-icons/react'
import { StepBar } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { STOPS, type Chapter, type Stop } from './journey'

export function FireSteps({ now, go }: { now: Stop; go(stop: Stop): void }) {
  const tx = useExperienceI18n()
  return <StepBar<Chapter> world="campfire" now={now} label={tx('选择体验')}
    chapters={[
      { id:'camp', label:tx('看火'), icon:Fire },
      { id:'anatomy', label:tx('解剖'), icon:CirclesThree },
      { id:'slice', label:tx('剖面'), icon:Scan },
      { id:'lab', label:tx('动手'), icon:Hand },
      { id:'candle', label:tx('蜡烛'), icon:Drop },
    ]}
    steps={STOPS.map(s => ({ ...s, title: tx(s.title), seconds:s.id === 'wind' ? 10 : 7, enter: () => go(s.id) }))}/>
}
