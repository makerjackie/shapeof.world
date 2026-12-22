import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowCounterClockwise, ArrowsIn, Drop, Pause, Play, Waves } from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareableState } from '~/components/experiences/useShareableState'
import { Action, Card, Hint, ModeBar, Tool, Tools, Transport, WorldStage, WorldTitle } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { readNumber } from '~/lib/share-state'
import type { PartId } from './Cell'
import { lastStation, nearestStation, roundly, scaleBar, stations, type StationId } from './model'
import { createLens, Scene, travel, zoomBy, type Reading } from './Scene'
import './styles/pond-drop.css'

const order: readonly PartId[] = ['cilia', 'mouth', 'food', 'frontVacuole', 'nucleus']

export function PondDrop({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n()
  // A shared link opens where the sender was.
  const incoming = useIncomingShareState()
  const lens = useRef(createLens(readNumber(incoming, 'zoom', 0, { min: 0, max: lastStation })))
  const [reading, setReading] = useState<Reading>({ zoom: lens.current.zoom, pixelsPerMicrometre: 0.13, slow: 1, times: 40 })
  const [paused, setPaused] = useState(false)
  const [picked, setPicked] = useState<PartId | null>(null)
  const stage = useRef<HTMLDivElement>(null)
  useShareableState({ state: { zoom: reading.zoom } })

  const opening = reading.zoom < 0.1
  const station = nearestStation(reading.zoom)
  const atCell = Math.abs(reading.zoom - 1) < 0.22
  useEffect(() => { if (!atCell) setPicked(null) }, [atCell])

  const go = useCallback((id: StationId, seconds?: number) => {
    setPicked(null)
    travel(lens.current, stations.findIndex(item => item.id === id), seconds)
  }, [])
  const hold = () => {
    lens.current.paused = !paused
    setPaused(!paused)
  }
  useLens(stage, lens)

  const parts: Record<string, { title: string; text: string }> = {
    cilia: { title: tx('纤毛'), text: tx('全身几千根，每根长约 12 微米，粗细只有头发丝的三百分之一左右。没有大脑指挥，挨着的带动挨着的，就排成了波浪。') },
    mouth: { title: tx('口沟'), text: tx('身体侧面的一道斜槽，通向它的嘴。槽里的纤毛把水往里卷，细菌就跟着水流进去。') },
    food: { title: tx('食物泡'), text: tx('吞下的细菌被包成一个个小泡，在身体里绕着走，边走边消化。颜色是为了看清加上去的。') },
    frontVacuole: { title: tx('伸缩泡'), text: tx('池水会不停渗进身体。它把多余的水收集起来，鼓满后一下子挤出体外，不然细胞会胀破。四周的细管是进水道。') },
    nucleus: { title: tx('大核'), text: tx('细胞日常的事由它管。草履虫有两种核：大核负责干活，旁边的小核留着繁殖用。') },
  }
  const step = (by: number) => setPicked(order[(order.indexOf(picked ?? order[0]!) + by + order.length) % order.length]!)

  return (
    <WorldStage id="pond-drop" label={tx('池塘一滴水')} controls={controls} shade={opening ? 'side' : 'ends'}>
      <div ref={stage} className="pond-stage">
        <Scene lens={lens} opening={opening} onRead={setReading} picked={picked} onPick={setPicked}
          pins={atCell ? order.map(id => ({ id, label: parts[id]!.title })) : []} />
      </div>
      {opening ? (
        <WorldTitle opening title={tx('池塘一滴水')} text={tx('水里那些一闪一闪的小点，是活的。')}>
          <Action primary icon={ArrowsIn} onClick={() => go('paramecium', 9)}>{tx('钻进去看')}</Action>
        </WorldTitle>
      ) : (
        <>
          {station === 'drop' && <WorldTitle title={tx('水面以下')} text={tx('小点是草履虫。越往里钻，时间就放得越慢，不然它们一眨眼就游走了。')} />}
          {station === 'paramecium' && <WorldTitle title={tx('草履虫')} text={tx('只有一个细胞，长约 0.24 毫米，一秒能游 6 个身长。')} />}
          {station === 'cilia' && <WorldTitle title={tx('纤毛在划水')} text={tx('金色的正伸直了往后划，蓝色的正弯下身收回来，每秒约 31 次。每一根都比前一根晚一点点，连起来就是滚动的波。')} />}
          <Ruler reading={reading} />
          <Transport label={tx('放大')} value={reading.zoom} min={0} max={lastStation} start={tx('水滴')} end={tx('纤毛')}
            onChange={value => { zoomBy(lens.current, value - lens.current.zoom) }}
            playing={!paused} onPlay={hold} playLabel={paused ? tx('继续') : tx('定格')} />
        </>
      )}
      {picked && (
        <Card title={parts[picked]!.title} onClose={() => setPicked(null)} closeLabel={tx('关闭')}
          onPrevious={() => step(-1)} onNext={() => step(1)} previousLabel={tx('上一个')} nextLabel={tx('下一个')}>
          <p>{parts[picked]!.text}</p>
        </Card>
      )}
      <ModeBar label={tx('放大到哪里')} value={station} onChange={id => go(id)} modes={[
        { id: 'drop', label: tx('水滴'), icon: Drop },
        { id: 'paramecium', label: tx('草履虫'), icon: Slipper },
        { id: 'cilia', label: tx('纤毛'), icon: Waves },
      ]} />
      <Hint>{tx('拖动旋转 · 滚轮或双指放大')}</Hint>
      <Tools>
        {opening && <Tool icon={paused ? Play : Pause} label={paused ? tx('继续') : tx('定格')} onClick={hold} />}
        <Tool icon={ArrowCounterClockwise} label={tx('转回来')} onClick={() => { lens.current.aimYaw = 0; lens.current.aimPitch = 0 }} />
      </Tools>
    </WorldStage>
  )

  /** The bar a microscope draws, with how much the picture is enlarged and slowed. */
  function Ruler({ reading: { pixelsPerMicrometre, times, slow } }: { reading: Reading }) {
    const { micrometres, pixels } = scaleBar(pixelsPerMicrometre, 132)
    const long = micrometres >= 1000
    return (
      <div className="pond-ruler" data-experience-overlay="true">
        <span className="pond-bar" style={{ width: pixels }} />
        <b>{long ? micrometres / 1000 : micrometres} {long ? tx('毫米') : tx('微米')}</b>
        <span>{tx('放大约')} {roundly(times).toLocaleString('en-US')} {tx('倍')}</span>
        <span>{slow < 1.25 ? tx('真实速度') : `${tx('放慢')} ${roundly(slow)} ${tx('倍')}`}</span>
      </div>
    )
  }
}

/** The outline of the cell, drawn in the same hand as the other icons. */
const Slipper = (({ ...props }) => (
  <svg viewBox="0 0 256 256" width="1em" height="1em" fill="none" stroke="currentColor" strokeWidth="16" strokeLinecap="round" strokeLinejoin="round" {...props}>
    <path d="M52 204c-22-22-18-58 12-92 34-38 88-72 122-66 28 5 32 34 14 66-24 42-58 76-92 94-22 12-42 12-56-2Z" />
    <path d="M176 78c-24 10-44 26-56 48" />
  </svg>
)) as typeof Drop

/** Drag turns the picture; the wheel and two fingers change the scale. */
function useLens(stage: React.RefObject<HTMLDivElement | null>, lens: React.RefObject<ReturnType<typeof createLens>>) {
  useEffect(() => {
    const target = stage.current
    if (!target) return
    const fingers = new Map<number, { x: number; y: number }>()
    let apart = 0
    const spread = () => {
      const [a, b] = [...fingers.values()]
      return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0
    }
    const down = (event: PointerEvent) => {
      if ((event.target as Element).closest('button')) return
      fingers.set(event.pointerId, { x: event.clientX, y: event.clientY })
      target.setPointerCapture(event.pointerId)
      apart = spread()
    }
    const move = (event: PointerEvent) => {
      const before = fingers.get(event.pointerId)
      if (!before) return
      fingers.set(event.pointerId, { x: event.clientX, y: event.clientY })
      if (fingers.size === 1) {
        lens.current.aimYaw -= (event.clientX - before.x) * 0.0052
        lens.current.aimPitch = Math.min(1.25, Math.max(-1.25, lens.current.aimPitch - (event.clientY - before.y) * 0.0052))
      } else {
        const wide = spread()
        if (apart > 0 && wide > 0) zoomBy(lens.current, Math.log(wide / apart) / lens.current.reach)
        apart = wide
      }
    }
    const up = (event: PointerEvent) => {
      fingers.delete(event.pointerId)
      apart = spread()
    }
    const wheel = (event: WheelEvent) => {
      event.preventDefault()
      const lines = event.deltaMode === 1 ? 18 : 1
      zoomBy(lens.current, Math.max(-0.09, Math.min(0.09, -event.deltaY * lines * (event.ctrlKey ? 0.004 : 0.0007))))
    }
    target.addEventListener('pointerdown', down)
    target.addEventListener('pointermove', move)
    target.addEventListener('pointerup', up)
    target.addEventListener('pointercancel', up)
    target.addEventListener('wheel', wheel, { passive: false })
    return () => {
      target.removeEventListener('pointerdown', down)
      target.removeEventListener('pointermove', move)
      target.removeEventListener('pointerup', up)
      target.removeEventListener('pointercancel', up)
      target.removeEventListener('wheel', wheel)
    }
  }, [stage, lens])
}
