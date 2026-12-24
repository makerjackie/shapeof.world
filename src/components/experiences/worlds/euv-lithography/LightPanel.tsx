/** Words and controls for the way of the light through the machine. */
import { useState } from 'react'
import { ArrowRight, CornersOut, FastForward } from '@phosphor-icons/react'
import { Action, Hint, Tabs, Tool, Tools, Transport, WorldTitle } from '~/components/experiences/world-kit'
import { Readout } from '~/components/experiences/world-ui'
import { Ladder } from './Ladder'
import type { Machine, MachineReport } from './machine'
import { bounces, left } from './model'
import { bounced, entry, stops } from './path'
import type { Tx } from './TinPanel'

export function LightPanel({ tx, light, report }: { tx: Tx; light: Machine; report: MachineReport }) {
  const [count, setCount] = useState<number>(bounces), { state } = light, last = stops.length - 1, near = Math.min(last, Math.round(report.at)), id = stops[near]!.id, now = bounced(report.at)
  const story = {
    source: { title: tx('光从这里出发'), text: tx('锡滴在碗底上方炸开，碗形的镜子把四面八方的光，拢向一个点。') },
    focus: { title: tx('钻过一个小口'), text: tx('光从这里进入主机。往后每碰到一面镜子，就少一截。') },
    field: { title: tx('先把光铺匀'), text: tx('这面镜子由许多小镜子拼成，能分别转动，把光调成需要的形状。') },
    pupil: { title: tx('先把光铺匀'), text: tx('这面镜子由许多小镜子拼成，能分别转动，把光调成需要的形状。') },
    relay: { title: tx('镜子上叠了一百多层膜'), text: tx('一层钼、一层硅，每层只有几纳米。光滑的金属面几乎不反射这种光，叠起来才能反射七成。') },
    mask: { title: tx('掩模：要晒的图案'), text: tx('图案做在一面镜子上，比晒出来的大四倍。露出镜面的地方反光，盖住的地方不反。') },
    shrink: { title: tx('六面镜子，把图缩小'), text: tx('这些镜子平得惊人。放大到德国那么大，最高的鼓包也只有 1 毫米。') },
    wafer: report.rush ? { title: tx('一边狂奔，一边对准'), text: tx('硅片的位置，误差不到四分之一纳米，约一个硅原子那么宽。每秒检查、修正两万次。') }
      : { title: tx('到硅片，只剩百分之一二'), text: tx('所以光源要那么猛。硅片和掩模反着方向跑，边跑边晒，一小时能晒两百多片。') },
  }[id]
  const words = report.whole ? { title: tx('公交车那么大的机器'), text: tx('重约 180 吨，这里切开给你看。这种光眼睛看不见，紫色是我们画上去的。') }
    : report.filling === 'air' ? { title: tx('在空气里走不远'), text: tx('才走 0.14 毫米，就只剩三分之一多一点。所以整台机器里面都要抽成真空。') }
      : report.filling === 'glass' ? { title: tx('玻璃透镜用不了'), text: tx('普通镜头是玻璃做的。这种光钻进玻璃一万分之一毫米，就少掉六成多，所以只能靠镜子反射。') } : story
  const fill = (filling: typeof report.filling) => { state.filling = filling; if (filling === 'vacuum') { if (!report.whole) light.play() } else light.seek(filling === 'air' ? 0.5 : entry + 0.6) }
  const vacuum = report.filling === 'vacuum'
  return <>
    <Tabs label={tx('机器里装什么')} value={report.filling} onChange={fill} tabs={[{ id: 'vacuum', label: tx('抽成真空') }, { id: 'air', label: tx('放进空气') }, { id: 'glass', label: tx('放块玻璃') }]} />
    <WorldTitle {...words}>{report.whole && vacuum ? <Action primary icon={ArrowRight} onClick={() => light.play(true)}>{tx('跟着光走')}</Action> : id === 'wafer' && vacuum ? <Action icon={FastForward} onClick={() => { state.rush = !state.rush }}>{report.rush ? tx('放慢看') : tx('看真实速度')}</Action> : null}</WorldTitle>
    {vacuum && !report.whole && <>
      <Ladder tx={tx} count={count} now={now} onCount={setCount} onPick={bounce => light.seek(bounce ? entry + bounce : entry)} />
      <Transport label={tx('光走到哪里')} value={report.at} min={0} max={last} step={0.01} onChange={at => light.seek(at)} playing={report.playing} onPlay={() => { if (report.playing) state.playing = false; else light.play() }} playLabel={report.playing ? tx('停下') : tx('播放')} readout={tx('剩 {n}').replace('{n}', `${(left(now) * 100).toFixed(now > 6 ? 1 : 0)}%`)} />
    </>}
    {!vacuum && <Readout rows={[[tx('照到硅片的光'), '0']]} />}
    <Hint>{tx('拖动旋转 · 滚轮或双指放大')}</Hint>
    {!report.whole && <Tools><Tool icon={CornersOut} label={tx('看整台机器')} onClick={() => light.overview()} /></Tools>}
  </>
}
