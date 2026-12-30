import {
  ArrowsHorizontal,
  ArrowDown,
  ArrowArcRight,
  Buildings,
  CircleHalf,
  HandGrabbing,
  HandTap,
  Info,
  Train,
  Wall,
  Truck,
} from '@phosphor-icons/react'
import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareableState, useShareCapture } from '~/components/experiences/useShareableState'
import { Tool, Tools, StepBar, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { Explain } from '~/components/experiences/world-ui'
import { useExperienceI18n } from '~/i18n/experience'
import { useWorldReducedMotion } from '~/lib/world-motion'
import { Stage } from './stage'
import { arrival, Journey, pack, type StepId, type Reading } from './journey'
import { balance, TRIM, shield } from './model'
import { travelTime, finaleTime, reachBowl } from './drive'
import './styles/tunnel-shield.css'

const ID = 'tunnel-shield'
type Chapter = 'street' | 'cut' | 'haul' | 'build' | 'through'

function TunnelShield({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n(),
    calm = useWorldReducedMotion()
  const incoming = useIncomingShareState()
  const [initial] = useState(() => arrival(incoming))
  const [read, set] = useState<Reading>(() => new Journey(initial, calm).read())
  const [why, setWhy] = useState(false),
    [failed, setFailed] = useState(false)
  const host = useRef<HTMLDivElement>(null),
    stage = useRef<Stage | null>(null)
  const startCalm = useRef(calm)
  const { step, speed, steer, time, tried, shown, playing } = read
  const initialTitle = tx('挖地铁，楼怎么不塌？')
  const digging = step === 'bite',
    hauling = step === 'haul',
    advancing = step === 'push',
    lining = step === 'line',
    through = step === 'through'
  const atBowl = time >= reachBowl - 0.186
  const straight = time < 0.59 || Math.abs(steer) < 0.178
  const held = time >= 6,
    key = time >= 5 && time < 6,
    over = time >= 7
  const down = speed > 0,
    up = speed < 0
  const title = {
    street: initialTitle,
    bite: tried ? tx('土从哪儿进去？') : tx('啃一口'),
    balance: down ? tx('土运得太快了') : up ? tx('土运得太慢了') : tried ? tx('街面稳住了') : tx('拿土顶住土'),
    haul:
      time < 1.14
        ? tx('跟着这团土')
        : time < 6.34
          ? tx('土成了塞子')
          : time < 10.06
            ? tx('皮带接着运')
            : tx('落进渣土车'),
    push: time === 1 ? tx('空出一环') : straight ? tx('踩着墙走') : tx('两边推得不一样'),
    line: over ? tx('缝也填满了') : held ? tx('把外面的缝灌满') : key ? tx('最后一块从侧面推') : tx('砌一圈'),
    through:
      time < 1.17
        ? tx('就快通了')
        : time < 5.56
          ? tx('通了')
          : time < 8.41
            ? tx('铺上铁轨')
            : time < 13.43
              ? tx('地铁来了')
              : !atBowl
                ? tx('回到街上')
                : tx('豆浆还是满的'),
  }[step]
  const more = (step === 'balance' && tried) || advancing || (lining && !held)
  const caption = {
    street: speed ? tx('桌子斜了，豆浆面还平着。往下拉，调回平衡。') : tx('往下拉，看看这碗豆浆下面。'),
    bite: tried ? tx('刮下的土穿过开口，落进后面的土仓。') : tx('滚刀压碎硬块，刮刀削下软土。'),
    balance: down
      ? tx('土仓里的压力小了，前面的土就往里挤。')
      : up
        ? tx('土仓里的压力大了，街面被顶起来了。')
        : tried
          ? tx('挖进来多少，就运走多少。')
          : tx('挖下来的土填满土仓，顶住前面的土。'),
    haul:
      time < 1.14
        ? tx('土仓里压力这么大，出口怎么能敞着？')
        : time < 6.34
          ? tx('湿土挤成塞子。越靠近出口，压力越小。')
          : time < 10.06
            ? tx('土落到皮带上，往隧道深处去。')
            : tx('车厢敞着，前面的土仓照样能顶住。'),
    push:
      time === 1
        ? tx('盾构机往前挪了一截，刚好能再砌一圈。')
        : straight
          ? tx('油缸一伸，顶着刚砌好的墙，把机器往前推。')
          : tx('一边伸得长，机器就朝另一边转。'),
    line: over
      ? tx('浆托住外面的土，地面才不容易沉。')
      : held
        ? tx('机器往前移，浆就灌进墙和土之间。')
        : key
          ? tx('窄的一头先进去。推到位，拧紧螺栓。')
          : tx('这些弯板叫管片。从底下开始，一块块往上拼。'),
    through:
      time < 1.17
        ? tx('墙的那一头，刀盘就快挖过来了。')
        : time < 5.56
          ? tx('刀盘穿过了墙，慢慢停下。')
          : time < 8.41
            ? tx('拆走机器，隧道里亮起了灯。')
            : !atBowl
              ? ''
              : tx('只有一圈细细的波纹。'),
  }[step]
  const forward = calm ? tx('轻点看下一幅') : playing ? tx('轻点暂停，左右拖动回看') : tx('轻点继续，左右拖动回看')
  const gesture = {
    street: '',
    bite: tried ? (calm ? tx('拨动刀盘，看刀刃怎么走') : tx('继续拨动刀盘，松开慢慢停')) : tx('转一转刀盘'),
    balance: speed ? tx('拖回平衡，或回街上看看豆浆') : tx('左右拖动螺旋，调节出土快慢'),
    haul: time === 0 ? tx('点一下这团土') : time >= travelTime ? tx('轻点再运一次') : forward,
    push: calm ? tx('轻点油缸，分段推进') : time >= 1 ? tx('再按住推一次') : tx('按住油缸，往两边拖就转弯'),
    line:
      over || playing
        ? ''
        : held
          ? calm
            ? tx('轻点，看浆填满外缝')
            : ''
          : key
            ? tx('把最后一块推进缺口')
            : tx('拖到亮处，松手放下'),
    through: time === 0 ? tx('轻点洞门') : time >= finaleTime ? tx('轻点再看一次') : playing ? '' : forward,
  }[step]
  const note =
    lining && held
      ? tx('外缝宽度放大 3 倍')
      : step === 'balance'
        ? tx('地面起伏放大 100 倍，土层画薄了')
        : advancing
          ? tx('俯视，前进加快 300 倍，转弯放大 20 倍')
          : hauling && time > 0 && time < 6.34
            ? tx('螺旋输送加快约 12 倍')
            : digging
              ? tried
                ? tx('转速由你控制，局部剖开')
                : tx('每分钟约转 1.3 圈')
              : ''
  const Glyph = digging
    ? ArrowArcRight
    : hauling || through
      ? HandTap
      : advancing
        ? HandGrabbing
        : lining
          ? ArrowDown
          : ArrowsHorizontal
  useShareableState({ state: pack(read), summary: title })
  useShareCapture(useCallback(() => stage.current?.capture() ?? null, []))
  useEffect(() => {
    try {
      stage.current = new Stage(host.current!, initial, startCalm.current, set, () => setFailed(true))
    } catch {
      setFailed(true)
    }
    return () => {
      stage.current?.dispose()
      stage.current = null
    }
  }, [initial])
  useEffect(() => {
    stage.current?.reduced(calm)
  }, [calm])

  function go(id: StepId) {
    setWhy(false)
    stage.current?.go(id)
  }
  const show = () => stage.current?.show()
  const steps: Step<Chapter>[] = [
    { id: 'street', chapter: 'street', title: initialTitle, enter: () => go('street') },
    { id: 'bite', chapter: 'cut', title: tx('啃一口'), enter: () => go('bite'), show, seconds: 6 },
    { id: 'balance', chapter: 'cut', title: tx('拿土顶住土'), enter: () => go('balance'), show, seconds: 7 },
    { id: 'haul', chapter: 'haul', title: tx('运出去'), enter: () => go('haul'), show, seconds: playing ? 13 : 4 },
    { id: 'push', chapter: 'build', title: tx('踩着墙走'), enter: () => go('push'), show, seconds: 7 },
    { id: 'line', chapter: 'build', title: tx('砌一圈'), enter: () => go('line'), show, seconds: playing ? 14 : 5 },
    {
      id: 'through',
      chapter: 'through',
      title: tx('通了'),
      enter: () => go('through'),
      show,
      seconds: playing ? 21 : 4,
    },
  ]
  function start(e: PointerEvent<HTMLDivElement>) {
    if (e.button === 0 && stage.current?.down(e.pointerId, e.clientX, e.clientY))
      e.currentTarget.setPointerCapture(e.pointerId)
  }
  const percent = Math.round(100 * (1 + speed * TRIM))
  const info = step === 'balance' ? tx('地面起伏是怎么算的') : tx('这台机器怎么工作')
  const how =
    step === 'balance'
      ? tx('螺旋出土速度')
      : digging
        ? tx('转动刀盘')
        : advancing
          ? tx('按住推进油缸')
          : lining
            ? tx('放入管片')
            : hauling
              ? tx('跟着这团土')
              : tx('观看贯通')
  const phase = through ? (atBowl ? 'home' : time > 13.4 ? 'roof' : time > 5.47 ? 'rail' : 'shaft') : ''
  return (
    <WorldStage id={ID} label={initialTitle} controls={controls} shade="none">
      <div
        ref={host}
        className="ts-stage"
        data-step={step}
        data-phase={phase}
        data-playing={playing || undefined}
        data-detail={tried || undefined}
        onPointerDown={start}
        onPointerMove={(e) => stage.current?.move(e.pointerId, e.clientX, e.clientY)}
        onPointerUp={(e) => stage.current?.up(e.pointerId)}
        onPointerCancel={(e) => stage.current?.up(e.pointerId, true)}
        onLostPointerCapture={(e) => stage.current?.up(e.pointerId, true)}
      >
        {step !== 'street' && (
          <div
            className="ts-screw"
            key={step}
            role={step === 'balance' ? 'slider' : 'button'}
            tabIndex={0}
            aria-label={how}
            {...(step === 'balance'
              ? {
                  'aria-valuemin': 100 - 100 * TRIM,
                  'aria-valuemax': 100 + 100 * TRIM,
                  'aria-valuenow': percent,
                  'aria-valuetext': speed === 0 ? tx('正好') : percent + '% ' + tx(speed > 0 ? '快了' : '慢了'),
                }
              : {})}
            onKeyDown={(e) => {
              if (e.repeat && (e.key === ' ' || e.key === 'Enter')) {
                e.preventDefault()
                e.stopPropagation()
                return
              }
              if (stage.current?.key(e.key)) {
                e.preventDefault()
                e.stopPropagation()
              }
            }}
            onKeyUp={(e) => {
              if (e.key === ' ' || e.key === 'Enter') stage.current?.press(false)
            }}
            onBlur={() => stage.current?.press(false)}
            onClick={(e) => {
              if (e.detail === 0) {
                if (advancing) show()
                else stage.current?.key('Enter')
              }
            }}
          />
        )}
      </div>
      {failed && (
        <p className="ts-error" role="status">
          {tx('没能载入这条街，请刷新试试。')}
        </p>
      )}
      <WorldTitle
        key={step}
        opening={step === 'street'}
        title={title}
        text={caption}
        more={
          more || note ? (
            <div className="ts-result">
              {step === 'balance' && tried && (
                <strong>
                  {speed === 0 ? (
                    tx('不升不降')
                  ) : (
                    <>
                      {tx(down ? '最多下沉' : '最多隆起')} {Math.abs(balance(speed).peak * 1000).toFixed(1)}{' '}
                      {tx('毫米')}
                    </>
                  )}
                </strong>
              )}
              {advancing && (
                <strong>
                  {tx('向前')} {(time * shield.width).toFixed(2)} {tx('米')}
                </strong>
              )}
              {lining && !held && <strong>{Math.floor(time)} / 6</strong>}
              {note && <span>{note}</span>}
            </div>
          ) : undefined
        }
      />
      {gesture && (
        <p className="ts-gesture" data-experience-overlay="true">
          <Glyph aria-hidden="true" />
          {gesture}
        </p>
      )}
      <StepBar
        world={ID}
        label={tx('选择看哪里')}
        steps={steps}
        now={step}
        shown={shown}
        chapters={[
          { id: 'street', label: tx('街上'), icon: Buildings },
          { id: 'cut', label: tx('挖土'), icon: CircleHalf },
          { id: 'haul', label: tx('运出去'), icon: Truck },
          { id: 'build', label: tx('砌墙'), icon: Wall },
          { id: 'through', label: tx('通了'), icon: Train },
        ]}
      />
      {step !== 'street' && (
        <Tools>
          <Tool icon={Info} label={info} onClick={() => setWhy(true)} />
        </Tools>
      )}
      {why && (
        <Explain title={info} closeLabel={tx('关闭')} onClose={() => setWhy(false)}>
          <p>{tx('这台盾构机在软土里挖，靠土仓里的土顶住前方。泥水盾构用泥浆，挖硬岩的机器又有别的办法。')}</p>
          {step === 'balance' ? (
            <>
              <p>{tx('假设出土速度变了一分钟。根据多运走的土量，估算街面最多会沉多少。地面鼓起的幅度只作示意。')}</p>
              <p>{tx('拖动是在比较不同的情况。土层和灌浆也有影响，调回原速不能让沉下去的地面复原。')}</p>
            </>
          ) : (
            <>
              <p>{tx('机器直径约 6.5 米，刀盘每分钟约转 1.3 圈。尺寸和转速参考了不同地铁工程的记录。')}</p>
              {digging && <p>{tx('为了看清刀刃，这里切掉了一部分土。遇到硬块，滚刀才派上用场。')}</p>}
              {hauling && (
                <p>
                  {tx('湿土经过处理，不容易透水。它挤满螺旋，加上出口的闸门，就能挡住压力。这里的路程和用时只作示意。')}
                </p>
              )}
              {advancing && (
                <p>
                  {tx('油缸可以缩回，整台机器却比砌好的洞还粗，平时没法沿原路倒出来。转弯时，机身的关节也会跟着弯。')}
                </p>
              )}
              {lining && (
                <p>
                  {tx(
                    '通常是往前推一段，再停下来拼一圈。装哪一块，就先收回那里的油缸。下一次往前推时，同时往外缝灌浆。',
                  )}
                </p>
              )}
              {through && (
                <p>
                  {tx('挖通后，还要拆走机器、铺轨，才能通车。这里把这些事缩进了几秒钟。街道、洞口和列车都是示意。')}
                </p>
              )}
            </>
          )}
        </Explain>
      )}
    </WorldStage>
  )
}
export { TunnelShield as worldRenderer }
