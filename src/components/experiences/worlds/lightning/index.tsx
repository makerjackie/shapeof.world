import { useEffect, useRef, useState } from 'react'
import { ArrowClockwise, Cloud, HandPalm, Lightning, MagnifyingGlass, TreeStructure } from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { Action, Card, StepBar, Tool, Tools, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { useWorldReducedMotion } from '~/lib/world-motion'
import { Comparison } from './comparison'
import { Storm, type Readout } from './storm'
import type { SceneId } from './view'
import './styles/lightning.css'

const titles = {
  cloud: '闪电真的是从天上劈下来的吗？',
  air: '走一步，停一下',
  reach: '谁能接住它？',
  return: '最亮的那一下，往上走',
}
const landed = {
  tree: '这次，树梢接住了它',
  tower: '这次，水塔接住了它',
  rod: '这次，避雷针接住了它',
  person: '这次，闪电击中了人',
  soil: '这次，闪电落在空地上',
}
const captions = {
  cloud: '多数闪电留在云里，也有的从高塔往上走。',
  air: '看一次常见的负地闪，负电正往下探。左右拖动，时间就跟着走。',
  reach: '针尖和树梢也在往上探。拖动避雷针、树梢或田里的人。',
  return: '先导把负电送向地面。接通后，明亮的回击沿原路奔回云里。',
}
const timing = {
  cloud: '画面含缓慢闪光',
  air: '放慢 1,000 倍 · 距离压缩',
  reach: '放慢 8,000 倍 · 人物放大',
  return: '放慢 16 万倍 · 通道加粗',
}
const closer = [
  { title: '有多快？', text: '这道回击每秒跑约十万公里。光走三米的工夫，它能跑一米。' },
  { title: '有多热？', text: '空气能热到约三万摄氏度。按绝对温度算，约是太阳表面的五倍。' },
  { title: '有多粗？', text: '滚烫的通道直径约两到四厘米，小的和一元硬币差不多宽。' },
]

export function worldRenderer({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n(),
    calm = useWorldReducedMotion()
  const canvas = useRef<HTMLCanvasElement>(null),
    storm = useRef<Storm | null>(null)
  const [s, set] = useState<Readout>({ phase: 'cloud', tried: false, history: 0 })
  const [detail, show] = useState(-1),
    [broken, fail] = useState(false)
  useEffect(() => {
    try {
      storm.current = new Storm(canvas.current!, calm, set)
    } catch (error) {
      console.error(error)
      fail(true)
    }
    return () => {
      storm.current?.dispose()
      storm.current = null
    }
  }, [])
  useEffect(() => {
    storm.current?.reduce(calm)
  }, [calm])
  useEffect(() => {
    controls.completeOnboarding()
  }, [controls])
  const ids: SceneId[] = ['cloud', 'air', 'reach', 'return']
  const steps: Step<SceneId>[] = ids.map((id) => ({
    id,
    chapter: id,
    title: tx(titles[id]),
    enter: () => {
      show(-1)
      storm.current?.go(id)
    },
    show: id === 'reach' ? () => storm.current?.demonstrate() : undefined,
  }))
  const { phase, winner } = s,
    opening = phase === 'cloud'
  const title = winner ? landed[winner] : titles[phase]
  const text =
    phase === 'reach' && (winner === 'person' || s.held === 'person' || s.lastMoved === 'person')
      ? '雷雨时，田里和树下都危险。听到雷声就进坚固的建筑。'
      : s.held === 'rod'
        ? '把针挪上屋顶。往上拉，针就会变高。'
        : s.held === 'tree'
          ? '往上拉高树梢。松开手，看谁先接上。'
          : s.history && phase === 'reach'
            ? '淡线是上几次接通的路。高处更容易接上，落点却不总相同。'
            : captions[phase]
  const copy = tx(text)
  return (
    <WorldStage id="lightning" label={tx('闪电怎么找到地面')} controls={controls} shade="none">
      <canvas className="lt-world" ref={canvas} data-view={phase} aria-label={tx('夏夜的村庄和上空的雷云')} />
      {detail < 0 && (
        <WorldTitle
          key={phase}
          opening={opening}
          title={tx(title)}
          text={opening ? copy : copy.replace(/。(?!$)/, '。\n')}
          more={<p className="lt-time">{tx(timing[phase])}</p>}
        >
          {phase === 'air' && (
            <Action outline icon={ArrowClockwise} onClick={() => storm.current?.repeat()}>
              {tx('换一条路')}
            </Action>
          )}
          {phase === 'reach' && (
            <Action outline icon={ArrowClockwise} onClick={() => storm.current?.repeat()}>
              {tx('再放一次')}
            </Action>
          )}
          {phase === 'return' && (
            <Action outline icon={MagnifyingGlass} onClick={() => show(0)}>
              <span className="lt-long">{tx('多快，多热，多粗？')}</span>
              <span className="lt-brief">{tx('比一比')}</span>
            </Action>
          )}
        </WorldTitle>
      )}
      {phase === 'return' && (
        <Tools>
          <Tool icon={ArrowClockwise} label={tx('重看回击')} onClick={() => storm.current?.repeat()} />
        </Tools>
      )}
      {detail >= 0 && (
        <Card
          kicker={tx(timing.return)}
          title={tx(closer[detail].title)}
          onClose={() => show(-1)}
          closeLabel={tx('关闭')}
          onPrevious={() => show((detail + 2) % 3)}
          onNext={() => show((detail + 1) % 3)}
          previousLabel={tx('上一个')}
          nextLabel={tx('下一个')}
        >
          <Comparison detail={detail} />
          <p>{tx(closer[detail].text)}</p>
        </Card>
      )}
      {broken && <p className="lt-error">{tx('这个世界需要浏览器支持三维图形。')}</p>}
      <StepBar
        world="lightning"
        steps={steps}
        label={tx('看闪电怎样落地')}
        now={phase}
        shown={s.tried}
        chapters={[
          { id: 'cloud', label: tx('雷云'), icon: Cloud },
          { id: 'air', label: tx('探路'), icon: TreeStructure },
          { id: 'reach', label: tx('伸手'), icon: HandPalm },
          { id: 'return', label: tx('接上'), icon: Lightning },
        ]}
      />
    </WorldStage>
  )
}
