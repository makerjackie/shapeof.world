/** Words and buttons for the drop of tin. */
import { useRef } from 'react'
import { ArrowCounterClockwise, Crosshair, Lightning } from '@phosphor-icons/react'
import { Action, Hint, Tabs, Transport, WorldTitle } from '~/components/experiences/world-kit'
import { Readout } from '~/components/experiences/world-ui'
import { reelSeconds, type Tin, type TinReport } from './tin'

export type Tx = (text: string) => string
const slowest = 5

export function TinPanel({ tx, tin, report, later }: { tx: Tx; tin: Tin; report: TinReport; later: (job: () => void) => void }) {
  const best = useRef(0); if (report.outcome) best.current = Math.max(best.current, report.yield)
  /** 1,230,000 becomes 120 万 or 1.2 million. */
  const slower = (times: number) => {
    if (!times) return tx('定住了')
    if (times < 1.5) return tx('真实速度')
    const two = Number(times.toPrecision(2)); return two >= 1e4 ? tx('慢 {n} 万倍').replace('{n}', String(Math.round(two / 1e3) / 10)).replace('{m}', two >= 1e6 ? `${two / 1e6} million` : `${two / 1e3} thousand`) : tx('慢 {n} 倍').replace('{n}', two.toLocaleString('en-US'))
  }
  const percent = (part: number) => `${(part * 100).toFixed(1)}%`, wide = tx('{n} 微米').replace('{n}', report.wide.toFixed(0))
  const time = tx('{n} 微秒').replace('{n}', `${report.time < 0 ? '−' : '+'}${Math.abs(report.time).toFixed(report.phase === 'fire' ? 2 : 1)}`)
  const story = { coming: { title: tx('一滴熔化的锡飞过来'), text: tx('直径 27 微米，比头发丝还细，一秒飞 80 米。后面的大碗是一面镜子，等着收光。') }, flat: { title: tx('第一枪：压扁'), text: tx('激光轻轻一碰，锡滴摊成一张薄饼，平均只有 80 纳米厚，比流感病毒还薄。') }, fire: { title: tx('第二枪：打成火球'), text: tx('强激光把锡饼烧成二十多万度的气体，比太阳表面热几十倍。就这一瞬间，它发出 13.5 纳米的光。') }, blast: { title: tx('红的是冲击波'), text: tx('镜子前面留着一层很稀的氢气，挡住飞溅的锡。爆炸把它推开，算法和超新星爆发是同一个公式。') } }[report.phase]
  const share = percent(report.yield), ends = {
    good: { title: tx('打中了！'), text: tx('激光的 {n} 变成了要用的光。真机器每秒要这样打中五万滴，一直不停。') },
    early: { title: tx('打早了'), text: tx('锡饼还没摊开，激光大多从旁边漏过去，只有 {n} 变成了要用的光。') },
    late: { title: tx('打晚了'), text: tx('锡从饼边甩出去，变成了小珠子，激光够不着，只有 {n} 变成了要用的光。') },
    askew: { title: tx('打歪了'), text: tx('第一枪没打在正中，锡饼斜着飞，只有 {n} 变成了要用的光。') },
    round: { title: tx('没压扁就打'), text: tx('锡滴太小，激光大多从旁边过去了，只有 {n} 变成了要用的光。所以才要先压扁。') },
    soon: { title: tx('还没飞到'), text: tx('激光早到了一步，打了个空。等它飞进红光里再开枪。') },
    miss: { title: tx('没打着'), text: tx('它一秒飞 80 米，已经过去了。下面有个口子接住没打中的锡。') },
    spent: { title: tx('等太久了'), text: tx('锡饼自己缩回去，碎成了小珠子。留给第二枪的时间，只有几微秒。') },
  }
  const power = Math.log10(report.slow || 1)
  return <>
    <Tabs label={tx('怎么看')} value={report.mode} onChange={mode => later(() => tin.enterMode(mode))} tabs={[{ id: 'slow', label: tx('慢动作') }, { id: 'play', label: tx('我来打') }, { id: 'fast', label: tx('真实速度') }]} />
    {report.mode === 'slow' && <>
      <WorldTitle {...story} />
      <Readout rows={[[tx('时间'), slower(report.slow)], report.phase === 'coming' || report.phase === 'flat' ? [tx('锡有多宽'), wide] : [tx('变成有用的光'), share]]} />
      <Transport label={tx('时间')} value={report.at} min={0} max={reelSeconds} step={0.01} onChange={at => tin.seek(at)} playing={report.playing} onPlay={() => { tin.state.playing = !report.playing }} playLabel={report.playing ? tx('停下') : tx('播放')} readout={time} />
    </>}
    {report.mode === 'play' && <>
      {report.outcome
        ? <WorldTitle title={ends[report.outcome].title} text={ends[report.outcome].text.replace('{n}', share)}><Action primary icon={ArrowCounterClockwise} onClick={() => tin.again()}>{tx('再来一滴')}</Action></WorldTitle>
        : report.phase === 'coming'
          ? <WorldTitle title={tx('飞进红光里，就开枪')} text={tx('点画面或按钮。第一枪压扁它，第二枪才发光。')}><Action primary icon={Crosshair} onClick={() => tin.fire()}>{tx('第一枪')}</Action><Action icon={Lightning} onClick={() => tin.fire(true)}>{tx('不压扁，直接轰')}</Action></WorldTitle>
          : <WorldTitle title={tx('等它摊开，再开第二枪')} text={tx('太早还没摊开，太晚又缩回去了。')}><Action primary icon={Lightning} onClick={() => tin.fire()}>{tx('第二枪')}</Action></WorldTitle>}
      <Readout rows={[[tx('锡有多宽'), wide], best.current > 0 && [tx('最好一次'), percent(best.current)]]} />
    </>}
    {report.mode === 'fast' && <>
      <WorldTitle title={power < 0.05 ? tx('一秒五万滴') : tx('把时间放回去')} text={power < 0.05 ? tx('每一滴都打两次。眼睛分不清一下一下的闪，只看见一盏不灭的灯。') : tx('往右拖，时间越来越接近真实速度。')} />
      <Readout rows={[[tx('打掉的锡滴'), Math.floor(report.rate).toLocaleString('en-US')]]} />
      <Transport label={tx('时间放慢多少')} value={slowest - Math.min(slowest, tin.state.power)} min={0} max={slowest} step={0.01} onChange={value => { tin.state.power = slowest - value }} readout={slower(report.slow)} />
    </>}
    {report.mode !== 'play' && <Hint>{tx('拖动旋转 · 滚轮或双指放大')}</Hint>}
  </>
}
