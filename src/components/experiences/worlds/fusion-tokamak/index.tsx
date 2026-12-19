import type { ExperienceControls } from '~/components/ExperienceShell'
import { useExperienceI18n } from '~/i18n/experience'

import { FusionTokamak } from './FusionTokamak'

export { FusionTokamak }
export function worldRenderer({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n()
  return <FusionTokamak controls={controls} label={tx('一亿度的火球，用什么装？')} />
}
