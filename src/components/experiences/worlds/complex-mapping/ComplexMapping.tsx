import {
  ArrowCounterClockwise, ArrowsHorizontal, GlobeHemisphereEast, Info, MagnifyingGlass, PictureInPicture,
  Scissors, Scroll, Spiral, Angle,
} from '@phosphor-icons/react'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareableState, useShareCapture } from '~/components/experiences/useShareableState'
import { Action, Card, Hint, StepBar, Tool, Tools, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { createComplexScene } from './complex-scene'
import { CHAPTERS, restorePrint, sharePrint, STOPS, type Chapter } from './print-state'
import './styles/ComplexMapping.css'

const id = 'complex-mapping'
const icons = { walk: PictureInPicture, inset: MagnifyingGlass, cut: Scissors,
  unfold: ArrowsHorizontal, align: Angle, roll: Spiral, globe: GlobeHemisphereEast }

export function ComplexMapping({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n()
  const canvas = useRef<HTMLCanvasElement>(null)
  const scene = useRef<ReturnType<typeof createComplexScene> | null>(null)
  const incoming = useIncomingShareState()
  const [initial] = useState(() => restorePrint(incoming))
  const [moment, describe] = useState(initial)
  const [failure, setFailure] = useState(false)
  const [info, showInfo] = useState(false)
  const [tall, setTall] = useState(false)
  const { stop, shown } = moment
  const [touch, setTouch] = useState(false)

  useEffect(() => { controls.completeOnboarding() }, [controls])
  useEffect(() => {
    const node = canvas.current
    if (!node) return
    setTouch(window.matchMedia('(pointer: coarse)').matches)
    const fail = (error: unknown) => {
      console.error('Could not display the canal print', error)
      setFailure(true)
    }
    const resize = new ResizeObserver(() => setTall(node.clientWidth < .9 * node.clientHeight))
    resize.observe(node)
    // A replayed effect can be torn down before its parallel link finishes.
    // Let React finish the mount before submitting work for this canvas.
    let cancelled = false
    queueMicrotask(() => {
      if (cancelled) return
      try { scene.current = createComplexScene(node, initial, describe, fail) } catch (error) { fail(error) }
    })
    return () => { cancelled = true; resize.disconnect(); scene.current?.dispose(); scene.current = null }
  }, [initial])
  useEffect(() => { showInfo(false) }, [stop])

  const opening = stop === 'walk', atlas = stop === 'globe' || stop === 'compare'
  const title = tx('这条街，怎么走进了自己里面？')
  function copy() {
    switch (stop) {
      case 'walk': return {
        title, text: tx('窗边的孩子，也在看这幅画。'),
        hint: touch ? tx('双指张开，走进画里') : tx('向上推或滚动，走进画里'),
      }
      case 'inset': return {
        title: shown ? tx('又是这条街') : tx('画铺里挂着什么？'),
        text: shown ? tx('每放大六倍，就回到同一扇窗前。') : tx('把放大镜对准墙上的小圆画。'),
        hint: touch ? tx('双指张开，一直往里看') : tx('滚动放大，拖动放大镜'),
      }
      case 'cut': return {
        title: shown ? tx('一圈有了头和尾') : tx('剪到画心'),
        text: shown ? tx('剪口两边的街道，刚才还连在一起。') :
          tall ? tx('拿起剪刀，从左下方往里剪。') : tx('拿起剪刀，从左边往右剪。'),
      }
      case 'unfold': return shown ? {
        title: tx('灯笼一样大了'), text: tx('小灯笼靠近画心，那里的纸撑得最开。'),
        hint: tall ? tx('往下拉，慢慢收回') : tx('往左推，慢慢收回'),
      } : {
        title: tx('把这条街摊平'), text: tall ? tx('抓住下方的切口，往上推。') : tx('抓住左边的切口，往右拉。'),
      }
      case 'align': return shown ? {
        title: tx('刚好错开一条街'), text: tx('一盏灯笼的上半截，接上了下一盏的下半截。'),
        hint: tx('再转一点，看它怎样错开'),
      } : {
        title: tx('把两半灯笼拼起来'), text: tx('转动纸带。上面的圆画就是卷回去的样子。'),
        hint: tx('把纸带右端往上推'),
      }
      case 'roll': return shown ? {
        title: tx('埃舍尔在这里留了白'),
        text: tx('四十六年后，画师照着数学家算出的图样，补了一版《画廊》。'),
        hint: tx('拖动小方格，四个角还是直角'),
      } : {
        title: tx('错开一格，卷回去'),
        text: tall ? tx('往下拉，看街道怎么接上。') : tx('往左推，看街道怎么接上。'),
      }
      case 'globe': return shown ? {
        title: tx('地球摊成了地图'), text: tx('手机地图常这样画。越靠近两极，拉得越开。'),
      } : {
        title: tx('给地球也剪一刀'), text: tx('沿着虚线往下剪，把地球仪摊开。'),
      }
      case 'compare': return {
        title: shown ? tx('非洲约是格陵兰的十四倍') : tx('格陵兰有多大？'),
        text: shown ? tx('岛没变小。越靠近赤道，地图把它拉得越少。') : tx('把橙色的格陵兰拖到非洲旁边。'),
        hint: tx('岛上画的路口，始终是直角'),
      }
      case 'sign': return {
        title: tx('画里的人，也在看这幅画'),
        text: tx('摊平，斜一下，再卷回去。这三步都写在了纸角上。'),
        hint: touch ? tx('双指张开，再走一圈') : tx('滚动放大，再走一圈'),
      }
    }
  }
  const words = copy()
  useShareableState({ state: sharePrint(moment), question: words.title })
  useShareCapture(useCallback(() => scene.current?.capture() ?? null, []))
  const names = {
    walk: tx('走进画里'), inset: tx('画里有画'), cut: tx('剪开'), unfold: tx('摊平'), align: tx('斜一下'),
    roll: tx('卷回去'), globe: tx('也在地图上'), compare: tx('移动格陵兰'), sign: tx('回到画里'),
  }
  const steps: Step<Chapter>[] = STOPS.map(key => ({
    id: key, chapter: key === 'compare' || key === 'sign' ? 'globe' : key,
    title: names[key], enter: () => scene.current?.enter(key),
    show: key === 'walk' || key === 'sign' ? undefined : () => scene.current?.finish(),
  }))

  return (
    <WorldStage id={id} label={title} controls={controls} shade="none">
      <div className="cm-studio" data-stop={stop}>
        <canvas ref={canvas} className="cm-paper" tabIndex={0}
          aria-label={tx('用上下键操作画面，左右键换步。用 W A S D 移动放大镜、方格或格陵兰。')} />
        {failure && <p className="cm-failure" role="alert">{tx('画面暂时无法显示，请刷新页面重试。')}</p>}
      </div>
      <WorldTitle key={stop + shown} opening={opening} title={words.title} text={words.text}>
        {stop === 'roll' && shown && (
          <Action outline icon={Scroll} onClick={() => scene.current?.alternate()}>{tx('换个扣法')}</Action>
        )}
      </WorldTitle>
      {words.hint && <Hint>{words.hint}</Hint>}
      {atlas && info && <Card title={tx('地图上的直角')} onClose={() => showInfo(false)} closeLabel={tx('关闭')}>
        <p>{tx('在正球上，墨卡托地图能保住路口的角度，但常见网页地图把略扁的地球当成正球来算，角度会有一点偏差。')}</p>
      </Card>}
      <Tools>
        {atlas && <Tool icon={Info} label={tx('地图上的直角')} pressed={info} onClick={() => showInfo(!info)} />}
        <Tool icon={ArrowCounterClockwise} label={tx('重来')} onClick={() => { showInfo(false); scene.current?.enter(stop) }} />
      </Tools>
      <StepBar world={id} label={tx('摆弄这幅画')} steps={steps} now={stop} shown={shown}
        chapters={CHAPTERS.map(key => ({ id:key, label:names[key], icon:icons[key] }))} />
    </WorldStage>
  )
}
