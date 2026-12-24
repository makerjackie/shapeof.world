import { useEffect, useRef, useState } from 'react'
import { ArrowRight, Footprints } from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { Action, ModeBar, WorldStage, WorldTitle } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import crowd from './art/crowd.bin?url'
import road from './art/road.bin?url'
import { Theatre, type Live } from './theatre'
import './styles/cell-machines.css'

export function CellMachines({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n(), host = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), live = useRef<Live>({ mode: 'walk', started: false, still: false }), [broken, setBroken] = useState(false)
  useEffect(() => { let t: Theatre; try { t = new Theatre(canvas.current!, host.current!, { road, crowd }, live.current) } catch (e) { console.error(e); setBroken(true); return } return () => t.dispose() }, [])
  return (
    <WorldStage id="cell-machines" label={tx('谁在你身体里走路？')} controls={controls} shade="side">
      <div ref={host} className="cm-stage"><canvas ref={canvas} aria-hidden="true" /></div>
      {broken && <p className="cm-broken" role="status">{tx('这台设备画不出三维画面，换一个新一点的浏览器试试。')}</p>}
      <WorldTitle opening title={tx('谁在你身体里走路？').replace('身体里', '\n身体里')} text={tx('这个小家伙叫驱动蛋白，扛着比自己大得多的包裹，一步一步往前走。此刻，你的细胞里到处都是它们。')}><Action primary icon={ArrowRight} onClick={() => {}}>{tx('带它走一走')}</Action></WorldTitle>
      <ModeBar label={tx('选择体验')} value={'' as 'walk'} onChange={() => {}} modes={[{ id: 'walk', label: tx('走路'), icon: Footprints }]} />
    </WorldStage>
  )
}
