import { Card } from '~/components/experiences/world-kit'
import { LEDGER, PART, say, TOTALS, type Locale } from './copy'
import { PAY } from './model'

/** The bill behind the cloth, three ways, and what it cannot say. */
export function Facts({ locale, onClose }: { locale: Locale; onClose: () => void }) {
  const line = (zh: string, en: string) => (locale === 'zh' ? zh : en), n = (value: number) => value.toFixed(2)
  return (
    <Card title={line('这件衣服的账单', 'The bill for this shirt')} closeLabel={line('关上', 'Close')} onClose={onClose}>
      <table className="tsw-bill">
        <thead><tr><th scope="col">{line('欧元', 'Euros')}</th><th scope="col">{line('原来', 'As sold')}</th><th scope="col">{line('只涨工资', 'Pay only')}</th><th scope="col">{line('层层加价', 'Markups')}</th></tr></thead>
        <tbody>{LEDGER.map(({ part, amounts }) => <tr key={part} data-part={part}><th scope="row">{say(PART[part], locale)}</th>{amounts.map((amount, i) => <td key={i} data-up={i > 0 && amount > amounts[0] ? '' : undefined}>{n(amount)}</td>)}</tr>)}</tbody>
        <tfoot><tr><th scope="row">{line('标价', 'Price')}</th>{TOTALS.map((total, i) => <td key={i}>{n(total)}</td>)}</tr></tfoot>
      </table>
      <p>{line(
        '数字来自公平服装基金会 2012 年的报告《Climbing the Ladder to Living Wages》。2011 年，他们拿到一件公平贸易棉 T 恤从印度蒂鲁普尔的工厂到商店的真实报价。只是这一件衣服，不是行业平均。报告没说它在哪个国家卖。',
        'The figures are from Fair Wear Foundation’s 2012 report “Climbing the Ladder to Living Wages”. In 2011 it was shown the real prices of one Fairtrade cotton T-shirt, from a factory in Tirupur, India, to the shop. It is one shirt, not an industry average. The report does not name the country where it was sold.')}</p>
      <p>{line(
        '工人那一行是税前工资，按厂里最常见的月薪 ' + PAY.now + ' 卢比算。够生活的标准是 2011 年的“亚洲底线工资”（Asia Floor Wage），' + PAY.enough + ' 卢比，由工会和劳工组织估算，也有更高和更低的算法。',
        `The workers’ line is gross pay, based on the most common monthly wage in the factory, ${PAY.now} rupees. The living wage used is the 2011 Asia Floor Wage, ${PAY.enough} rupees, an estimate by unions and labour groups. Others put it higher or lower.`)}</p>
      <p>{line('布的面积按金额算：29 欧元是一整件。棉农和织布工的工资藏在“料子”里，报告没有拆开。', 'Cloth is cut in proportion to money: €29 is the whole shirt. The pay of cotton growers and knitters is inside “materials”, which the report does not split.')}</p>
      <p><a href="https://api.fairwear.org/wp-content/uploads/2016/06/ClimbingtheLadderReport.pdf" target="_blank" rel="noreferrer">{line('读报告原文（英文，第 16 到 21 页）', 'Read the report, pages 16 to 21')}</a></p>
    </Card>
  )
}
