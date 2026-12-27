import { useI18n } from '~/i18n'
import { useExperienceI18n } from '~/i18n/experience'
import { Card, Slider } from '~/components/experiences/world-kit'
import { worldPath } from '~/lib/world-urls'
import { encodeShareState } from '~/lib/share-state'
import {
  COOL_K, HOT_K, SPECTRUM_MAX, SPECTRUM_MIN, relativeLabel, relativeLight, wavelength, type Observation,
} from '../thermal'

const span = SPECTRUM_MAX - SPECTRUM_MIN
const y = (fraction: number) => 93 - 86 * fraction
const curve = (kelvin: number) => Array.from({ length: span + 1 }, (_, i) =>
  (i === 0 ? 'M' : 'L') + i + ' ' + y(relativeLight(SPECTRUM_MIN + i, kelvin)).toFixed(3),
).join(' ')
const solid = curve(HOT_K)
const dashed = curve(COOL_K)

export function ThermalWindow({ observation, sparkK, onRead, onReset, onClose }: {
  sparkK?: number
  observation: Observation
  onRead(nm: number): void
  onReset(): void
  onClose(): void
}) {
  const tx = useExperienceI18n()
  const { locale } = useI18n()
  const { nm, via } = observation
  const revealed = via !== 'ready'
  const hotter = relativeLight(nm, HOT_K)
  const cooler = relativeLight(nm, COOL_K)
  const spark = sparkK && sparkK > 0 ? relativeLight(nm, sparkK) : null
  const value = nm.toFixed(1) + ' nm'
  const readout = HOT_K + ' K · ' + relativeLabel(hotter) + ' / ' + COOL_K + ' K · ' + relativeLabel(cooler)
  const table = worldPath('periodic-table', locale) + '?s=' + encodeShareState({ step: 'table' })

  return <Card title={tx('拖动白线，比较两颗火星')} kicker={tx('黑体示意 · 各以 700 nm 为 100%')}
    onClose={onClose} closeLabel={tx('回到火焰')}>
    <div className="cf-spectrum" data-observation={via}>
      <div className="cf-radiance">
        <span>{HOT_K} K <b>{relativeLabel(hotter)}</b></span>
        <span>{COOL_K} K <b>{relativeLabel(cooler)}</b></span>
      </div>
      <div className="cf-graph" onKeyDown={e => {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft' || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return
        e.preventDefault()
        onRead(wavelength(nm + (e.key === 'ArrowRight' ? 1 : -1)))
      }}>
        <svg aria-hidden="true" viewBox="0 0 300 100" preserveAspectRatio="none">
          <path d="M0 7H300M0 50H300M0 93H300M100 7V93M200 7V93" stroke="currentColor" opacity=".23"/>
          <path d={solid + ' L300 93Z'} fill="#ffb46224"/>
          <path d={solid} fill="none" stroke="#ffc586" strokeWidth="2.5"/>
          <path d={dashed} fill="none" stroke="#b5dce4" strokeWidth="2.5" strokeDasharray="6 4"/>
          <g transform={'translate(' + (nm - SPECTRUM_MIN) + ' 0)'} fill="#ffffff">
            <rect x="-7" width="14" height="100" opacity=".14"/>
            <path d="M0 0V100" stroke="#ffffff" strokeWidth="1.5"/>
            <circle cy={y(hotter)} r="4" fill="#ffc586" stroke="#25150b" strokeWidth="1.5"/>
            <rect x="-3.5" y={y(cooler)-3.5} width="7" height="7" fill="#b5dce4" stroke="#07151b" strokeWidth="1.5"/>
          </g>
        </svg>
        <Slider label={tx('火星光谱观察窗')} min={SPECTRUM_MIN} max={SPECTRUM_MAX} step={.1}
          value={nm} readout={value + ' · ' + readout} onChange={v => onRead(wavelength(v))}/>
      </div>
      <div className="cf-scale">
        <span>{SPECTRUM_MIN}</span><output>{value}</output><span>{SPECTRUM_MAX}</span>
      </div>
      <div className="cf-spark-reading">
        <span>{tx('场景火星 · 模拟')}</span>
        <b>{spark !== null && sparkK ? Math.round(sparkK) + ' K · ' + relativeLabel(spark) : tx('暂无读数')}</b>
      </div>
    </div>
    <p role="status">{!revealed ? tx('从短波扫到长波，能找到没有光的间隙吗？')
      : nm === SPECTRUM_MAX ? tx('各自以这里为基准，所以都是 100%。实际辐射仍是高温的更强。')
      : tx('火星和热烟炱发出连续的热辐射。火焰里的分子还能发出特定波段的光。')}</p>
    <div className="cf-observe-links">
      {revealed && <button type="button" onClick={onReset}>{tx('重新观察')}</button>}
      <a href={table}>{tx('回元素展柜')} →</a>
    </div>
  </Card>
}
