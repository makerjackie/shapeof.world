import { ArrowCounterClockwise, ArrowsHorizontal, PictureInPicture, Scroll, Spiral } from '@phosphor-icons/react'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useShareCapture } from '~/components/experiences/useShareableState'
import { Action, Hint, StepBar, Tool, Tools, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { CHAPTERS, createComplexScene, type Chapter } from './complex-scene'
import './styles/ComplexMapping.css'

const id = 'complex-mapping'

export function ComplexMapping({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n()
  const canvas = useRef<HTMLCanvasElement>(null)
  const scene = useRef<ReturnType<typeof createComplexScene> | null>(null)
  const [chapter, setChapter] = useState<Chapter>('walk')
  const [shown, setShown] = useState(false)
  const [failure, setFailure] = useState(false)
  const [tall, setTall] = useState(false)
  useShareCapture(useCallback(() => scene.current?.capture() ?? null, []))

  useEffect(() => { controls.completeOnboarding() }, [controls])
  useEffect(() => {
    const node = canvas.current
    if (!node) return
    const fail = (error: unknown) => {
      console.error('Could not display the canal print', error)
      setFailure(true)
    }
    const resize = new ResizeObserver(() => setTall(node.clientWidth < .9 * node.clientHeight))
    resize.observe(node)
    try { scene.current = createComplexScene(node, setShown, fail) } catch (error) { fail(error) }
    return () => { resize.disconnect(); scene.current?.dispose(); scene.current = null }
  }, [])

  const enter = (step: Chapter) => {
    setChapter(step)
    setShown(false)
    scene.current?.enter(step)
  }
  const opening = chapter === 'walk'
  const title = tx('这条街，怎么走进了自己里面？')
  const words = opening
    ? { title, text: tx('窗边的孩子，也在看这幅画。') }
    : chapter === 'unfold'
      ? shown
        ? { title: tx('灯笼一样大了'), text: tx('外一层的灯笼，原来有里一层的六倍宽。越靠近画心，纸撑得越开。') }
        : { title: tx('把这条街摊平'), text: tall ? tx('抓住下方的切口，往上推。') : tx('抓住左边的切口，往右拉。') }
      : shown
        ? { title: tx('画心里，还是这条街'), text: tx('埃舍尔在《画廊》中央留了白。46 年后，数学家和画师补画了一个版本。') }
        : { title: tx('错开一格，卷回去'), text: tall ? tx('往下拉，看斜过的街道怎样接上。') : tx('往左推，看斜过的街道怎样接上。') }

  const labels = { walk: tx('走进画里'), unfold: tx('摊平'), roll: tx('卷回去') }
  const icons = { walk: PictureInPicture, unfold: ArrowsHorizontal, roll: Spiral }
  const steps: Step<Chapter>[] = CHAPTERS.map(step => ({
    id: step, chapter: step, title: labels[step], enter: () => enter(step),
    show: step === 'walk' ? undefined : () => scene.current?.finish(),
  }))

  return (
    <WorldStage id={id} label={title} controls={controls} shade="none">
      <div className="cm-studio">
        <canvas ref={canvas} className="cm-paper" tabIndex={0}
          aria-label={tx('江南画铺。上下拖动或双指缩放走进画中，拖动纸边摊平或卷回。')} />
        {failure && <p className="cm-failure" role="alert">{tx('画面暂时无法显示，请刷新页面重试。')}</p>}
      </div>
      <WorldTitle key={chapter + shown} opening={opening} title={words.title} text={words.text}>
        {chapter === 'roll' && shown && (
          <Action outline icon={Scroll} onClick={() => scene.current?.alternate()}>{tx('换个扣法')}</Action>
        )}
      </WorldTitle>
      {opening && <Hint>{tall ? tx('双指张开，走进画里') : tx('向上推或滚动，走进画里')}</Hint>}
      {chapter === 'unfold' && shown && <Hint>{tall ? tx('往下拉，慢慢收回') : tx('往左推，慢慢收回')}</Hint>}
      {chapter === 'roll' && shown && <Hint>{tx('拖动放大的方格，直角还在')}</Hint>}
      <Tools>
        <Tool icon={ArrowCounterClockwise} label={tx('重来')} onClick={() => enter(chapter)} />
      </Tools>
      <StepBar world={id} label={tx('摆弄这幅画')} steps={steps} now={chapter} shown={shown}
        chapters={CHAPTERS.map(key => ({ id: key, label: labels[key], icon: icons[key] }))} />
    </WorldStage>
  )
}
