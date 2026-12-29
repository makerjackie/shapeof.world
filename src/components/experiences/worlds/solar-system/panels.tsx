import { ArrowsOutLineHorizontal, FastForward, Lightning, MagnifyingGlassPlus, X } from '@phosphor-icons/react'
import { useEffect, useRef } from 'react'
import { Action, Card, Transport, WorldTitle } from '~/components/experiences/world-kit'
import { useI18n } from '~/i18n'
import { useExperienceI18n } from '~/i18n/experience'
import { BODIES, moonsOf, STOPS, STORIES, type BodyId, type PlanetId } from './bodies'
import { DESTINATIONS, distanceLeft, speedFor, type Flight } from './flight'
import { FlightChart } from './FlightChart'
import { EMPTY, settled } from './gap'
import type { Live, View } from './layout'
import { AU, CADENCE, CENTRES, dateOf, dayAt, EARTH_MOON_KM, LIGHT, METRICS, moonDistance, ranking, ROW, spareRoom, UNIT_KM, type Metric, type Watch } from './model'
import { hasMoons, revolution, TRACKS } from './satellites'
import { errorMs, MAX_GUESS, MIN_GUESS, SIGNAL_TIME } from './signal'
import { GUESSES } from './tour'

type Tx = (s: string) => string
const number = (value: number, digits = 0) => value.toLocaleString('en-US', { maximumFractionDigits: digits })
export function kilometres(km: number, english: boolean): string {
  if (english) return km >= 1e9 ? number(km / 1e9, 2) + ' bn km' : km >= 1e6 ? number(km / 1e6, 1) + ' M km' : number(km) + ' km'
  return km >= 1e8 ? number(km / 1e8, 2) + ' 亿公里' : km >= 1e4 ? number(km / 1e4, 1) + ' 万公里' : number(km) + ' 公里'
}
function duration(seconds: number, english: boolean) {
  const [n, zh, en] = seconds >= 5400 ? [seconds / 3600, '小时', 'h'] : seconds >= 90 ? [seconds / 60, '分钟', 'min'] : [seconds, '秒', 's']
  return number(n, n < 10 ? 2 : 1) + ' ' + (english ? en : zh)
}
function date(days: number) { return dateOf(days).toISOString().slice(0, 10) }
const scaleKicker = (id: BodyId, tx: Tx) => {
  const body = BODIES[id]
  return tx(body.parent || id === 'sun' || id === 'pluto' ? '直径' : '赤道直径') + ' ' + number(body.km * 2) + ' ' + tx('公里')
}

export type Playback = { playing: boolean; play: () => void; seek: (value: number) => void }
export function Visit({ page, live, toggle, playback }: { page: Extract<View, { mode: 'visit' }>; live: Live; toggle: () => void; playback: Playback }) {
  const tx = useExperienceI18n(), { body, more, orbit } = page, { playing, play, seek } = playback
  if (orbit && body === 'earth') return <Gap live={live} playback={playback} />
  if (orbit && body !== 'earth' && hasMoons(body)) {
    const days = live.orbit * revolution(body)
    const titles = { jupiter: '四圈、两圈、一圈', saturn: '内圈跑得更快', neptune: '逆行的海卫一' }
    const stories = {
      jupiter: '木卫三绕一圈，木卫二约两圈，木卫一约四圈。尾巴是同一段时间里走过的路，越长越快。木卫四不在这组节拍里。',
      saturn: '土卫六绕行一次，内侧的土卫二已飞了将近 12 圈。两条尾巴是同一段时间里走过的路。',
      neptune: '从北极上空看，海王星逆时针自转，海卫一却顺时针公转。它的轨道倾角约 157°。',
    }
    const scales = {
      jupiter: '圆轨道示意 · 卫星放大 8 倍',
      saturn: '圆轨道示意 · 土卫二放大 28 倍，土卫六放大 5 倍',
      neptune: '圆轨道示意 · 卫星放大 2 倍',
    }
    return <>
      <WorldTitle kicker={tx(BODIES[body].name) + ' · ' + tx('卫星轨道')} title={tx(titles[body])} text={tx(stories[body])}
        more={(body === 'jupiter' || body === 'saturn') && <dl className="ss-laps">{moonsOf(body).filter(id => id !== 'callisto').map(id =>
          <div key={id}><dt>{tx(BODIES[id].name)}</dt><dd>{(days / TRACKS[id].days).toFixed(2)} {tx('圈')}</dd></div>)}</dl>} />
      <Transport label={tx('公转时间')} value={live.orbit} playing={playing} playLabel={tx(playing ? '暂停' : '播放')}
        onPlay={play} onChange={seek} note={tx(scales[body])} readout={number(days, 2) + ' ' + tx('天')} />
    </>
  }
  const story = STORIES[body]
  return (
    <WorldTitle kicker={scaleKicker(body, tx)} title={tx(BODIES[body].name)} text={tx(more && story.more ? story.more.text : story.text)}>
      {story.more && <Action outline icon={MagnifyingGlassPlus} onClick={toggle}>{tx(more ? story.more.back : story.more.act)}</Action>}
    </WorldTitle>
  )
}

/** The way to the Moon, first empty and then filled with every other planet. */
function Gap({ live, playback: { playing, play, seek } }: { live: Live; playback: Playback }) {
  const tx = useExperienceI18n(), count = settled(live.orbit)
  const [title, text] = count === ROW.length ? ['七颗行星，全塞得下', '排到月球跟前，只剩约 150 公里。下次抬头看月亮，想想中间这段路。']
    : live.orbit > EMPTY ? ['中间空出这么大一段', '把其余七颗行星，一颗一颗放进来。']
    : ['月球离我们有多远？', '从地球旁边往后退。大小和距离都不缩水，看看要退多远才见得到月球。']
  return <>
    <WorldTitle key={title} kicker={tx('平均地月中心距') + ' · ' + number(EARTH_MOON_KM) + ' ' + tx('公里')} title={tx(title)} text={tx(text)} />
    <Transport label={tx('放进行星')} value={live.orbit} playing={playing} playLabel={tx(playing ? '暂停' : '播放')} onPlay={play} onChange={seek}
      note={tx('大小和距离同一比例 · 只量球体，土星沿极轴排')} readout={count + ' / ' + ROW.length} />
  </>
}

export function Real({ page, live, flight, playback, toggle }: {
  page: Extract<View, { mode: 'real' }>; live: Live; flight: Flight; playback: Playback; toggle: () => void
}) {
  const tx = useExperienceI18n(), { playing, play, seek } = playback, english = useI18n().locale === 'en'
  const playLabel = tx(playing ? '暂停' : '播放')
  if (page.step === 'signal') {
    const { estimate, progress, large, demo } = live.signal, delta = errorMs(estimate)
    const done = progress >= 1, paused = progress > 0 && !done && !playing
    const verdict = delta === 0 ? tx('精确到毫秒') : tx(delta < 0 ? '预估早了' : '预估晚了') + ' ' + Math.abs(delta) + ' ms'
    return <>
      <WorldTitle kicker={tx('平均地月中心距') + ' · ' + number(EARTH_MOON_KM) + ' ' + tx('公里')} title={tx('光到月球要多久？')}
        more={<div className="ss-signal" aria-live="polite">
          {done ? <Card title={tx(demo ? '示范 · 单程' : '单程') + ' · ' + SIGNAL_TIME.toFixed(3) + ' s'}>{verdict}</Card> :
            <p>{playing || paused ? tx(paused ? '已暂停，点月球继续。' : '蓝光以真空光速前进。') : tx('拖金环估时间，再点月球发出光信号。')}</p>}
        </div>}>
        <Action outline icon={large ? ArrowsOutLineHorizontal : MagnifyingGlassPlus} onClick={toggle}>
          {tx(large ? '切到真实比例' : '放大星球 ×10')}
        </Action>
      </WorldTitle>
      <Transport label={tx('预估光程')} min={MIN_GUESS} max={MAX_GUESS} step={.001} value={estimate}
        playing={playing} playLabel={tx(playing ? '暂停' : paused ? '继续发光' : done ? '再发一次' : '向月球发光')}
        onPlay={play} onChange={seek} start={tx('预估')} readout={estimate.toFixed(3) + ' s'}
        note={tx(large ? '示意 · 星球 ×10 · 中心距 ×1' : '真实比例 · 星球 ×1 · 中心距 ×1')} />
    </>
  }
  if (page.step === 'apart') return <>
    <WorldTitle kicker={date(live.today) + ' · UTC'} title={tx(live.spread >= .99 ? '行星缩成了光点' : '把距离还给它们')}
      text={tx(live.spread >= .99 ? '行星大小没变。名字旁的圈只标位置，数字是到地心的距离。方向沿用合影，月距取平均值。' : '固定地球，让各行星沿着合影方向退远。滑到最右，距离才与大小采用同一比例。')} />
    <Transport label={tx('真实距离')} value={live.spread} start={tx('合影')} end={tx('真实')} playing={playing} playLabel={playLabel} onPlay={play} onChange={seek} />
  </>
  if (page.step === 'row') {
    const distance = moonDistance(live.row), spare = spareRoom(distance), mean = Math.abs(distance - 384400) < 2
    const title = spare >= 0 ? tx('七颗行星放得下') : tx('月球太近，放不下')
    return <>
      <WorldTitle kicker={(mean ? tx('平均月距') : tx('地月中心距')) + ' · ' + number(distance) + ' ' + tx('公里')} title={title}
        text={tx('只量球体，土星沿极轴排，其余取赤道直径。拖动月球试试看。')}
        more={<p className="ss-result">{tx(spare >= 0 ? '剩余' : '还差')} <strong>{number(Math.abs(spare))} {tx('公里')}</strong></p>}>
        {!mean && <Action outline icon={ArrowsOutLineHorizontal} onClick={() => seek(.5)}>{tx('平均月距')}</Action>}
      </WorldTitle>
      <Transport label={tx('地月中心距')} value={live.row} start={tx('近地点')} end={tx('远地点')} playing={playing} playLabel={playLabel} onPlay={play} onChange={seek} />
    </>
  }
  const { target, arrived, throttle, speed } = flight, remaining = distanceLeft(flight, live.eye)
  const name = target ? tx(BODIES[target].name) : tx('自由飞行')
  const article = english && (target === 'moon' || target === 'sun') ? 'the ' : ''
  const braking = target && throttle > 0 && speed > 0 && speed < speedFor(throttle) * .94
  const text = arrived ? '已经在目标附近减速停下。点星球列表切换目的地，或拖动视野自由飞行。'
    : !target ? '拖动改变航向。点星球名字重新锁定，速度滑块控制时间快进。'
    : throttle <= 0 ? '星球位置冻结在所选日期。先按光速前进，再快进时间，看看旅途有多长。'
    : braking ? '正在接近目标。相机会自动减速，停在星球外面，让你看清全貌。'
    : speed < 1.2 ? '每秒约 30 万公里，远方的星球仍像没动。拖动滑块，让时间加速。'
    : '滑块调节时间快进倍数。接近目的地时自动减速，避免穿过星球。'
  const note = target
    ? name + ' · ' + kilometres(remaining * UNIT_KM, english) + ' · ' + tx('光程') + ' ' + duration(remaining / LIGHT, english)
    : tx('已飞行') + ' ' + kilometres(flight.travelled * UNIT_KM, english)
  return <>
    <WorldTitle kicker={date(live.today) + ' · UTC'} title={(target ? tx(arrived ? '抵达' : '飞向') + (english ? ' ' : '') + article : '') + name} text={tx(text)}
      more={target && <div className="ss-progress"><span>{tx('已飞行')} {kilometres(flight.travelled * UNIT_KM, english)}</span>
        <i style={{ width: ((arrived ? 1 : flight.travelled / Math.max(.0001, flight.travelled + remaining)) * 100) + '%' }} /></div>}>
      <Action outline icon={braking ? MagnifyingGlassPlus : throttle > 0 ? FastForward : Lightning} onClick={braking ? play : toggle}>
        {tx(arrived ? '回到地球' : braking ? '停在这里' : !throttle ? '以光速出发' : speedFor(throttle) <= 1.1 ? '快进 500 倍' : '回到光速')}
      </Action>
    </WorldTitle>
    <FlightChart live={live} flight={flight} />
    <Transport label={tx('时间快进')} value={throttle} playing={throttle > 0} playLabel={tx(throttle > 0 ? '暂停' : '播放')}
      onPlay={play} onChange={seek} readout={throttle > 0 ? number(Math.max(.01, speed || speedFor(throttle)), 2) + ' × c' : tx('停着')} note={note} />
  </>
}

export function Compare({ watch, reviewAt, live, playback, guess, answer, metric, changeMetric, started }: {
  watch: Watch; reviewAt?: number; live: Live; playback: Playback; guess: PlanetId | null; answer: (id: PlanetId) => void
  metric: Metric; changeMetric: (m: Metric) => void; started: boolean
}) {
  const tx = useExperienceI18n(), en = useI18n().locale === 'en', { playing, play, seek } = playback
  const { centre } = watch, at = live.at, ranked = ranking(watch, at, metric), best = ranked[0]
  const ask = centre === 'earth' && !started, done = at >= 1
  const { id: nearest, index, distance } = watch.current(at)
  const years = CENTRES[centre] + ' ' + tx('年')
  const title = ask ? tx('平均离地球最近的是谁？') : !done ? tx('此刻最近') + ' · ' + tx(BODIES[nearest].name)
    : metric === 'mean' && guess === best.id ? tx('猜对了') + ' · ' + tx(BODIES[best.id].name)
    : tx({ mean: '平均最近', closest: '曾经最靠近', share: '最近次数最多' }[metric]) + ' · ' + tx(BODIES[best.id].name)
  const shown = reviewAt ?? at
  const closestDate = date(watch.start + CADENCE[centre] * best.closestAt)
  const winner = tx(BODIES[best.id].name), closestDistance = kilometres(best.closest * AU * UNIT_KM, en)
  const words = ask ? tx('先猜一颗，再快进 8 年。每天测一次距离，看谁赢。')
    : !done && metric === 'closest' && !playing ? date(dayAt(centre, live.today, at)) + ' · ' + kilometres(distance * AU * UNIT_KM, en)
    : done && metric === 'closest' ? en
      ? closestDate + ' · ' + closestDistance + '. This was the smallest gap we sampled.'
      : closestDate + '，两颗行星相距 ' + closestDistance + '。这是这段时间里测到的最小距离。'
    : done && metric === 'share' ? en
      ? winner + ' was nearest in ' + number(best.count) + ' of ' + number(index + 1) + ' samples.'
      : '共测量 ' + number(index + 1) + ' 次，有 ' + number(best.count) + ' 次是' + winner + '离得最近。'
    : done && centre === 'earth' ? tx('金星曾经靠得更近，也会跑到太阳另一侧。水星的轨道小，平均距离反而更短。')
    : done ? tx('平均距离、最小距离和最近次数是三个问题。切换下面的指标，看看答案有什么变化。')
    : tx('金线指向当下最近的行星。轨道按比例绘制，星球放大作标记。')
  const cadence = CADENCE[centre] === 1 ? tx('每天') : en ? 'every ' + CADENCE[centre] + ' days' : '每 ' + CADENCE[centre] + ' 天'
  const header = tx(BODIES[centre].name) + ' · ' + years + ' · ' + cadence
  return <>
    <WorldTitle kicker={header} title={title} text={words} more={!ask && <div className="ss-summary">
      <dl className="ss-laps">{ranked.slice(0, 3).map(row =>
        <div key={row.id}><dt>{tx(BODIES[row.id].name)}</dt><dd>{metric === 'share' ? number(row.share * 100, 1) + '%' : row[metric].toFixed(centre === 'neptune' ? 3 : 2) + ' AU'}</dd></div>)}</dl>
      <p className="ss-result">{tx({ mean: '平均距离', closest: '最小距离', share: '最近占比' }[metric])} · {date(dayAt(centre, live.today, shown))}
        {done && metric !== 'closest' && <> · {tx('此刻最近')} {tx(BODIES[nearest].name)}</>}</p>
    </div>}>
      {!ask && metric === 'closest' && !playing && (!done || best.closestAt < watch.samples - 1) && <Action outline icon={MagnifyingGlassPlus}
        onClick={() => seek(done ? best.closestAt / (watch.samples - 1) : 1)}>{tx(done ? '回到这一天' : '回到统计结果')}</Action>}
      {ask && GUESSES.map(id => <Action key={id} outline onClick={() => answer(id)}><i className="ss-dot" style={{ background: BODIES[id].tone }} />{tx(BODIES[id].name)}</Action>)}
    </WorldTitle>
    {!ask && <section className="ss-comparison wk-glass" data-experience-overlay="true" aria-label={tx('邻近行星前三名')}>
      <div role="group" aria-label={tx('比较指标')}>{METRICS.map(m => (
        <button type="button" key={m} aria-pressed={m === metric} onClick={() => changeMetric(m)}>
          {tx({ mean: '平均距离', closest: '最小距离', share: '最近占比' }[m])}
        </button>
      ))}</div>
      <ol className="ss-rank">{ranked.slice(0, 3).map((n, i) => {
        const value = n[metric], width = 100 * value / (metric === 'share' ? 1 : ranked[2][metric])
        return <li key={n.id} data-first={i === 0 || undefined}>
          <span>{tx(BODIES[n.id].name)}</span><i style={{ width: width + '%' }} />
          <b>{metric === 'share' ? number(value * 100, 1) + '%' : value.toFixed(centre === 'neptune' ? 3 : 2) + ' AU'}</b>
        </li>
      })}</ol>
    </section>}
    <Transport label={tx('测量时间')} value={at} playing={playing} playLabel={tx(playing ? '暂停' : '播放')} onPlay={play} onChange={seek}
      step={1 / (watch.samples - 1)}
      note={ask ? undefined : number(index + 1) + ' ' + (en && at === 0 ? 'sample' : tx('次采样')) + ' · ' + tx(BODIES[nearest].name) + ' ' + distance.toFixed(2) + ' AU'}
      readout={date(dayAt(centre, live.today, at))} />
  </>
}

export function DestinationList({ fly, onPick, close }: { fly: boolean; onPick: (id: BodyId) => void; close: () => void }) {
  const tx = useExperienceI18n(), ref = useRef<HTMLDialogElement>(null)
  // A development remount queues a stale close event. Ignore it if the dialog is already open again.
  useEffect(() => { const dialog = ref.current; dialog?.showModal(); return () => dialog?.close() }, [])
  const bodies = fly ? DESTINATIONS : STOPS.flatMap(id => [id, ...moonsOf(id)])
  return (
    <dialog className="ss-list" ref={ref} aria-label={tx('选择星球')} onClose={e => { if (!e.currentTarget.open) close() }} onCancel={close} onKeyDown={e => e.stopPropagation()} onClick={e => { if (e.target === ref.current) close() }}>
      <div><header><h3>{tx(fly ? '选择目的地' : '选择星球')}</h3><button type="button" className="wk-round" aria-label={tx('关闭')} onClick={close}><X /></button></header>
        <div className="ss-choices">{bodies.map(id => <button key={id} type="button" onClick={() => onPick(id)}>
          <i className="ss-dot" style={{ background: BODIES[id].tone }} />{tx(BODIES[id].name)}
        </button>)}</div>
      </div>
    </dialog>
  )
}
