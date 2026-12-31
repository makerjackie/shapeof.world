import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ArrowClockwise,
  Cloud,
  HandPalm,
  Lightning,
  MagnifyingGlass,
  TreeStructure,
  House,
  Ear,
  Waveform,
  Umbrella,
} from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import {
  Action,
  Card,
  StepBar,
  Tool,
  Tools,
  Transport,
  WorldStage,
  WorldTitle,
  type Step,
} from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { useWorldReducedMotion } from '~/lib/world-motion'
import { useIncomingShareState, useShareableState, useShareCapture } from '~/components/experiences/useShareableState'
import { Comparison } from './comparison'
import { Storm, initial, type Readout } from './storm'
import { PHASES, type SceneId } from './view'
import { publish, restore } from './share'
import { countAt } from './sequence'
import { SOUND_SPEED } from './acoustics'
import './styles/lightning.css'

const titles = {
  cloud: '闪电真的是从天上劈下来的吗？',
  charge: '云里，冰和冰撞在一起',
  air: '走一步，停一下',
  reach: '谁能接住它？',
  return: '最亮的那一下，往上走',
  repeat: '一秒里，亮了几下？',
  thunder: '数到三，大约一公里。',
  shelter: '打雷了，往哪儿躲？',
  clear: '雨停了，先别出门',
}
const landed = {
  tree: '这次，树梢接住了它',
  tower: '这次，水塔接住了它',
  rod: '这次，避雷针接住了它',
  person: '这时候已经来不及跑了',
  soil: '这次，闪电落在空地上',
}
const captions = {
  cloud: '捏开这朵云，看看闪电从哪儿开始。',
  charge: '向上划，让风把冰晶托起来。冰晶和小冰粒一撞，就各带走一份电。',
  air: '探路的光带着负电往下走。左右拖，时间跟着走。',
  reach: '树梢和针尖也伸出了手。拖动树梢、避雷针或打伞的人。',
  return: '负电往下走。两头一接上，最亮的光就沿原路往上跑。',
  repeat: '拖过这一秒，数数它亮了几下。留意哪一下拐了弯。',
  thunder: '白点是你。点三处远近不同的地方，听雷声。',
  shelter: '拖着打伞的人，看看电往哪儿走。',
  clear: '最后一声雷过后，在屋里再等至少 30 分钟。',
}
const timing = {
  cloud: '画面含缓慢闪光',
  air: '放慢 1,000 倍 · 距离压缩',
  reach: '放慢 8,000 倍 · 人物放大',
  return: '放慢 16 万倍 · 光路加粗',
  repeat: '放慢 7 倍 · 亮光延长',
}
const closer = [
  { title: '有多快？', text: '最亮的那一下每秒跑约十万公里。光走三米的工夫，它跑一米。' },
  { title: '有多热？', text: '空气能热到约三万摄氏度。按绝对温度算，约是太阳表面的五倍。' },
  { title: '有多粗？', text: '这股滚烫的空气直径约两到四厘米。细的和一元硬币差不多宽。' },
]

const shelter = {
  house: ['进坚固的房子', '远离门窗，别碰水管和插电的电器。'],
  car: ['关好车窗，留在车里', '要选封闭的金属硬顶车。电沿车壳外面流走。'],
  tree: ['别在树下躲雨', '电能从树干跳到人身上。把人拖到安全的地方。'],
  field: ['空地上也危险', '电沿地面散开，能从一只脚流到另一只脚。'],
  river: ['快离开水边', '电能沿水面散开。听到雷声，立刻进坚固的房子。'],
}
const beats = ['一秒里，亮了几下？', '第一下', '第二下，还是这条路', '第三下，半路拐了弯', '一秒里，亮了四下']
const waiting = ['等雷声', '一秒', '两秒', '三秒', '四秒', '五秒', '六秒', '七秒', '八秒', '九秒', '十秒']
function caption(s: Readout) {
  if (s.phase === 'shelter') return shelter[s.spot][1]
  if (s.phase === 'charge' && s.charge > 0.59) return '轻的冰晶往上飘，重的冰粒往下落。云底的电越攒越多。'
  if (s.phase === 'thunder' && s.attempts >= 3 && s.heard)
    return '近处一声脆响，远处滚过一长串。闪电每一段的声音都要走到你这里。'
  if (s.phase !== 'reach') return captions[s.phase]
  if (s.winner === 'person' || s.held === 'person' || s.last === 'person') return '田里和树下都危险。听到雷声就进坚固的建筑。'
  if (s.held === 'rod') return '把针挪上屋顶。往上拉，针就会变高。'
  if (s.held === 'tree') return '往上拉高树梢。松开手，看谁先接上。'
  if (s.trails.length) return '淡线是上几次接通的路。高处更容易接上，落点却不总相同。'
  return captions.reach
}
function heading(s: Readout) {
  if (s.winner) return landed[s.winner]
  if (s.phase === 'repeat') return beats[countAt(s.progress)]
  if (s.phase === 'shelter') return shelter[s.spot][0]
  return titles[s.phase]
}
function Cue({ s, calm }: { s: Readout; calm: boolean }) {
  const tx = useExperienceI18n()
  if (s.phase === 'charge')
    return (
      <p className="lt-time lt-ice">
        <span>{tx('冰晶带正电')}</span>
        <span>{tx('冰粒带负电')}</span>
        <span>{tx('放大示意')}</span>
      </p>
    )
  if (s.phase === 'thunder') {
    const elapsed = Math.floor(Math.max(0, s.seconds)),
      distance = Math.round(SOUND_SPEED * s.delay)
    return (
      <div className="lt-count" role="status">
        <strong>{s.heard ? tx('雷到了') : elapsed < waiting.length ? tx(waiting[elapsed]) : elapsed + ' ' + tx('秒')}</strong>
        {s.heard && (
          <span>
            {s.delay.toFixed(1)} {tx('秒')} · {distance} {tx('米')}
          </span>
        )}
      </div>
    )
  }
  if (s.phase === 'shelter') return <p className="lt-time">{tx('拖到另一处 · 电流示意')}</p>
  if (s.phase === 'clear') return null
  const note = calm && s.phase === 'repeat' ? '放慢 24 倍 · 亮光延长' : timing[s.phase]
  return <p className="lt-time">{tx(note)}</p>
}
export function worldRenderer({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n(),
    calm = useWorldReducedMotion()
  const incoming = useIncomingShareState()
  const [start] = useState(() => restore(incoming))
  const canvas = useRef<HTMLCanvasElement>(null),
    storm = useRef<Storm | null>(null)
  const [s, set] = useState<Readout>(() => initial(start))
  const [detail, show] = useState(start.detail),
    [broken, fail] = useState(false)
  useShareableState({ state: publish({ ...s, detail }), summary: tx(heading(s)) })
  useShareCapture(useCallback(() => storm.current?.snapshot() ?? null, []))
  useEffect(() => {
    try {
      storm.current = new Storm(canvas.current!, calm, set, start)
    } catch (error) {
      console.error(error)
      fail(true)
    }
    return () => {
      storm.current?.dispose()
      storm.current = null
    }
  }, [start])
  useEffect(() => {
    storm.current?.reduce(calm)
  }, [calm])
  useEffect(() => {
    controls.completeOnboarding()
  }, [controls])
  const { phase, winner } = s,
    opening = phase === 'cloud',
    danger = winner === 'person'
  useEffect(() => {
    if (phase !== 'return') show(-1)
  }, [phase])
  const steps: Step<SceneId>[] = PHASES.map((id) => ({
    id,
    chapter: id === 'cloud' ? 'charge' : id === 'clear' ? 'shelter' : id,
    title: tx(titles[id]),
    enter: () => {
      show(-1)
      storm.current?.go(id)
    },
    show: ['charge', 'reach', 'thunder', 'shelter'].includes(id) ? () => storm.current?.demonstrate() : undefined,
    // Let each new sound flight restart the kit's guide timer, including
    // the near example while there is still a third one to hear.
    seconds: id === 'repeat' ? (calm ? 25 : 8) : id === 'thunder' ? s.delay + 4.5 : 5,
  }))
  const copy = tx(caption(s))
  const hint =
    s.keys && phase === 'reach'
      ? tx('1 避雷针 · 2 树 · 3 人 · 方向键移动') + ' · ' + tx({ rod: '避雷针', tree: '树', person: '人' }[s.keys])
      : ''
  return (
    <WorldStage id="lightning" label={tx('闪电怎么找到地面')} controls={controls} shade="none">
      <canvas className="lt-world" ref={canvas} tabIndex={0} data-view={phase} aria-label={tx(titles[phase]) + ' ' + copy} />
      {detail < 0 && (
        <WorldTitle
          key={phase}
          opening={opening}
          title={tx(heading(s))}
          text={opening ? copy : copy.replace(/。(?!$)/, '。\n')}
          more={<Cue s={s} calm={calm} />}
        >
          {hint && <span className="lt-keys">{hint}</span>}
          {phase === 'air' && (
            <Action outline icon={ArrowClockwise} onClick={() => storm.current?.repeat()}>
              {tx('换一条路')}
            </Action>
          )}
          {phase === 'reach' &&
            (danger ? (
              <Action outline icon={Umbrella} onClick={() => storm.current?.go('shelter')}>
                {tx('去看躲哪儿')}
              </Action>
            ) : (
              <Action outline icon={ArrowClockwise} onClick={() => storm.current?.repeat()}>
                {tx('再放一次')}
              </Action>
            ))}
          {phase === 'return' && (
            <Action outline icon={MagnifyingGlass} onClick={() => show(0)}>
              <span className="lt-long">{tx('多快，多热，多粗？')}</span>
              <span className="lt-brief">{tx('比一比')}</span>
            </Action>
          )}
        </WorldTitle>
      )}
      {phase === 'repeat' && (
        <Transport
          label={tx('把一秒摊开')}
          value={s.progress}
          onChange={(p) => storm.current?.seek(p)}
          start="0"
          readout={s.progress.toFixed(3) + ' ' + tx('秒')}
          playing={s.playing}
          playLabel={tx(s.playing ? '暂停' : '播放')}
          onPlay={() => storm.current?.toggle()}
        />
      )}
      {phase === 'return' && (
        <Tools>
          <Tool icon={ArrowClockwise} label={tx('重看那一下')} onClick={() => storm.current?.repeat()} />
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
        shown={s.tried || danger}
        chapters={[
          { id: 'charge', label: tx('攒电'), icon: Cloud },
          { id: 'air', label: tx('探路'), icon: TreeStructure },
          { id: 'reach', label: tx('伸手'), icon: HandPalm },
          { id: 'return', label: tx('接上'), icon: Lightning },
          { id: 'repeat', label: tx('再来几次'), icon: Waveform },
          { id: 'thunder', label: tx('数雷声'), icon: Ear },
          { id: 'shelter', label: tx('躲哪儿'), icon: House },
        ]}
      />
    </WorldStage>
  )
}
