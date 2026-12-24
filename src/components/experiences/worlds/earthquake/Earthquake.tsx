import { useEffect, useRef, useState } from 'react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { WorldStage } from '~/components/experiences/world-kit'
import { Theatre, type Live } from './theatre'
import './styles/earthquake.css'

export function Earthquake({ controls }: { controls: ExperienceControls }) {
  const host = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), live = useRef<Live>({ mode: 'push', opening: true, town: 62, still: false, apart: false }), [, show] = useState(0)
  useEffect(() => { const t = new Theatre(canvas.current!, host.current!, live.current); (window as any).QT = t; show(1); return () => t.dispose() }, [])
  return <WorldStage id="earthquake" label="quake" controls={controls} shade="side"><div ref={host} className="eq-stage"><canvas ref={canvas} /></div></WorldStage>
}
