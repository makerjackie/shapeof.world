import './styles/MandelbrotZoom.css'
import { useEffect, useRef, useState } from 'react'
import { ArrowCounterClockwise, ArrowsInSimple, Circle, HandPointing, Info, Waves } from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { Action, Hint, StepBar, Tool, Tools, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { Explain } from '~/components/experiences/world-ui'
import { useI18n } from '~/i18n'
import { useExperienceI18n } from '~/i18n/experience'
import { useWorldReducedMotion } from '~/lib/world-motion'
import { comparison, DEEPEST, type Chapter } from './mandelbrot-model'
import { Coast, initial, type State } from './scene'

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
  const distance = unit === '厘米' || unit === '米' || unit === '公里'
  const word = beyondTrillions ? tx('千万亿年')
    : english && !distance && Number(amount) === 1 ? tx(unit).replace(/s$/, '') : tx(unit)
  const what = english ? amount + ' ' + word : (amount + word).replace(/^([\d,.]+)/, '$1 ')
  const lead = tx(distance ? '把一张 A4 纸也放大这么多，' : '如果 A4 纸也放大这么多，')
  const [before, after] = tx(distance ? '纸宽约 {n}。' : '光走完纸的短边约需 {n}。').split('{n}')
  return <>{lead}<br />{before}<strong className="mb-width">{what}</strong>{after}</>
}

export function MandelbrotZoom({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n(), calm = useWorldReducedMotion()
  const canvas = useRef<HTMLCanvasElement>(null), scene = useRef<Coast | null>(null)
  const [ui, update] = useState<State>(initial)
  const [info, setInfo] = useState(false), [failed, setFailed] = useState(false), [version, retry] = useState(0)
  const { chapter, shown, depth, moving } = ui
  const opening = chapter === 'coast' && !shown
  const [touch] = useState(() => typeof window !== 'undefined' && matchMedia('(pointer: coarse)').matches)

  useEffect(() => {
    const node = canvas.current!
    const fail = () => setFailed(true)
    const lost = (event: Event) => { event.preventDefault(); fail() }
    const restore = () => retry(i => i + 1)
    try {
      scene.current = new Coast(node, update, fail)
      setFailed(false)
      update(initial)
    } catch (error) { console.error(error); fail() }
    node.addEventListener('webglcontextlost', lost)
    node.addEventListener('webglcontextrestored', restore)
    return () => {
      node.removeEventListener('webglcontextlost', lost)
      node.removeEventListener('webglcontextrestored', restore)
      scene.current?.dispose()
      scene.current = null
    }
  }, [version])

  const go = (page: Chapter) => { setInfo(false); scene.current?.go(page) }
  const chapters = [
    { id: 'coast', label: tx('靠岸'), icon: Waves },
    { id: 'bead', label: tx('一个点'), icon: Circle },
    { id: 'dive', label: tx('一直往下'), icon: ArrowsInSimple },
  ] as const
  const steps: Step<Chapter>[] = chapters.map(({ id, label }) => ({
    id, chapter: id, title: label, enter: () => go(id), show: () => scene.current?.show(),
  }))
  const how = chapter === 'bead' ? tx('在岛上或海里点一下，选个数。')
    : chapter === 'dive' ? tx(calm ? '每点一次，放大十倍。' : '按住画面放大，松手停下。')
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
        : chapter === 'coast' ? <WorldTitle key="closer" title={tx('海湾里，还有海湾')} text={tx('再小的一段，也有走不完的弯。')} />
        : chapter === 'bead' ? <WorldTitle key="bead" title={tx(titles[ui.result])}
          text={<>{shown ? tx('每个位置都是一个数。') : how}<br />{tx('自己乘自己，再加上起点的数。')}</>}>
          {shown && <Action icon={HandPointing} outline onClick={() => scene.current?.demonstrate()}>{tx('换个例子')}</Action>}
        </WorldTitle>
        : <WorldTitle key="dive" title={tx(depth >= DEEPEST ? '到这里，还有海岸' : calm ? '点一下，再放大十倍' : ui.auto ? '点一下就停' : moving ? '松开就停' : '按住画面，一直往下')}
          text={<Paper depth={depth} />} />}
      {!failed && <>
        <Hint>{tx('地形是逃逸时间的示意')}</Hint>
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
      </Explain>}
    </WorldStage>
  )
}
