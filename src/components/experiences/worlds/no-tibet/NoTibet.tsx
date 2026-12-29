import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowCounterClockwise, ArrowLineDown, CalendarBlank, Drop, GlobeHemisphereEast, Path, Wind as WindIcon } from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareableState } from '~/components/experiences/useShareableState'
import { Action, Card, Hint, ModeBar, Tabs, Tool, Tools, Transport, WorldStage, WorldTitle } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { readNumber, readOption } from '~/lib/share-state'
import { gaugeWithout, jiangnan, lap, places, rainOn, shareLeft, type ModelId } from './model'
import type { Shot } from './Rig'
import { Scene, type Gauge } from './Scene'
import { YearChart } from './YearChart'
import './styles/no-tibet.css'

const modes = ['look', 'lap', 'press', 'year', 'south'] as const
type ModeId = (typeof modes)[number]
const seasons = ['spring', 'meiyu', 'summer'] as const
type Season = (typeof seasons)[number]
const seasonMonth: Record<Season, number> = { spring: 3, meiyu: 5, summer: 7 }
const runs = ['fio', 'fgoals', 'bare'] as const
type Run = (typeof runs)[number]

const shots: Record<Exclude<ModeId, 'lap'>, Shot> = {
  look: { lon: 98, lat: 25, distance: 36, tilt: 14, facing: 0 },
  // low, from the south: the front of the plateau like a wall, and Jiangnan beside it; on a phone Jiangnan in front and the wall behind
  press: { lon: 98.5, lat: 29, distance: 9, tilt: 60, facing: -26, tall: 44, dawn: 34, upright: { lon: 109.5, lat: 28, distance: 7.2, tilt: 58, facing: -60 }, flat: { lon: 99, lat: 29.5, distance: 9.4 }, short: { nudge: [0, .1] }, low: { distance: 11.5, nudge: [.15, -.06] } },
  year: { lon: 106, lat: 25, distance: 14, tilt: 26, facing: 0, upright: { lon: 105, lat: 12, distance: 15, tilt: 14 }, flat: { lon: 112 } },
  south: { lon: 117.4, lat: 33.4, distance: 5.8, tilt: 50, facing: -10, upright: { lat: 29.8, distance: 6.2 }, flat: { lon: 119.4, lat: 34.6, distance: 6.4 } },
}

const monthNames = ['一月', '二月', '三月', '四月', '五月', '六月', '七月', '八月', '九月', '十月', '十一月', '十二月']
const fill = (text: string, values: Record<string, string | number>) => text.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ''))

export function NoTibet({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n()
  // A shared link opens where the sender was.
  const incoming = useIncomingShareState()
  const [mode, setMode] = useState<ModeId>(() => readOption(incoming, 'mode', modes, 'look'))
  const [press, setPress] = useState(() => readNumber(incoming, 'press', 0, { min: 0, max: 1 }))
  const [pressing, setPressing] = useState<0 | 1 | -1>(0)
  const [season, setSeason] = useState<Season>(() => readOption(incoming, 'season', seasons, 'spring'))
  const [month, setMonth] = useState(() => readNumber(incoming, 'month', 2, { min: 0, max: 12 }))
  const [playing, setPlaying] = useState(true)
  const [stop, setStop] = useState(() => Math.round(readNumber(incoming, 'stop', 0, { min: 0, max: lap.length - 1 })))
  const [run, setRun] = useState<Run>(() => readOption(incoming, 'run', runs, 'fio'))
  const [wind, setWind] = useState(true)
  const [view, setView] = useState(0)
  const clock = useRef({ month, press })
  useShareableState({ state: { mode, press, season, month: Math.round(month * 10) / 10, stop, run } })

  const model: ModelId = run === 'fgoals' ? 'fgoals' : 'fio'
  const yearRuns = mode === 'look' || (mode === 'year' && playing)
  useEffect(() => {
    if (!yearRuns) return
    let frame = 0, last = performance.now()
    const tick = (time: number) => {
      const passed = Math.max(0, Math.min(.1, (time - last) / 1000)); last = time
      setMonth(value => (value + passed * .55) % 12)
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [yearRuns])
  // The play button presses the mountains down, or lifts them again.
  useEffect(() => {
    if (mode !== 'press' || pressing === 0) return
    let frame = 0, last = performance.now()
    const tick = (time: number) => {
      const passed = Math.max(0, Math.min(.1, (time - last) / 1000)); last = time
      setPress(value => {
        const next = Math.min(1, Math.max(0, value + pressing * passed * .42))
        if (next === (pressing > 0 ? 1 : 0)) setPressing(0)
        return next
      })
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [mode, pressing])

  const enter = (next: ModeId) => {
    setMode(next)
    if (next === 'press') { setPress(0); setPressing(0) }
    if (next === 'year') { setPress(press > .5 ? 1 : 0); setPlaying(true) }
    if (next === 'south') setPress(1)
    if (next === 'look' || next === 'lap') setPress(0)
  }
  const toggle = () => setPressing(pressing !== 0 ? 0 : press > .5 ? -1 : 1)
  // The hand on the plateau pushes for as long as it stays there; on flat ground it lifts the plateau again.
  const lean = (down: boolean) => setPressing(down ? press > .97 ? -1 : 1 : 0)

  const here = lap[stop]!
  const stopText: Partial<Record<(typeof lap)[number]['id'], [string, string]>> = {
    hangzhou: [tx('杭州'), tx('大陆东岸。夏天，太平洋上的高压把海上的湿空气往这边送，雨水充足。')],
    multan: [tx('木尔坦，巴基斯坦'), tx('大陆中间。夏季风走到这里已经很弱，一年只下几场雨。')],
    basra: [tx('巴士拉，伊拉克'), tx('空气常年在这条纬线上空下沉，云长不起来。')],
    cairo: [tx('开罗，埃及'), tx('撒哈拉的东头。没有尼罗河，这里就是沙漠。')],
    sahara: [tx('撒哈拉，阿尔及利亚'), tx('世界上最大的热沙漠，和江南几乎在同一条纬线上。')],
    jacksonville: [tx('杰克逊维尔，美国'), tx('又到了大陆东岸，雨又多了。它背后并没有青藏高原。')],
    neworleans: [tx('新奥尔良，美国'), tx('墨西哥湾的湿空气让它比杭州还湿。江南多雨，位置本身就占了很大功劳。')],
    sonora: [tx('索诺拉，墨西哥'), tx('大陆西侧，又是沙漠。同一条纬线，东岸湿、西边干。')],
  }

  const pair = jiangnan[model], at = seasonMonth[season]
  const names = {
    spring: tx('四月，春雨'), meiyu: tx('六月，梅雨'), summer: tx('八月，盛夏'),
  }
  const why = {
    spring: tx('西风撞上高原，被分到两侧。绕过南侧的一股转成西南风，把湿空气送到江南。高原压平，西风直接穿过去，春雨就少了一半甚至更多。'),
    meiyu: tx('有高原时，雨在长江一带排成一条带，停住不走，这就是梅雨。高原压平，雨带散开，江南的雨少了三分之一到一半。'),
    summer: tx('盛夏江南的雨没有少。变化大的在别处：恒河平原一年的雨少了一半以上，蒙古高原反而多了八成以上。'),
  }

  const gauges = useMemo<Gauge[]>(() => {
    const mm = (value: number | string) => fill(tx('{n} 毫米'), { n: value })
    if (mode === 'lap') return lap.map((s, i) => ({ id: s.id, lon: s.lon, lat: s.lat, mm: places[s.id], label: stopText[s.id]![0].split(/[，,]/)[0]!, value: mm(places[s.id]), tone: s.dry ? 'without' : 'now', quiet: i !== stop }))
    if (mode !== 'south') return []
    return [
      { id: 'now', lon: 116.4, lat: 30.2, mm: jiangnan.observed.annual, label: tx('江南，今天'), value: mm(jiangnan.observed.annual), tone: 'now' },
      { id: 'without', lon: 119.6, lat: 30.2, mm: run === 'bare' ? 300 : gaugeWithout(model), label: tx('没有高原'), value: run === 'bare' ? mm('200–400') : fill(tx('约 {n} 毫米'), { n: gaugeWithout(model) }), tone: 'without' },
      { id: 'beijing', lon: 116.4, lat: 39.9, mm: places.beijing, label: tx('北京，今天'), value: mm(places.beijing), tone: 'other' },
    ]
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, stop, run, model, tx])

  const shot: Shot = mode === 'lap' ? { lon: here.lon, lat: 20, distance: 17, tilt: 22, facing: 0, upright: { lat: 14 }, flat: { lon: here.lon + 6 } } : shots[mode]
  const nowMonth = mode === 'press' ? at : month
  const today = rainOn(model, mode === 'press' ? at : month, press)
  const months = monthNames.map(name => tx(name))
  const monthName = months[Math.round(month) % 12]!
  const left = Math.round((1 - shareLeft(model)) * 100)

  return (
    <div className="nt">
    <WorldStage id="no-tibet" label={tx('没有青藏高原，江南会不会变成沙漠？')} controls={controls} shade="side">
      <Scene
        wish={{ press: mode === 'look' || mode === 'lap' ? 0 : press, month: nowMonth, running: yearRuns, model, bare: mode === 'south' && run === 'bare' ? 1 : 0 }}
        shot={shot} shotKey={`${mode} ${mode === 'lap' ? stop : ''} ${view}`} beside={mode === 'look'} drift={mode === 'look'}
        clouds={mode === 'lap' ? 0 : mode === 'south' ? 0 : 1} wind={!wind || mode === 'lap' || mode === 'south' ? 0 : mode === 'look' ? .55 : mode === 'press' ? 1 : .8}
        near={mode === 'south'} gauges={gauges} gaugeScale={mode === 'lap' ? 2.6 : 1} parallel={mode === 'lap'}
        names={mode === 'lap' || mode === 'south' ? [] : [{ lon: 89, lat: 33.5, text: tx('青藏高原'), value: mode === 'press' && press < .03 && pressing === 0 ? tx('按住，往下压') : undefined, ask: true }, { lon: 117.5, lat: 29.5, text: tx('江南'), value: mode === 'look' ? undefined : fill(tx('每天 {n} 毫米'), { n: today.toFixed(1) }) }]}
        clock={clock} onPlateau={mode === 'press' ? lean : undefined} curtain={mode === 'press' ? 1 : 0}
      />

      {mode === 'look' && (
        <WorldTitle opening title={tx('没有青藏高原，江南会不会变成沙漠？')} text={tx('江南和撒哈拉在同一条纬线上，一个多雨，一个是沙漠。把高原按下去，看雨还来不来。')}>
          <Action primary icon={ArrowLineDown} onClick={() => enter('press')}>{tx('按下高原')}</Action>
        </WorldTitle>
      )}

      {mode === 'lap' && (
        <>
          <WorldTitle title={tx('同一条纬线，东岸湿，西边干')} text={tx('沿北纬 30° 绕地球一圈。水柱是一年的雨，橙圈以下算沙漠。')} />
          <Card kicker={fill(tx('第 {n} 站，共 {all} 站'), { n: stop + 1, all: lap.length })} title={`${stopText[here.id]![0]} · ${fill(tx('{n} 毫米'), { n: places[here.id] })}`}
            onPrevious={() => setStop((stop + lap.length - 1) % lap.length)} onNext={() => setStop((stop + 1) % lap.length)} previousLabel={tx('往东一站')} nextLabel={tx('往西一站')}>
            <p>{stopText[here.id]![1]}</p>
          </Card>
        </>
      )}

      {mode === 'press' && (
        <>
          <Tabs label={tx('选季节')} value={season} onChange={setSeason} tabs={seasons.map(id => ({ id, label: names[id] }))} />
          <WorldTitle title={fill(tx('江南每天的雨：{a} → {b} 毫米'), { a: pair.now.daily[at]!.toFixed(1), b: pair.flat.daily[at]!.toFixed(1) })} text={why[season]} />
          <Transport label={tx('把高原按下去')} value={press} onChange={value => { setPressing(0); setPress(value) }} playing={pressing !== 0} onPlay={toggle}
            playLabel={press > .5 ? tx('抬起来') : tx('按下去')} start={tx('今天')} end={tx('压到 500 米')}
            note={tx('高度放大了 44 倍。实验把亚洲别的高山也一起压到 500 米；只模拟了两头，中间是过渡。')} />
        </>
      )}

      {mode === 'year' && (
        <>
          <Tabs label={tx('有没有高原')} value={press > .5 ? 'flat' : 'now'} onChange={id => setPress(id === 'flat' ? 1 : 0)} tabs={[{ id: 'now', label: tx('有高原') }, { id: 'flat', label: tx('没有高原') }]} />
          <WorldTitle title={tx('丢掉的是春雨和梅雨')} text={tx('二月到六月，江南的雨合计少了一半左右；七八月没有少。')} />
          <Card kicker={tx('江南平均每天的雨，毫米')} title={monthName}>
            <YearChart now={pair.now.daily} flat={pair.flat.daily} clock={clock} months={months} label={tx('江南平均每天的雨，毫米')} names={[tx('有高原'), tx('没有高原')]} />
            <div className="nt-pick" role="group" aria-label={tx('换一个气候模式')}>
              {(['fio', 'fgoals'] as const).map(id => <button key={id} type="button" aria-pressed={model === id} onClick={() => setRun(id)}>{tx(id === 'fio' ? '模拟一' : '模拟二')}</button>)}
            </div>
          </Card>
          <Transport label={tx('月份')} value={month} max={11.99} step={0.01} onChange={value => { setPlaying(false); setMonth(value) }} playing={playing} onPlay={() => setPlaying(!playing)}
            playLabel={playing ? tx('停在这个月') : tx('走一年')} readout={monthName} />
        </>
      )}

      {mode === 'south' && (
        <>
          <Tabs label={tx('选一次模拟')} value={run} onChange={setRun} tabs={[{ id: 'fio', label: tx('模拟一') }, { id: 'fgoals', label: tx('模拟二') }, { id: 'bare', label: tx('全球都没有山') }]} />
          <WorldTitle title={run === 'bare' ? tx('最极端的一次：变成草原') : tx('少三分之一，还不是沙漠')} text={tx('水柱是一年的雨，橙圈以下算沙漠。')} />
          <Card kicker={run === 'bare' ? tx('全球都没有山') : tx(run === 'fio' ? '模拟一' : '模拟二')} title={run === 'bare' ? tx('只剩 200–400 毫米') : fill(tx('一年的雨少 {n}%'), { n: left })}>
            {run === 'bare' ? (
              <>
                <p>{tx('这次模拟把全世界的山都抹平，网格也粗得多。从北非到中国东部连成一条旱带，江南落在半干旱的一段。')}</p>
                <p>{tx('地层里也有线索：高原长高以前，中国东部确实有过一条旱带。所以这个问题还没有完全说定。')}</p>
              </>
            ) : (
              <>
                <p>{fill(tx('按今天的实测雨量折算，还剩约 {n} 毫米，接近北京的两倍。模拟的 36 年里，最旱的一年也有 {dry} 毫米。'), { n: gaugeWithout(model), dry: pair.flat.driestYear })}</p>
                <p>{tx('两个独立的气候模式，结果很接近：高原给江南的是春雨和梅雨，海洋给了剩下的。')}</p>
              </>
            )}
          </Card>
        </>
      )}

      <ModeBar label={tx('选择体验')} value={mode} onChange={enter} modes={[
        { id: 'look', label: tx('看亚洲'), icon: GlobeHemisphereEast },
        { id: 'lap', label: tx('绕一圈'), icon: Path },
        { id: 'press', label: tx('按高原'), icon: ArrowLineDown },
        { id: 'year', label: tx('走一年'), icon: CalendarBlank },
        { id: 'south', label: tx('去江南'), icon: Drop },
      ]} />
      <Hint>{mode === 'press' ? tx('按住高原，往下压') : tx('拖动 · 滚轮或双指缩放')}</Hint>
      <Tools>
        {(mode === 'look' || mode === 'press' || mode === 'year') && <Tool icon={WindIcon} label={tx('显示风')} pressed={wind} onClick={() => setWind(!wind)} />}
        <Tool icon={ArrowCounterClockwise} label={tx('复位')} onClick={() => setView(count => count + 1)} />
      </Tools>
    </WorldStage>
    </div>
  )
}
