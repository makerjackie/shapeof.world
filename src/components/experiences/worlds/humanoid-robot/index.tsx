import type { ExperienceControls } from '~/components/ExperienceShell'
import { useExperienceI18n } from '~/i18n/experience'

import { HumanoidRobot } from './HumanoidRobot'

export { HumanoidRobot }
export function worldRenderer({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n()
  return <HumanoidRobot controls={controls} label={tx('机器人是怎么学会走路的？推它一把，为什么不倒？')} />
}
