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
import { travelTime, finaleTime } from './drive'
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
          ? tx('土堵成了塞子')
          : time < 10.06
            ? tx('换皮带接着运')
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
              : time < 16.41
                ? tx('回到街上')
                : tx('豆浆还是满的'),
  }[step]
  const more = (step === 'balance' && tried) || advancing || (lining && !held)
  const caption = {
    street: speed ? tx('桌子斜了，豆浆面还是平的。往下拉，调回平衡。') : tx('往下拉，看看这碗豆浆底下。'),
    bite: tried ? tx('刮刀把土卷进开口，后面就是土仓。') : tx('滚刀压碎硬块，刮刀削下软土。'),
    balance: down
      ? tx('土仓压力小了，前面的土往里挤。')
      : up
        ? tx('土仓压力大了，把地面顶起来了。')
        : tried
          ? tx('挖进来多少，就运走多少。')
          : tx('土仓里装满挖下来的土，顶住前方。'),
    haul:
      time < 1.14
        ? tx('土仓里压力这么大，出口怎么能敞着？')
        : time < 6.34
          ? tx('湿土挤满螺旋，像个塞子。越靠近出口，压力越小。')
          : time < 10.06
            ? tx('出了螺旋，土落在皮带上，往隧道深处去。')
            : tx('车厢敞着，前面的土仓仍然能顶住。'),
    push:
      time === 1
        ? tx('盾构机往前走了，刚好能再砌一圈。')
        : straight
          ? tx('油缸顶着刚砌好的墙，一伸长，机器就往前走。')
          : tx('一边伸得长，机器就朝另一边转。'),
    line: over
      ? tx('浆托住外面的土，地面才不容易沉。')
      : held
        ? tx('盾尾往前移，浆跟着灌进管片和土之间。')
        : key
          ? tx('这块一头窄，沿着隧道推进去，再拧紧螺栓。')
          : tx('拼装机托起弧形的墙板，从底下开始拼。'),
    through:
      time < 1.17
        ? tx('隧道另一头，刀盘快要露出来了。')
        : time < 5.56
          ? tx('刀盘到了接收井，慢慢停下。')
          : time < 8.41
            ? tx('拆走机器，隧道里亮起了灯。')
            : time < 16.41
              ? ''
              : tx('只有一圈细细的波纹。'),
  }[step]
  const forward = calm ? tx('轻点看下一幅') : playing ? tx('轻点暂停，左右拖动回看') : tx('轻点继续，左右拖动回看')
  const gesture = {
    street: '',
    bite: tried ? (calm ? tx('轻拨刀盘，看刀刃的位置') : tx('继续拨动刀盘，松开慢慢停')) : tx('用手指转动刀盘'),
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
            ? tx('把封顶块推进缺口')
            : tx('拖到亮处，松手放下'),
    through: time === 0 ? tx('轻点洞门') : time >= finaleTime ? tx('轻点再看一次') : playing ? '' : forward,
  }[step]
  const note =
    lining && held
      ? tx('外缝宽度放大 3 倍')
      : step === 'balance'
        ? tx('地表起伏放大 100 倍，覆土画薄了')
        : advancing
          ? tx('俯视，推进快 300 倍，转向放大 20 倍')
          : hauling && time > 0 && time < 6.34
            ? tx('螺旋输送加快约 12 倍')
            : digging
              ? tried
                ? tx('手动转速，局部剖开')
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
      seconds: playing ? 20 : 4,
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
  const phase = through ? (time > 16.34 ? 'home' : time > 13.4 ? 'roof' : time > 5.47 ? 'rail' : 'shaft') : ''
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
          <p>{tx('这是软土里的土压平衡盾构。泥水盾构靠泥浆稳住前方，硬岩掘进机又有别的做法。')}</p>
          {step === 'balance' ? (
            <>
              <p>
                {tx(
                  '每次拖动，都在比较同一环里改变一分钟出土速度的结果。按多运走的土量，用佩克沉降槽估算最大下沉。隆起只作示意。',
                )}
              </p>
              <p>{tx('这里只看出土快慢的影响。实际地面还会受注浆和土层变化影响，调回原速也不会把沉降抹去。')}</p>
            </>
          ) : (
            <>
              <p>{tx('以杭州地铁的盾构为参照，直径约 6.5 米。刀盘每分钟转 1.3 圈，速度取自哈尔滨地铁的施工记录。')}</p>
              {digging && <p>{tx('为了看清刀刃，我们剖掉一部分土。这里遇到了硬块，滚刀才派上用场。')}</p>}
              {hauling && (
                <p>{tx('改良后的湿土不容易透水，挤满螺旋才能挡住压力。出口还有闸门帮忙。土团的路程和用时是示意。')}</p>
              )}
              {advancing && (
                <p>
                  {tx('油缸能缩回，整台机器却比砌好的隧道还粗，正常掘进时没法沿原路倒出来。转弯还需要铰接等配合。')}
                </p>
              )}
              {lining && (
                <p>{tx('推进和拼环通常交替进行。装哪一块，就先收回那里的油缸。外侧的浆随下一次推进同步填入。')}</p>
              )}
              {through && <p>{tx('这里把接收、拆机、铺轨和通车缩在一起。街景、接收井和列车都是示意。')}</p>}
            </>
          )}
        </Explain>
      )}
    </WorldStage>
  )
}
export { TunnelShield as worldRenderer }
