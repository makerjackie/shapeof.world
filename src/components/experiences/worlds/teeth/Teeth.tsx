import { useCollector } from '~/components/cabinet/collect'
import { useCorrectAnswer } from '~/components/experiences/world-kit/feedback'
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ArrowCounterClockwise,
  ArrowsInLineVertical,
  DropHalf,
  HourglassMedium,
  Info,
  MapPin,
  Scissors,
  Sparkle,
  StackSimple,
  Stethoscope,
  Tooth,
} from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareableState } from '~/components/experiences/useShareableState'
import {
  Action,
  Card,
  Hint,
  MoreSteps,
  Pin,
  StepBar,
  Tool,
  Tools,
  Transport,
  WorldStage,
  WorldTitle,
  type Step,
} from '~/components/experiences/world-kit'
import { Explain } from '~/components/experiences/world-ui'
import { useI18n } from '~/i18n'
import { useExperienceI18n } from '~/i18n/experience'
import { markWorldSound } from '~/lib/app-bridge'
import { encodeShareState, readBoolean, SHARE_STATE_PARAM } from '~/lib/share-state'
import { worldPath } from '~/lib/world-urls'
import { isWorldPaused } from '~/lib/world-playback'
import { useWorldReducedMotion } from '~/lib/world-motion'
import { Scene } from './Scene'
import { PitRulers, WidthResult, mm } from './Prediction'
import { landmarks } from './exhibit'
import { useFoley, type FoleyCue } from './foley'
import { canClose, demos, explain, guidedVisit, heading, repeatable, track, waitsForDemo } from './guide'
import {
  CHAPTERS,
  ENTRANCE,
  NEUTRAL,
  PLACED,
  SEATED,
  EXTRAS,
  itinerary,
  WIDTH_RANGE,
  arrive,
  clamp,
  compareWidth,
  decayStage,
  publish,
  restore,
  snapWidth,
  type Chapter,
  type Part,
  type Shot,
  type Visit,
} from './model'
import { anatomy, chapters, scenes } from './story'
import './styles/teeth.css'

const glyph = { look: Tooth, inside: StackSimple, decay: HourglassMedium, repair: Stethoscope, bite: ArrowsInLineVertical }
const kickers = { look: '微距观察', inside: '牙体结构', decay: '蛀牙示意', repair: '修复示例', bite: '牙列示意' }
const voices: Partial<Record<Part, FoleyCue>> = {
  dentin: 'dentin',
  pulp: 'pulp',
  canal: 'pulp',
  mb: 'pulp',
  ml: 'pulp',
  d: 'pulp',
  nerve: 'pulp',
  cementum: 'root',
  ligament: 'root',
  bone: 'root',
  lesion: 'decay',
  resin: 'fill',
  porcelain: 'crown',
  fixture: 'implant',
  abutment: 'implant',
}
const articles = [
  ['解剖与结构', 'https://www.mouthhealthy.org/all-topics-a-z/tooth'],
  ['髓室位置测量', 'https://pubmed.ncbi.nlm.nih.gov/25146010/'],
  ['蛀牙与再矿化', 'https://www.nidcr.nih.gov/health-info/tooth-decay/more-info/tooth-decay-process'],
  ['补牙', 'https://www.nidcr.nih.gov/health-info/dental-fillings'],
  ['根管治疗', 'https://www.aae.org/patients/root-canal-treatment/what-is-a-root-canal/'],
  ['牙冠修复', 'https://www.mouthhealthy.org/all-topics-a-z/crowns'],
  ['牙尖与咬合', 'https://www.ncbi.nlm.nih.gov/books/NBK570625/'],
  ['种植修复', 'https://www.fda.gov/medical-devices/dental-devices/dental-implants-what-you-should-know'],
]
type Run = { shot: Shot; from: number; to: number; elapsed: number; seconds: number; again: boolean }

export function Teeth({ controls }: { controls: ExperienceControls }) {
  const { locale } = useI18n()
  const tx = useExperienceI18n(),
    incoming = useIncomingShareState(),
    reduced = useWorldReducedMotion()
  const [initial] = useState(() => restore(incoming))
  const [v, setVisit] = useState(initial.visit),
    [hand, setHand] = useState(initial.view)
  const [labels, setLabels] = useState(initial.labels),
    [guide, setGuide] = useState(false)
  const [reset, setReset] = useState(0),
    [playing, setPlaying] = useState(false)
  const run = useRef<Run | null>(null),
    last = useRef(v.value)
  const { play, silence } = useFoley()
  const { shot, part } = v,
    opening = shot === 'pit' || shot === 'whole',
    predicting = shot === 'predict' && !v.done,
    result = shot === 'predict' && v.done && v.value >= 0.999,
    { chapter } = scenes[shot],
    title = heading(v)
  const matched = compareWidth(v.guess) === 0
  useCorrectAnswer(result, matched)
  const pins = landmarks(v),
    focus = part ? anatomy[part] : null,
    progress = track(v)
  const cue = useCallback(
    (id: Shot, t: number) => {
      const prev = last.current
      const passed = (point: number) => prev < point && t >= point
      if (id === 'slice' || id === 'canals') play('slice', Math.min(0.74, 0.19 + Math.abs(t - prev) * 4))
      if (id === 'predict') {
        if (passed(0.999)) {
          if (!matched) play('dentin')
        } else if (Math.abs(t - prev) > 0.0001) play('slice', 0.32)
      }
      if (id === 'cavity' && decayStage(t) !== decayStage(prev)) play('decay', 0.68)
      if (id === 'filling' && passed(PLACED)) play('fill')
      if (id === 'endo' && passed(0.09)) play('clean')
      if (id === 'endo' && passed(0.63)) play('seal', 0.77)
      if (id === 'endo' && passed(0.97)) play('fill')
      if (id === 'cap' && passed(SEATED.cap)) play('crown')
      if (id === 'implant') {
        if (passed(0.35) || passed(0.65)) play('implant')
        if (passed(SEATED.implant)) play('crown')
      }
      if ((id === 'arches' || id === 'contact') && passed(0.985)) play('bite')
      if (id === 'mineral' && passed(0.67)) play('enamel', 0.5)
      last.current = t
    },
    [play, matched],
  )

  const stop = useCallback(() => {
    run.current = null
    setPlaying(false)
  }, [])
  const move = useCallback(
    (id: Shot, t: number) => {
      cue(id, t)
      setVisit((s) =>
        s.shot !== id ? s : { ...s, value: t, done: true, part: null, through: false, section: id === 'slice' || s.section },
      )
    },
    [cue],
  )
  const collector = useCollector()
  const manual = (t: number) => {
    if (shot === 'slice' && v.value < .995 && t >= .995 && collector.manual) void collector.give({ id: 'teeth' })
    stop()
    move(shot, t)
  }
  const predict = (width: number) => {
    if (!predicting) return
    const guess = snapWidth(width)
    if (guess !== v.guess) play('enamel', 0.32)
    setVisit((s) => s.shot === 'predict' && !s.done ? { ...s, guess, part: null } : s)
  }
  const demonstrate = (state: Visit, full = false) => {
    const id = state.shot,
      seconds = repeatable[id] ?? 3
    if (!reduced && (id === 'slice' || id === 'canals' || id === 'predict')) markWorldSound()
    // Mechanical parts move apart before re-seating. A disease timeline
    // restarts at its first frame to avoid suggesting that a cavity heals.
    const reversible = ['arches', 'contact', 'cap', 'implant', 'filling', 'canals', 'slice'].includes(id)
    const again = reversible && (full || state.value > 0.989) && state.value > 0.04
    const from = again ? state.value : full || state.value > 0.989 ? 0 : state.value
    last.current = from
    const next = { ...state, part: null, value: from, done: true, through: false, section: id === 'slice' || state.section }
    if (reduced) {
      stop()
      cue(id, 1)
      setVisit({ ...next, value: 1 })
      return
    }
    run.current = {
      shot: id,
      from,
      to: again ? 0 : 1,
      elapsed: 0,
      again,
      seconds: again ? 1.16 : seconds * Math.max(0.24, 1 - from),
    }
    setVisit(next)
    setPlaying(true)
  }
  useEffect(() => {
    if (!playing || guide) return
    let id = 0,
      prev = 0
    const tick = (time: number) => {
      const r = run.current
      if (!r) return
      if (prev && !document.hidden && !isWorldPaused()) {
        r.elapsed += Math.min(0.065, (time - prev) / 1000)
        const p = clamp(r.elapsed / r.seconds)
        const m = r.shot === 'cavity' || r.shot === 'endo' ? p : p * p * (3 - 2 * p)
        move(r.shot, r.from + (r.to - r.from) * m)
        if (p === 1) {
          if (!r.again) {
            stop()
            return
          }
          run.current = { ...r, elapsed: 0, again: false, from: 0, to: 1, seconds: repeatable[r.shot] ?? 3 }
        }
      }
      prev = time
      id = requestAnimationFrame(tick)
    }
    id = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(id)
  }, [playing, move, stop, guide])
  useEffect(() => {
    if (reduced) stop()
  }, [reduced, stop])

  function enter(id: Shot) {
    stop()
    silence()
    const next = arrive(id)
    if (id === 'contact') next.value = shot === 'arches' ? v.value : 0
    last.current = next.value
    // Let the four processes play on arrival. Direct links restore their
    // exact frame, and only the width question waits for a guess.
    if (id === 'cavity' || id === 'filling' || id === 'endo' || id === 'contact') {
      if (id === 'cavity') next.value = 0
      demonstrate(next)
    } else setVisit(next)
    setHand(NEUTRAL)
    setGuide(false)
    setReset((n) => n + 1)
    play('zoom', 0.77)
  }
  function pick(id: Part | null) {
    if (id) {
      stop()
      play(voices[id] ?? 'enamel', 0.76)
    }
    setVisit((s) => ({ ...s, part: id === s.part ? null : id }))
  }
  function cycle(by: number) {
    if (!part) return
    const i = pins.indexOf(part)
    pick(pins[(i + by + pins.length) % pins.length])
  }
  function section() {
    stop()
    if (shot === 'slice') {
      const to = v.value < 0.45 ? 1 : 0
      setVisit((s) => ({ ...s, part: null, section: true }))
      if (reduced) move(shot, to)
      else {
        run.current = { shot, from: v.value, to, again: false, elapsed: 0, seconds: 0.38 + 0.7 * Math.abs(v.value - to) }
        setPlaying(true)
      }
    } else if (shot === 'endo' && v.value >= 0.999 && v.section && !v.through) {
      setVisit((s) => ({ ...s, part: null, through: true, done: true }))
    } else setVisit((s) => ({ ...s, part: null, section: !s.section, through: false }))
    play('slice', 0.83)
  }

  const more = EXTRAS.map(id => ({ id, title: tx(scenes[id].title), enter: () => enter(id) }))
  const steps: Step<Chapter>[] = itinerary(shot).map((id) => ({
    id,
    chapter: scenes[id].chapter,
    title: tx(scenes[id].title),
    enter: () => enter(id),
    show: waitsForDemo(id) ? () => demonstrate(guidedVisit(v), id === 'mineral') : undefined,
    seconds: Math.max(6, (demos[id] ?? 0) + 2.4),
  }))
  const summary = part ? tx(anatomy[part].name) : tx(title)
  const detail = shot === 'predict' && v.guess !== null
    ? tx('预测') + ' ' + mm(v.guess)
    : progress?.readout ? tx(progress.readout) : ''
  useShareableState({
    state: publish(v, hand, labels),
    summary: [summary, detail].filter(Boolean).join(' · '),
  })
  const closed = shot === 'slice' ? v.value < 0.45 : !v.section
  const showThird = shot === 'endo' && v.value >= 0.999 && v.section && !v.through
  const clickable = canClose(shot) || shot === 'contact'
  const nextBite = () => {
    const query = new URLSearchParams({ [SHARE_STATE_PARAM]: encodeShareState({ step: 'trace', t: 0 }) })
    if (typeof window !== 'undefined' && readBoolean(Object.fromEntries(new URLSearchParams(window.location.search)), 'qa', false)) query.set('qa', '1')
    return worldPath('digestion', locale) + '?' + query
  }
  const kicker = shot === 'implant' ? '缺牙修复示例' : kickers[chapter]
  return (
    <WorldStage id="teeth" label={tx('拆开一口牙')} controls={controls} shade="none">
      <Scene
        visit={v}
        initial={hand}
        reset={reset}
        reduced={reduced}
        paused={guide}
        labels={labels}
        play={play}
        onPick={pick}
        onHand={setHand}
        onSlide={manual}
        onPredict={predict}
        onHold={stop}
      />
      <div
        className="teeth-field"
        data-scene={shot}
        data-stat={v.value.toFixed(3)}
        data-section={v.section}
        data-through={v.through}
        data-playing={playing}
        data-protect={v.protect}
        data-predict={shot === 'predict' ? (predicting ? 'guess' : result ? 'result' : 'cut') : undefined}
        data-guess={v.guess ?? undefined}
        data-experience-overlay="true"
      >
        {/* A retry must not inherit the last section's projected positions while the camera returns. */}
        {labels && shot === 'predict' && !part && <PitRulers key={reset} {...v} />}
        {labels && shot === 'slice' && !part && (
          <div className="teeth-gauge" hidden aria-hidden="true">
            <span>{tx('约 4.8 毫米')}</span>
          </div>
        )}
        {labels &&
          !opening &&
          !part &&
          pins.map((id) => (
            <div key={id} className="teeth-anchor" data-tooth-pin={id} hidden>
              <Pin always label={tx(shot === 'contact' ? '下磨牙颊沟' : anatomy[id].name)} onClick={() => pick(id)} />
            </div>
          ))}
      </div>
      {!focus && result && <WidthResult guess={v.guess} retry={() => enter('predict')} />}
      {!focus && !result && (
        <WorldTitle
          key={shot}
          className="teeth-words"
          opening={opening}
          kicker={opening ? tx('下颌第一恒磨牙') : shot === 'predict' ? tx('洞宽示意') : tx(kicker)}
          title={tx(title)}
          text={tx(explain(v)).replace('{w}', mm(ENTRANCE.mm))}
        >
          {shot === 'pit' && <MoreSteps title={tx('还想看')} steps={more} />}
          {shot === 'predict' && (
            predicting ? (
              <Action outline icon={Scissors} onClick={() => demonstrate(v)}>
                {tx(v.guess === null ? '剖开看看' : '剖开核对')}
              </Action>
            ) : (
              <Action outline icon={ArrowCounterClockwise} onClick={() => enter('predict')}>
                {tx('再猜一次')}
              </Action>
            )
          )}
          {clickable &&
            (shot === 'mineral' ? (
              <Action
                outline
                icon={v.protect ? DropHalf : Sparkle}
                onClick={() => {
                  play('enamel')
                  demonstrate({ ...v, protect: !v.protect }, true)
                }}
              >
                {tx(v.protect ? '看反复产酸' : '看矿物质回补')}
              </Action>
            ) : shot === 'contact' ? (
              <>
                <MoreSteps title={tx('还想看')} steps={more} />
                <a className="teeth-meal" href={nextBite()}>{tx('跟一口面往下走')} →</a>
              </>
            ) : (
              <Action outline icon={showThird ? StackSimple : Scissors} onClick={section}>
                {tx(showThird ? '找第三条根管' : closed ? '回到剖面' : '查看外表')}
              </Action>
            ))}
        </WorldTitle>
      )}
      {part && focus && (
        <Card
          title={tx(focus.name)}
          kicker={tx('科普示意')}
          closeLabel={tx('关闭')}
          onClose={() => pick(null)}
          onPrevious={pins.length > 1 ? () => cycle(-1) : undefined}
          onNext={pins.length > 1 ? () => cycle(1) : undefined}
          previousLabel={tx('上一个部位')}
          nextLabel={tx('下一个部位')}
        >
          <p>
            {tx(
              predicting && part === 'lesion'
                ? '这个小洞是长期变化的示例。改变预测时，洞口和里面的形状都不变。'
                : shot === 'endo' && part === 'resin'
                ? '橙色材料封闭根管，牙色材料填补髓室和咬合面上的开口。实际颜色和修复方式会有差异。'
                : focus.text,
            )}
          </p>
        </Card>
      )}
      {predicting && (
        <Transport
          {...WIDTH_RANGE}
          label={tx('预测内部洞宽')}
          start={tx('预测')}
          value={v.guess ?? ENTRANCE.mm}
          readout={mm(v.guess ?? ENTRANCE.mm)}
          onChange={predict}
        />
      )}
      {!predicting && progress && (
        <Transport
          label={tx(progress.label)}
          step={shot === 'predict' ? 0.01 : undefined}
          value={v.value}
          onChange={manual}
          onPlay={() => (playing ? stop() : demonstrate(v))}
          playing={playing}
          playLabel={tx(playing ? '暂停演示' : '播放演示')}
          start={tx(progress.start)}
          end={progress.end ? tx(progress.end) : undefined}
          readout={progress.readout ? tx(progress.readout) : undefined}
          note={progress.note ? tx(progress.note) : undefined}
        />
      )}
      <StepBar
        world="teeth"
        label={tx('选择章节')}
        steps={steps}
        now={shot}
        shown={v.done}
        chapters={CHAPTERS.map((id) => ({ id, label: tx(chapters[id]), icon: glyph[id] }))}
      />
      {!progress && !part && shot !== 'pit' && <Hint>{opening ? tx('拖动旋转 · 双指或滚轮缩放') : tx('轻点模型看结构')}</Hint>}
      <Tools>
        {!opening && (
          <Tool
            icon={MapPin}
            label={tx(labels ? '隐藏标记' : '显示标记')}
            pressed={labels}
            onClick={() => setLabels((s) => !s)}
          />
        )}
        <Tool
          icon={ArrowCounterClockwise}
          label={tx('复原这一步')}
          onClick={() => {
            setLabels(true)
            enter(shot)
          }}
        />
        <Tool icon={Info} label={tx('模型说明与依据')} onClick={() => setGuide(true)} />
      </Tools>
      {guide && (
        <Explain title={tx('模型说明与依据')} closeLabel={tx('关闭')} onClose={() => setGuide(false)}>
          <p>
            {tx('牙冠宽约 11 毫米，冠高约 7.5 毫米，根长约 14 毫米。剖面沿根管略弯，血管、神经和牙周膜为便于辨认而加粗。')}
          </p>
          <p>{tx('滑杆只控制演示。四种修复分别举例，可以组合使用。种植示例从缺牙开始，省略手术和愈合过程。')}</p>
          <p>{tx('洞宽取自同一模型的中央剖面，在洞口和下方 1.5 毫米处量两壁间距。褐色还包括周围受影响的组织。')}</p>
          <p>{tx('结构和进程为教学示意。牙齿形态和病程因人而异，诊断与治疗选择需要牙医检查。')}</p>
          <p className="teeth-citations">
            {articles.map(([name, url]) => (
              <a key={url} href={url} target="_blank" rel="noreferrer">
                {tx(name)} ↗
              </a>
            ))}
          </p>
        </Explain>
      )}
    </WorldStage>
  )
}
