import { useEffect, useRef } from 'react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { WorldStage } from '~/components/experiences/world-kit'
import { NO_HELP } from './model'
import { still, Theatre, type Live } from './theatre'
import './styles/ev-battery.css'
export function EvBattery({ controls }: { controls: ExperienceControls }) {
  const host = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => { const live: Live = { mode: 'night', temp: -20, way: 'fast', help: NO_HELP, deep: 0, playing: false, pedal: false, power: 0.5, warmed: false, hand: still(), still: false }; const t = new Theatre(canvas.current!, host.current!, live); t.opening = true; return () => t.dispose() }, [])
  return <WorldStage id="ev-battery" label="ev" controls={controls} shade="none"><div ref={host} className="ev-stage"><canvas ref={canvas} /></div></WorldStage>
}
