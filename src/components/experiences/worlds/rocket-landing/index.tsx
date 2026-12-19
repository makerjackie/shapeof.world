import type { ExperienceControls } from '~/components/ExperienceShell'
import { useExperienceI18n } from '~/i18n/experience'
import { RocketLanding } from './RocketLanding'

export { RocketLanding }
export function worldRenderer({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n()
  return <RocketLanding controls={controls} label={tx('一枚四十多米高的火箭，怎么自己飞回来站住？')} />
}
