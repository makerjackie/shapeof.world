import { useCallback, useEffect, useRef, useState } from 'react'
import { Path, Tree, Wind } from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareableState, useShareCapture } from '~/components/experiences/useShareableState'
import { Hint, StepBar, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { readNumber, readOption } from '~/lib/share-state'
import { DEG, FIRST, NEAR, FAR, shots, timing, type Shot, type Site } from './model'
import { Orchard } from './scene'
import { Sound } from './sound'
import './styles/swarm.css'

function BeeSwarm({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n(), incoming = useIncomingShareState()
  const [shot,setShot] = useState<Shot>(() => readOption(incoming,'step',shots,'cluster'))
  const [site,setSite] = useState<Site>(() => ({
    bearing: readNumber(incoming,'angle',FIRST.bearing / DEG,{ min: -180, max: 180 }) * DEG,
    metres: readNumber(incoming,'metres',FIRST.metres,{ min: NEAR, max: FAR }),
  }))
  const [moved,setMoved] = useState(false)
  const [broken,setBroken] = useState(false)
  const canvas = useRef<HTMLCanvasElement>(null), scene = useRef<Orchard | null>(null)
  const initial = useRef({ shot, site })
  useEffect(() => {
    const { shot, site } = initial.current
    const sound = new Sound()
    try {
      scene.current = new Orchard(canvas.current!,shot,site,{
        move(next) { setSite(next); setMoved(true) },
        listen: sound.update,
        fail() { setBroken(true) },
      })
    } catch { setBroken(true) }
    return () => { scene.current?.dispose(); scene.current = null; sound.dispose() }
  }, [])
  useShareableState({ state: shot === 'dance' ? { step:shot, angle:site.bearing / DEG, metres:site.metres } : { step:shot } })
  useShareCapture(useCallback(() => scene.current?.snapshot() ?? null, []))
  const enter = (next: Shot) => {
    setShot(next); setMoved(false); setSite(FIRST)
    scene.current?.enter(next,FIRST)
  }
  const names = { cluster: tx('一团蜂'), dance: tx('跳给你看'), flight: tx('一起飞') }
  const steps: Step<Shot>[] = shots.map(id => ({ id, chapter: id, title: names[id], enter: () => enter(id),
    show: id === 'dance' ? () => { setMoved(true); scene.current?.show() } : undefined }))
  const { waggle } = timing(site.metres)
  return (
    <WorldStage id="bee-swarm" label={tx('一群蜂要搬家')} controls={controls} shade="none">
      <div className="bs-world" data-view={shot}>
        <canvas ref={canvas} tabIndex={shot === 'dance' ? 0 : -1}
          aria-label={shot === 'dance' ? tx('拖动橡树，或用左右键改方向、上下键改距离') : names[shot]} />
        {broken && <p className="bs-error">{tx('这个浏览器无法显示三维蜂群。')}</p>}
      </div>
      {shot === 'cluster' && <>
        <WorldTitle key="cluster" opening title={<>{tx('一万只蜂要搬家，')}<br />{tx('谁说了算？')}</>}
          text={tx('几百只侦察蜂已经出去找树洞了。')} />
        <Hint>{tx('轻拨蜂团，看看内层（示意）')}</Hint>
      </>}
      {shot === 'dance' && <>
        <WorldTitle key="dance" title={tx('拖动树，看它怎么跳')} text={tx('向上直跑，就朝太阳飞。摇得越久，树洞越远。')}
          more={<dl className="bs-facts">
            <div><dt>{tx('树洞距离')}</dt><dd>{site.metres} {tx('米')}</dd></div>
            <div><dt>{tx('摇摆时长')}</dt><dd>{tx('约')} {waggle.toFixed(1)} {tx('秒')}</dd></div>
          </dl>} />
        <Hint>{tx('方位示意 · 蜂团表面放大')}</Hint>
      </>}
      {shot === 'flight' && <>
        <WorldTitle key="flight" title={tx('带路的蜂飞得快')} text={tx('看蜂云上方，侦察蜂正朝新家飞快掠过。')} />
        <Hint>{tx('飞行示意 · 蜜蜂已放大')}</Hint>
      </>}
      <StepBar world="bee-swarm" label={tx('蜂群搬家')} steps={steps} now={shot} shown={moved}
        chapters={[{ id:'cluster', label:names.cluster, icon:Tree }, { id:'dance', label:names.dance, icon:Path }, { id:'flight', label:names.flight, icon:Wind }]} />
    </WorldStage>
  )
}
export { BeeSwarm as worldRenderer }
