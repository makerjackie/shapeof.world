import './styles/MandelbrotZoom.css'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowCounterClockwise, ArrowsInSimple, Circle, Compass, HandPointing, Info, Intersect, Island, Sparkle, Waves } from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { Action, Hint, StepBar, Tool, Tools, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { Explain } from '~/components/experiences/world-ui'
import { useIncomingShareState, useShareableState, useShareCapture } from '~/components/experiences/useShareableState'
import { useI18n } from '~/i18n'
import { useExperienceI18n } from '~/i18n/experience'
import { useWorldReducedMotion } from '~/lib/world-motion'
import { comparison, DEEPEST, type Chapter } from './mandelbrot-model'
import { Coast, initial, type State } from './scene'
import { Explore, magnification } from './Explore'
import { readCoast, shareCoast } from './places'

const ID = 'mandelbrot-zoom'
const titles = {
  ready: '把玻璃珠放在哪儿？',
  moving: '它会飞走吗？',
  triangle: '三跳，又回到起点',
  star: '五跳，画出一颗星',
  near: '它还在附近',
  away: '它飞走了',
} as const

const formats = (locale: string) => ({
  number: new Intl.NumberFormat(locale, { maximumSignificantDigits: 2 }),
  compact: new Intl.NumberFormat(locale, { maximumSignificantDigits: 2, notation: 'compact', compactDisplay: 'long' }),
})
const paperFormats = { en: formats('en-US'), zh: formats('zh-CN') }

function Paper({ depth }: { depth: number }) {
  const tx = useExperienceI18n(), english = useI18n().locale === 'en'
  const { value, unit } = comparison(depth)
  const format = english ? paperFormats.en : paperFormats.zh
  const beyondTrillions = english && unit === '年' && value >= 1e15
  const amount = beyondTrillions ? format.number.format(value / 1e15)
    : (value >= (english ? 1e6 : 1e4) ? format.compact : format.number).format(value)
  const multiple = unit === '地球直径' || unit === '日地距离'
  const word = multiple ? tx('倍') : beyondTrillions ? tx('千万亿年')
    : english && Number(amount) === 1 ? tx(unit).replace(/s$/, '') : tx(unit)
  const what = english ? amount + (multiple ? '' : ' ') + word : (amount + word).replace(/^([\d,.]+)/, '$1 ')
  const lead = tx('如果一张 A4 纸也放大这么多，')
  const line = unit === '地球直径' ? tx('纸宽约是地球直径的 {n}。')
    : unit === '日地距离' ? tx('纸宽约是地球到太阳距离的 {n}。')
    : unit === '年' ? tx('光横穿它要 {n}。')
    : tx('纸宽约 {n}。')
  const [before, after] = line.split('{n}')
  return <>{lead}<br />{before}<strong className="mb-width">{what}</strong>{after}</>
}

export function MandelbrotZoom({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n(), calm = useWorldReducedMotion()
  const english = useI18n().locale === 'en'
  const canvas = useRef<HTMLCanvasElement>(null), scene = useRef<Coast | null>(null)
  const incoming = useIncomingShareState()
  const [arrival] = useState(() => readCoast(incoming))
  const [ui, update] = useState<State>(() => ({ ...initial, ...arrival, depth: arrival.camera?.depth ?? 0 }))
  useShareableState({
    state: shareCoast(ui),
    summary: ui.camera ? tx('一行公式里的海岸') + ' · ' + tx('放大倍数') + ' ' + magnification(ui.camera.depth) : undefined,
  })
  useShareCapture(useCallback(() => scene.current?.capture()?.toDataURL('image/jpeg', .93) ?? null, []))
  const [info, setInfo] = useState(false), [failed, setFailed] = useState(false), [version, retry] = useState(0)
  const { chapter, shown, depth, moving } = ui
  const opening = chapter === 'coast' && !shown
  const finalTap = calm && depth > DEEPEST - 1 && depth < DEEPEST
  const printed = ui.rain === 'bright' || ui.rain === 'paused'
  const [touch] = useState(() => typeof window !== 'undefined' && matchMedia('(pointer: coarse)').matches)

  useEffect(() => {
    const node = canvas.current!
    const fail = () => setFailed(true)
    const lost = (event: Event) => { event.preventDefault(); fail() }
    const restore = () => retry(i => i + 1)
    try {
      scene.current = new Coast(node, update, fail, arrival)
      setFailed(false)
    } catch (error) { console.error(error); fail() }
    node.addEventListener('webglcontextlost', lost)
    node.addEventListener('webglcontextrestored', restore)
    return () => {
      node.removeEventListener('webglcontextlost', lost)
      node.removeEventListener('webglcontextrestored', restore)
      scene.current?.dispose()
      scene.current = null
    }
  }, [version, arrival])

  const go = (page: Chapter) => { setInfo(false); scene.current?.go(page) }
  const chapters = [
    { id: 'coast', label: tx('靠岸'), icon: Waves },
    { id: 'bead', label: tx('一个点'), icon: Circle },
    { id: 'scatter', label: tx('谁会飞走'), icon: Sparkle },
    { id: 'dive', label: tx('一直往下'), icon: ArrowsInSimple },
    { id: 'islet', label: tx(english ? '小岛' : '又见小岛'), icon: Island },
    { id: 'free', label: tx('你去找'), icon: Compass },
  ] as const
  const steps: Step<Chapter>[] = chapters.map(({ id, label }) => ({
    id, chapter: id, title: label, seconds: id === 'scatter' && ui.rain !== 'paused' ? 9 : id === 'dive' && shown && !calm ? 31 : 7,
    enter: () => go(id), show: () => scene.current?.show(),
  }))
  const how = chapter === 'bead' ? tx('在岛上或海里点一下，选个数。')
    : chapter === 'scatter' ? tx('在海面上划一下，撒下玻璃珠。')
    : chapter === 'islet' ? tx('点一下，叠上开头那座岛的轮廓。')
    : chapter === 'dive' ? tx(finalTap ? '再点一下，到小岛' : calm ? '每点一次，放大十倍。' : '按住画面放大，松手停下。')
      : tx(touch ? '在海岸边张开两指，拖动换个地方。' : '滚轮放大海岸，拖动换个地方。')

  return (
    <WorldStage id={ID} controls={controls} label={tx('一行公式里的海岸')} shade="none">
      <canvas ref={canvas} className="mb-canvas" data-scene={chapter} data-opening={opening || undefined}
        aria-label={how} tabIndex={0} />
      {failed ? <WorldTitle title={tx('这片海需要 WebGL 2')}><Action outline onClick={() => retry(i => i + 1)}>{tx('重试')}</Action></WorldTitle> :
        opening ? <WorldTitle key="island" opening title={<>{tx('这座岛的海岸线，')}<br />{tx('有多长？')}</>} text={how} />
        : chapter === 'coast' && ui.lost ? <WorldTitle key="find" title={tx('海岸在哪儿？')} text={tx('拖动画面，找找岛的边缘。')}>
          <Action outline icon={Waves} onClick={() => scene.current?.show()}>{tx('带我去海湾')}</Action>
        </WorldTitle>
        : chapter === 'coast' ? <WorldTitle key="closer" title={tx('海湾里，还有海湾')} text={tx('再小的一段都有弯。整条海岸线无限长。')} />
        : chapter === 'bead' ? <WorldTitle key="bead" title={tx(titles[ui.result])}
          text={<>{shown ? tx('每个位置都是一个数。') : how}<br />{tx('自己乘自己，再加上起点的数。')}</>}>
          {shown && <Action icon={HandPointing} outline onClick={() => scene.current?.demonstrate()}>{tx('换个例子')}</Action>}
        </WorldTitle>
        : chapter === 'scatter' ? <WorldTitle key="scatter"
          title={tx(ui.rain === 'grown' ? '岛长出来了' : printed ? '越晚飞走，起点越亮' : '谁会飞走？')}
          text={ui.rain === 'empty' ? how : ui.rain === 'grown'
            ? tx('永远不飞走的起点，组成这座岛。')
            : printed ? tx('还没飞走的，留下一片黑。') : tx('珠子一飞走，起点就亮了。')}>
          {!shown && <Action icon={Sparkle} outline onClick={() => scene.current?.fill()}>{tx(ui.rain === 'paused' ? '看海岸升起' : '撒满')}</Action>}
          {ui.rain === 'grown' && <Action icon={ArrowCounterClockwise} outline onClick={() => go('scatter')}>{tx('再撒一次')}</Action>}
        </WorldTitle>
        : chapter === 'islet' ? <WorldTitle key="islet" title={tx('又见小岛')}
          text={<>{tx('心形旁边，还是那个圆。')}<br />{tx('小岛转了个角度，四周多了一圈细枝。')}</>}>
          <Action outline icon={Intersect} onClick={() => scene.current?.compare()}>{tx(ui.marked ? '收起轮廓' : '叠上开头的岛')}</Action>
        </WorldTitle>
        : chapter === 'free' ? <Explore scene={scene} camera={ui.camera!} touch={touch} />
        : <WorldTitle key="dive" title={tx(depth >= DEEPEST ? '又见小岛' : finalTap ? '再点一下，到小岛' : calm ? '点一下，再放大十倍' : ui.auto ? '点一下就停' : moving ? '松开就停' : '按住画面，一直往下')}
          text={<Paper depth={depth} />} />}
      {!failed && <>
        {(chapter === 'dive' || chapter === 'islet' || chapter === 'free') && <Hint>{tx('山崖高低，看珠子跳了几次才飞走')}</Hint>}
        <Tools>
          <Tool icon={Info} pressed={info} label={tx('这座岛是怎么算的')} onClick={() => { scene.current?.release(); setInfo(true) }} />
          <Tool icon={ArrowCounterClockwise} label={tx('重来')} onClick={() => go(chapter)} />
        </Tools>
        <StepBar world={ID} label={tx('探索海岸')} chapters={chapters} steps={steps} now={chapter} shown={shown} />
      </>}
      {info && <Explain title={tx('一行公式里的海岸')} closeLabel={tx('关闭')} onClose={() => setInfo(false)}>
        <p>{tx('把平面上每个位置写成一个复数 c。从零开始，第一跳就落在 c。此后每跳一次，都要加回这个 c。')}</p>
        <code>z₀ = 0　 zₙ₊₁ = zₙ² + c</code>
        <p>{tx('离零超过 2，就一定会越飞越远。一直留在附近的出发点，组成曼德勃罗集。')}</p>
        <p>{tx('这座岛的边界无限长。黑色表示在有限次计算里还没飞走，山崖的高度和海面的光是把逃逸时间画成的地形。')}</p>
        <p>{tx('下潜途中会换几处海岸。到了深夜，看看那些光环。从同一圈出发的珠子，跳到第 75 次时，离零一样远。')}</p>
        <p>{tx('开头的岛按小岛的比例缩放，保留了原来的方向。两处海岸相似，细节各不相同。')}</p>
      </Explain>}
    </WorldStage>
  )
}
