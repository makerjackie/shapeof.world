import { useEffect, useRef } from 'react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { WorldStage } from '~/components/experiences/world-kit'
import phone from './art/phone.bin?url'
import paint from './art/phone.webp'
import one from './art/ground-one.webp'
import row from './art/ground-row.webp'
import skin from './art/rock.webp'
import rocks from './art/rocks.bin?url'
import table from './art/rocks.json'
import { still, Theatre, type Live } from './theatre'
import './styles/PhoneElements.css'

export function PhoneElements({ controls }: { controls: ExperienceControls }) {
  const host = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), live = useRef<Live>({ mode: 'open', opening: true, apart: 1, hand: still(), playing: true, still: false })
  useEffect(() => { const t = new Theatre(canvas.current!, host.current!, { phone, paint, rocks, skin, one, row, table }, live.current, new Map()); return () => t.dispose() }, [])
  return <WorldStage id="phone-elements" label="手机" controls={controls}><div ref={host} className="pe-stage"><canvas ref={canvas} aria-hidden="true" /></div></WorldStage>
}
