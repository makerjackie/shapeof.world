import { Card, Tabs } from '~/components/experiences/world-kit'
import { pick, PROFILES, type Locale } from './money-model'
import { HANDS, split, type Land } from './split'
import { TINTS } from './table/tints'

/** Where the numbers come from, and the same five colours for everything else in the tables. */
export function Facts({ land, locale, onLand, onClose }: { land: Land; locale: Locale; onLand: (land: Land) => void; onClose: () => void }) {
  const line = (zh: string, en: string) => (locale === 'zh' ? zh : en), profile = PROFILES[land], cn = land === 'cn'
  const rows = [...profile.items].map((item) => ({ id: item.id, name: pick(item.label, locale), parts: split(item, profile) })).sort((a, b) => b.parts[3] - a.parts[3])
  return (
    <Card title={line('这些数字怎么来的', 'Where the numbers come from')} closeLabel={line('关上', 'Close')} onClose={onClose}>
      <p>{line(
        cn ? '国家统计局的投入产出表，记着每个行业向谁买了多少、付了多少工资和税。把 100 元一轮轮往上游拆，拆到不剩，就是桌上的五条。' : '美国经济分析局的投入产出表，记着每个行业向谁买了多少、付了多少工资和税。把 100 美元一轮轮往上游拆，拆到不剩，就是桌上的五条。',
        cn ? 'The national input-output table records what every industry buys, from whom, and what it pays in wages and tax. Follow 100 yuan back through it, round after round, until nothing is left, and you get the five strips.' : 'The national input-output tables record what every industry buys, from whom, and what it pays in wages and tax. Follow $100 back through them, round after round, until nothing is left, and you get the five strips.')}</p>
      <ul className="ftm-facts">
        <li data-hand="here">{line('第一条是店里人的工资。', 'First strip: pay at the place you paid.')}</li>
        <li data-hand="up">{line('第二条是上游所有人的工资。', 'Second: pay for everyone further up the chain.')}</li>
        <li data-hand="firm">{line('老板那条是利润、利息、租金和折旧。', 'Owners: profit, interest, rent and worn-out equipment.')}</li>
        <li data-hand="tax">{line('税只算藏在价格里的，减去补贴。不含个税、企业所得税、社保和进口关税。', 'Tax: only what is built into prices, less subsidies. No income tax, payroll tax or import duties.')}</li>
        <li data-hand="abroad">{line(cn ? '国外那条是进口货，假设各行各业用的进口比例一样。' : '国外那条是进口货，用官方的进口表。', cn ? 'Abroad: imports, assuming every buyer uses the same imported share.' : 'Abroad: imports, from the official import tables.')}</li>
      </ul>
      <p>{line('全是全国平均，不是哪一家店的账。各条最多凑整 0.1，好让总数正好是 100。', 'These are national averages, not one shop’s books. Figures are rounded by up to 0.1 so that they add to exactly 100.')}</p>
      <div className="ftm-others" role="img" aria-label={line('其他东西里税的多少', 'Tax in other purchases')}>
        <small>{line('别的东西，按税从多到少', 'Other purchases, most tax first')}</small>
        {rows.map((row) => <div key={row.id}><span>{row.name}</span><i>{row.parts.map((part, i) => <b key={HANDS[i]} style={{ width: `${part * 100}%`, background: TINTS[i] }} />)}</i><em>{(row.parts[3] * 100).toFixed(1)}</em></div>)}
      </div>
      <div className="ftm-lands"><Tabs label={line('用哪里的数据', 'Whose data')} value={land} onChange={onLand} tabs={[{ id: 'cn', label: line('中国的 100 元', '¥100 in China') }, { id: 'us', label: line('美国的 100 美元', '$100 in the U.S.') }]} /></div>
    </Card>
  )
}
