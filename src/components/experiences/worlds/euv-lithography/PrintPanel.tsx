/** Words and controls for printing. */
import { ArrowCounterClockwise, Eraser, Sun, Virus } from '@phosphor-icons/react'
import { Hint, Tabs, Tool, Tools, Transport, WorldTitle } from '~/components/experiences/world-kit'
import { Readout } from '~/components/experiences/world-ui'
import { pairs } from './litho'
import { machines, rayleigh } from './model'
import type { Pattern, PrintPlace, PrintReport } from './print'
import type { Tx } from './TinPanel'

const start: Record<Pattern, number> = { lines: 12, circuit: 8, own: 9 }

export function PrintPanel({ tx, print, report }: { tx: Tx; print: PrintPlace; report: PrintReport }) {
  const { wave, aperture } = machines[report.machine], own = report.pattern === 'own', nanometres = (n: number, digits = 0) => tx('{n} 纳米').replace('{n}', n.toFixed(digits))
  const verdict = own && (report.empty || !report.mine) ? tx('在大板子上画点什么') : report.busy ? tx('正在晒') : own ? tx('你画的，缩小四倍') : { sharp: report.pattern === 'circuit' ? tx('电路晒出来了') : tx('一根根清清楚楚'), rough: tx('快到头了，边都毛了'), gone: tx('糊成一片') }[report.verdict]
  const about = own ? tx('在上面的大板子上画，下面的硅片上就会晒出来。边上的绿球是一个流感病毒。') : report.verdict === 'gone' && !report.busy ? tx('线和线挨得太近，这种光分不开了。往粗里拖一点，又清楚了。') : {
    duv: tx('深紫外光的波长是 193 纳米。最细晒到 38 纳米左右，再细光就分不开了。'), low: tx('波长一下短到 13.5 纳米，一次就能晒出 13 纳米的线。边上的绿球是一个流感病毒。'), high: tx('光还是 13.5 纳米，镜子更大，能收进更斜的光。最细到 8 纳米。') }[report.machine]
  const patterns = [['lines', tx('线条')], ['circuit', tx('电路')], ['own', tx('自己画')]] as const
  return <>
    <Tabs label={tx('用哪种光')} value={report.machine} onChange={machine => print.change({ machine })} tabs={[{ id: 'duv', label: tx('深紫外') }, { id: 'low', label: tx('极紫外') }, { id: 'high', label: tx('极紫外 · 大镜子') }]} />
    <WorldTitle title={verdict} text={about}>
      <div className="euv-choice" role="group" aria-label={tx('晒什么图案')}>{patterns.map(([id, name]) => <button key={id} type="button" aria-pressed={id === report.pattern} onClick={() => { if (id !== report.pattern) print.change({ pattern: id, count: start[id] }) }}>{name}</button>)}</div>
    </WorldTitle>
    <Readout rows={[[tx('光的波长'), nanometres(wave, wave < 100 ? 1 : 0)], [tx('公式算的极限'), nanometres(rayleigh(0.25, wave, aperture), 0)]]} />
    <Transport label={own ? tx('笔有多细') : tx('线有多细')} value={report.count} min={pairs.least} max={pairs.most} step={1} onChange={count => print.change({ count })} start={tx('粗')} end={tx('细')} readout={nanometres(report.width, report.width < 20 ? 1 : 0)} />
    <Hint>{own ? tx('在大板子上拖动，就是画') : tx('拖动旋转 · 滚轮或双指放大')}</Hint>
    <Tools>
      {own && <Tool icon={Eraser} label={tx('擦干净')} onClick={() => print.wipe()} />}
      {own && <Tool icon={ArrowCounterClockwise} label={tx('换回笑脸')} onClick={() => print.smile()} />}
      <Tool icon={Virus} label={tx('放个病毒比一比')} pressed={print.state.virus} onClick={() => print.change({ virus: !print.state.virus })} />
      <Tool icon={Sun} label={tx('再晒一次')} onClick={() => print.expose()} />
    </Tools>
  </>
}
