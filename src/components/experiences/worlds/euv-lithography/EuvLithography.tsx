import { useRef, useState } from 'react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { WorldStage, WorldTitle } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import type { Control, Reading } from './places'
import { Stage } from './Stage'
import { useStage } from './useStage'
import './styles/euv-lithography.css'

export function EuvLithography({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n()
  const control = useRef<Control>({ place: 'tin', opening: true, paused: false, later: null, tin: null, light: null, turn() {}, zoom() {}, tap() {}, draw: () => false, still() {} }), stage = useRef<HTMLDivElement>(null)
  const [reading, setReading] = useState<Reading | null>(null); useStage(stage, control)
  if (typeof window !== 'undefined') (window as unknown as { euv: Control }).euv = control.current
  void reading
  return (
    <WorldStage id="euv-lithography" label={tx('比病毒还细的线，怎么画？')} controls={controls}>
      <div ref={stage} className="euv-stage"><Stage control={control} onRead={setReading} /></div>
      <WorldTitle opening title={tx('比病毒还细的线，怎么画？')} text={tx('拖动看看，再把它拆开。')} />
    </WorldStage>
  )
}
