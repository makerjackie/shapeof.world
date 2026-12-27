import { useEffect, useReducer, useState } from 'react'
import {
  ArrowCounterClockwise,
  ArrowsLeftRight,
  Basket,
  ClockClockwise,
  Crosshair,
  Eye,
  Info,
  MapPin,
  Pause,
  Play,
  Receipt,
  SlidersHorizontal,
  Stack,
  Storefront,
  Truck,
} from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareableState } from '~/components/experiences/useShareableState'
import {
  Action,
  Card,
  Hint,
  Pin,
  StepBar,
  Tool,
  Tools,
  Transport,
  WorldStage,
  WorldTitle,
  type Step,
} from '~/components/experiences/world-kit'
import { useI18n } from '~/i18n'
import { useExperienceI18n } from '~/i18n/experience'
import { clock, type Plan } from './model'
import {
  type MarketSession,
  readMarketSession,
  SHOTS,
  RATES,
  demonstration,
  film,
  manage,
  needsScrub,
  type ReplayVisit,
  type ScenePin,
  type Shot,
} from './tour'
import { Scene } from './Scene'
import { useMarketSound, type MarketCue } from './sound'
import { STORY, DETAIL } from './copy'
import { Breakdown, Comparison, FactCard, FlowReadout, LiveDay, Method, PlanControls } from './Reports'
import './styles/supermarket.css'

const CHAPTERS = [
  { id: 'milk', icon: Basket, label: '一盒奶' },
  { id: 'back', icon: Truck, label: '后场' },
  { id: 'floor', icon: Storefront, label: '卖场' },
  { id: 'operate', icon: SlidersHorizontal, label: '经营' },
  { id: 'close', icon: Receipt, label: '日结' },
] as const
type Chapter = (typeof CHAPTERS)[number]['id']
const chapter: Record<Shot, Chapter> = {
  take: 'milk',
  rewind: 'milk',
  dock: 'back',
  cold: 'back',
  restock: 'back',
  store: 'floor',
  gap: 'floor',
  layout: 'operate',
  supply: 'operate',
  queue: 'operate',
  day: 'operate',
  result: 'close',
}
const switches = { layout: 'bay', supply: 'every', queue: 'lanes' } as const
const replayTitle = '重看取奶'

function Station({ session: v }: { session: MarketSession }) {
  const tx = useExperienceI18n()
  if (v.shot === 'take') return tx('从一盒鲜奶开始')
  if (v.shot === 'rewind')
    return (
      <>
        {tx('倒放')} · {tx('纸盒放大 4 倍')}
      </>
    )
  if (v.shot === 'dock') return tx('冷链查验 · 示意')
  if (v.shot === 'cold') return v.shown ? tx('先到期，先出库') : tx('后场剖面')
  if (v.shot === 'restock') return tx('补货流程 · 时间压缩')
  if (v.shot === 'result')
    return (
      <>
        {v.original ? 'A' : 'B'} · {clock(v.t)} · {tx('模拟回放')}
      </>
    )
  return (
    <>
      {tx('模拟')} · {clock(v.t)}
      {v.playing && <> · {v.draggingTime ? tx('快进') : v.rate + '×'}</>}
    </>
  )
}

export function Supermarket({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n(),
    { locale } = useI18n()
  const incoming = useIncomingShareState()
  const [v] = useState(() => readMarketSession(incoming))
  const [pins, setPins] = useState<ScenePin[]>([])
  const [, notify] = useReducer((n) => n + 1, 0)
  const { audio } = useMarketSound()
  const [panel, setPanel] = useState<'method' | 'receipt' | 'settings' | null>(null)
  const active = v.shot,
    story = STORY[active],
    opening = active === 'take'
  const setup = active === 'layout' || active === 'supply' || active === 'queue'
  const large = v.shot === 'day'
  const close = () => setPanel(null)
  useEffect(() => {
    v.reading = panel !== null
    return () => {
      v.reading = false
    }
  }, [v, panel])
  const effect = (cue: MarketCue = 'tick') => {
    audio.play(cue, cue === 'tick' ? 0.68 : 0.86)
    notify()
  }
  function enter(shot: Shot) {
    close()
    v.enter(shot)
    effect(shot === 'result' ? 'receipt' : shot === 'restock' ? 'cart' : 'tick')
  }
  function show() {
    close()
    v.perform()
    effect(active === 'cold' ? 'cut' : active === 'queue' ? 'open' : 'cart')
  }
  function change(p: Partial<Plan>) {
    v.change(p)
    effect(p.lanes ? 'open' : p.bay !== undefined ? 'cart' : 'tick')
  }
  function swap() {
    v.toggleOriginal()
    effect()
  }
  const replay: ReplayVisit = (id, at, original) => {
    close()
    v.replayVisit(id, at, original)
    effect()
  }
  function visit(t: number) {
    const original = v.original
    enter('day')
    v.original = original
    v.seekSeconds(t)
    v.rate = 2
    notify()
  }
  function home() {
    v.home()
    close()
    effect()
  }
  function reset() {
    v.reset()
    close()
    effect()
  }
  function play() {
    v.play()
    effect()
  }
  function peel() {
    v.setCut(v.cut > 0.5 ? 0 : 1)
    effect('cut')
  }
  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      if (panel) {
        setPanel(null)
        e.stopPropagation()
      } else if (v.detail || v.orbit) {
        v.home()
        notify()
        e.stopPropagation()
      }
    }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [panel, v])
  const detail = v.detail
  const line = v.shown && story.after ? story.after : story.line
  const title = tx(story.title)
  const heading =
    opening && locale === 'zh' ? (
      <>
        {title.slice(0, 6)}
        <br />
        {title.slice(6)}
      </>
    ) : (
      title
    )
  const steps: Step<Chapter>[] = SHOTS.map((id) => ({
    id,
    chapter: chapter[id],
    title: tx(STORY[id].title),
    enter: () => enter(id),
    show: demonstration(id) ? show : undefined,
    seconds: STORY[id].seconds,
  }))
  const chapters = CHAPTERS.map((c) => ({ ...c, label: tx(c.label) }))
  const playing = v.playing
  const pauseLabel = playing ? tx('暂停') : tx('播放')
  const progress = film(active) ? v.u : v.t / v.day.end
  const transport = needsScrub(active) || large
  const marker =
    active === 'rewind'
      ? v.u < 0.204
        ? tx('鲜奶柜')
        : v.u < 0.565
          ? tx('补货车')
          : v.u < 0.785
            ? tx('冷藏库')
            : tx('收货区')
      : active === 'dock'
        ? v.u < 0.52
          ? tx('卸货')
          : tx('查验')
        : active === 'restock'
          ? v.u < 0.26
            ? tx('出库')
            : v.u < 0.81
              ? tx('运送')
              : tx('上架')
          : clock(v.t)
  const hidden = Boolean(panel === 'settings' || detail)
  useShareableState({
    state: v.shared,
    summary: [
      tx(story.title),
      manage(active)
        ? [
            v.day.plan.every + ' ' + tx('分钟'),
            v.day.plan.lanes === 1 ? tx('1 个收银台') : v.day.plan.lanes + ' ' + tx('个收银台'),
          ].join(' · ')
        : '',
    ]
      .filter(Boolean)
      .join(' · '),
  })
  return (
    <WorldStage id="supermarket" label={tx(STORY.take.title)} controls={controls} shade={opening ? 'side' : 'ends'}>
      <div
        className="sm-world"
        data-view={active}
        data-en={locale === 'en'}
        data-detail={!!detail}
        data-settings={panel === 'settings'}
      >
        <Scene session={v} en={locale === 'en'} audio={audio} notify={notify} pins={setPins} />
        <WorldTitle key={active} opening={opening} kicker={<Station session={v} />} title={heading} text={tx(line)}>
          {active === 'dock' && !hidden ? (
            <Action
              outline
              icon={Crosshair}
              onClick={() => {
                v.inspect('delivery')
                effect('scan')
              }}
            >
              {tx('核对温度')}
            </Action>
          ) : active === 'gap' && !v.shown && !hidden ? (
            <Action outline icon={Truck} onClick={show}>
              {tx('等车到架')}
            </Action>
          ) : large && !hidden ? (
            <Action outline icon={SlidersHorizontal} onClick={() => setPanel('settings')}>
              {tx('调整方案')}
            </Action>
          ) : null}
        </WorldTitle>
        {!hidden &&
          v.pins &&
          pins.map((pin) => (
            <Pin
              key={pin.id}
              label={tx(DETAIL[pin.id].name)}
              x={pin.x}
              y={pin.y}
              onClick={() => {
                v.inspect(pin.id)
                effect()
              }}
            />
          ))}
        {!hidden && (setup || active === 'gap') && <FlowReadout session={v} />}
        {!hidden && setup && <PlanControls session={v} only={switches[active]} change={change} />}
        {!hidden && large && <LiveDay session={v} />}
        {!hidden && active === 'result' && (
          <Comparison session={v} swap={swap} edit={() => enter('layout')} details={() => setPanel('receipt')} />
        )}
        {detail && (
          <FactCard
            session={v}
            replay={replay}
            play={play}
            move={(d) => {
              v.moveDetail(d)
              effect()
            }}
            close={home}
          />
        )}
        {!hidden && transport && (
          <Transport
            label={large ? tx('营业时钟') : tx('流程进度')}
            value={progress}
            onChange={(f) => {
              v.seek(f)
              notify()
            }}
            playing={playing}
            onPlay={play}
            playLabel={pauseLabel}
            start={large ? '08:00' : active === 'rewind' ? tx('货架') : undefined}
            readout={marker}
          />
        )}
        {!hidden && large && (
          <div className="sm-time-controls" data-experience-overlay="true">
            <Action
              outline
              onClick={() => {
                v.rate = RATES[(RATES.indexOf(v.rate as (typeof RATES)[number]) + 1) % RATES.length]
                effect()
              }}
              icon={ClockClockwise}
            >
              {v.rate}×
            </Action>
            <Action outline onClick={swap} icon={ArrowsLeftRight}>
              {v.original ? tx('看 B') : tx('看 A')}
            </Action>
          </div>
        )}
        {!hidden && active === 'cold' && (
          <Transport
            label={tx('后场剖开程度')}
            value={v.cut}
            onChange={(f) => {
              v.setCut(f)
              notify()
            }}
            start={tx('合上')}
            end={tx('剖开')}
            readout={Math.round(v.cut * 100) + '%'}
          />
        )}
        {large && panel === 'settings' && (
          <Card kicker={tx('方案 B · 从开店重算')} title={tx('调整方案')} closeLabel={tx('关闭')} onClose={close}>
            <PlanControls session={v} change={change} />
            <div className="sm-settings-foot">
              <Action
                icon={ArrowCounterClockwise}
                onClick={() => {
                  v.reset()
                  effect()
                }}
              >
                {tx('复原')}
              </Action>
              <Action
                outline
                icon={Eye}
                onClick={() => {
                  close()
                  effect()
                }}
              >
                {tx('看卖场')}
              </Action>
            </div>
          </Card>
        )}
        {!hidden && ['take', 'store'].includes(active) && <Hint>{tx('拖动旋转 · 滚轮或双指缩放')}</Hint>}
        <Tools>
          {!detail && !transport && active !== 'cold' && (
            <Tool
              icon={opening && v.u >= 1 ? ArrowCounterClockwise : playing ? Pause : Play}
              label={opening && v.u >= 1 ? tx(replayTitle) : pauseLabel}
              onClick={opening && v.u >= 1 ? () => enter('take') : play}
            />
          )}
          {(v.orbit || detail) && <Tool icon={Crosshair} label={tx('回到导览视角')} onClick={home} />}
          {!detail && ['store', 'day', 'layout', 'supply', 'queue'].includes(active) && (
            <Tool
              icon={Stack}
              label={v.cut > 0.5 ? tx('合上后场') : tx('剖开后场')}
              pressed={v.cut > 0.5}
              onClick={peel}
            />
          )}
          {active === 'store' && (
            <Tool
              icon={MapPin}
              label={tx('显示热点')}
              pressed={v.pins}
              onClick={() => {
                v.pins = !v.pins
                effect()
              }}
            />
          )}
          {!opening && !v.orbit && !detail && <Tool icon={ArrowCounterClockwise} label={tx('复原')} onClick={reset} />}
          <Tool icon={Info} label={tx('模拟假设')} onClick={() => setPanel('method')} />
        </Tools>
        <StepBar
          world="supermarket"
          label={tx('选择章节')}
          steps={steps}
          chapters={chapters}
          now={active}
          shown={v.shown}
        />
        {panel === 'method' && <Method close={close} />}
        {panel === 'receipt' && <Breakdown session={v} close={close} replay={replay} visit={visit} />}
      </div>
    </WorldStage>
  )
}
