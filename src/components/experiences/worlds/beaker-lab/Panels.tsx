import { Flask } from '@phosphor-icons/react'
import { usePanel } from './usePanel'
import { Action, Card } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { Picker } from './Atlas'
import type { ReactionId } from './chemistry/atlas'
import { CALCITE_MASS, CO2_MASS } from './chemistry/ledger'
import { Falls, mass, Rows, Scale, type Controls } from './Readings'

function Facts({ ui, lab }: Controls) {
  const tx = useExperienceI18n(), a = ui.reading, mode = ui.bench.mode
  return <>
    {mode === 'snow' && <>
      <strong className="bl-equation">Ca²⁺ + CO₃²⁻ → CaCO₃↓</strong>
      <p>{tx('一个钙离子配一个碳酸根，结成碳酸钙。钠和氯留在水里，没有参加。')}</p>
      <Falls ui={ui} />
      <Rows data={[
        [tx('结出的碳酸钙'), mass(a.solidMg)],
        [tx('最多能结出'), mass(Math.min(a.calcium, a.carbonate) * CALCITE_MASS)],
      ]} />
      <small>{tx('按 25 °C 方解石的溶解平衡算。总有一丁点留在水里，所以到不了最多。')}</small>
    </>}
    {mode === 'gas' && <>
      <strong className="bl-equation">CH₃COOH + HCO₃⁻ → CH₃COO⁻ + CO₂↑ + H₂O</strong>
      <p>{tx('二氧化碳里的碳来自小苏打，不是来自醋酸。')}</p>
      <Rows data={[[tx('还在杯里的二氧化碳'), mass(a.gas * CO2_MASS)], [tx('飘走的二氧化碳'), mass(a.escapedMg)]]} />
      <small>{tx('把飘走的也算上，倒进去多少，现在还是多少。放气的快慢是示意。')}</small>
    </>}
    {mode === 'ph' && <>
      <strong className="bl-equation">CH₃COOH + OH⁻ → CH₃COO⁻ + H₂O</strong>
      <p>{tx('紫甘蓝里的花青素会随酸碱变色。酸里偏红，碱里偏绿。')}</p>
      <div className="bl-scale-row"><Scale ph={a.ph!} /><span><i>{tx('酸')}</i><i>{tx('碱')}</i></span></div>
      <small>{tx('pH 按 25 °C 的解离平衡算。颜色照 pH 2 到 12 的色卡画，真菜汁会有深浅。')}</small>
    </>}
    {mode === 'blank' && <>
      <strong className="bl-equation">NaCl → Na⁺ + Cl⁻</strong>
      <p>{tx('盐一溶就散成两种离子。再加水，只是离得更远。')}</p>
    </>}
    <p className="bl-care">{tx('屏幕里的演示，快慢和气泡大小都是示意。请勿照做。')}</p>
    <Action icon={Flask} onClick={() => lab.toggle('reactions')}>{tx('另外八种反应')}</Action>
  </>
}

export function Panels(props: Controls & { choose: (id: ReactionId) => void }) {
  const tx = useExperienceI18n(), { lab, ui } = props
  const ref = usePanel(ui.panel)
  if (!ui.panel) return null
  return <div className="bl-panels" data-tab={ui.panel} ref={ref} key={ui.panel}>
    <Card title={tx(ui.panel === 'facts' ? '怎么回事' : '另外八种反应')} closeLabel={tx('关闭')} onClose={() => lab.toggle(null)}>
      {ui.panel === 'facts' ? <Facts {...props} /> : <Picker choose={props.choose} />}
    </Card>
  </div>
}
