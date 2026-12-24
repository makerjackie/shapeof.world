/** Words and controls for the way in, from a fingertip to one line. */
import type { RefObject } from 'react'
import { Hint, Tabs, Transport, WorldTitle } from '~/components/experiences/world-kit'
import { steps, type SizePlace, type SizeReport } from './size'
import type { Tx } from './TinPanel'

const units = [[1e-3, 'mm'], [1e-6, 'um'], [1e-9, 'nm']] as const
export function SizePanel({ tx, size, report, stage }: { tx: Tx; size: SizePlace; report: SizeReport; stage: RefObject<HTMLDivElement | null> }) {
  const length = (metres: number) => { const [unit, name] = units.find(([u]) => metres >= u * 0.999) ?? units[2]; const n = Number((metres / unit).toPrecision(2)); return { mm: tx('{n} 毫米'), um: tx('{n} 微米'), nm: tx('{n} 纳米') }[name].replace('{n}', String(n)) }
  // A ruler with a round number on it, as long as fits a sixth of the picture.
  const box = stage.current?.getBoundingClientRect(), each = report.tall * (box && box.width <= 720 ? 1.7 : 1) / (box?.height || 800), most = (box ? Math.min(150, box.width * 0.3) : 150) * each, ten = 10 ** Math.floor(Math.log10(most)), long_ = [5, 2, 1].map(k => k * ten).find(x => x <= most) ?? ten
  const words = {
    finger: { title: tx('指尖上的一块芯片'), text: tx('一厘米见方。上面的线，放大一万倍才勉强看得见一根。') },
    hair: { title: tx('头发盖得住两千多根线'), text: tx('头发丝粗约 70 微米。线宽 13 纳米，空隙也是 13 纳米，一根头发能盖住约 2,700 根。') },
    cell: { title: tx('红细胞也大得很'), text: tx('它宽约 8 微米。颜色一块一块的，是因为线太密，看不出单根，只看得到它们散开的彩色。') },
    virus: { title: tx('病毒躺在四五根线上'), text: tx('流感病毒宽约 120 纳米。金色的一根是 13 纳米，空隙也是 13 纳米。') },
    line: { title: tx('这就是一根线'), text: tx('13 纳米宽，只有 24 格硅晶体那么宽。这么细的东西，就是用光一次晒出来的。') },
  }[report.step]
  return <>
    <Tabs label={tx('和谁比')} value={report.step} onChange={id => size.go(id)} tabs={steps.map(id => ({ id, label: { finger: tx('指尖'), hair: tx('头发'), cell: tx('红细胞'), virus: tx('病毒'), line: tx('一根线') }[id] }))} />
    <WorldTitle {...words} />
    <div className="euv-ruler" data-experience-overlay="true"><i style={{ width: long_ / each }} /><span>{length(long_)}</span></div>
    <Transport label={tx('放大')} value={report.at} min={0} max={1} step={0.001} onChange={at => size.seek(at)} playing={report.playing} onPlay={() => { if (report.playing) size.state.playing = false; else size.play() }} playLabel={report.playing ? tx('停下') : tx('播放')} readout={length(report.tall)} />
    <Hint>{tx('滚轮或双指放大 · 拖动旋转')}</Hint>
  </>
}
