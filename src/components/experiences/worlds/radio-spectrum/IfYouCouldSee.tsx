import { useEffect, useRef, useState } from 'react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { WorldStage } from '~/components/experiences/world-kit'
import { Show } from './Show'
import { Stage, type Player } from './Stage'
export function IfYouCouldSee({ controls }: { controls: ExperienceControls }) {
  const [show] = useState(() => new Show(window.innerWidth <= 720, false)), player = useRef<Player>(show)
  useEffect(() => { (window as unknown as { __wifi: unknown }).__wifi = show; return () => show.dispose() }, [show])
  return <WorldStage id="radio-spectrum" label="x" controls={controls}><div className="wf-board" style={{ position: 'absolute', inset: 0 }}><Stage player={player} /></div></WorldStage>
}
