import { ArrowCounterClockwise, ArrowsLeftRight, ListChecks, Pause, Play, Receipt } from '@phosphor-icons/react'
import type { ReactNode } from 'react'
import { useExperienceI18n } from '~/i18n/experience'
import { Card, Action, Tabs, Tool } from '~/components/experiences/world-kit'
import { Explain } from '~/components/experiences/world-ui'
import { AISLE_FACTS, DETAIL, METHOD, PRODUCE_FACTS } from './copy'
import { History } from './History'
import {
  BAYS,
  CAPACITY,
  CLOSE,
  COST,
  CUSTOMERS,
  DEFAULT,
  DELIVERY,
  EVERY,
  clock,
  meanWait,
  yuan,
  routeLength,
  type Ledger,
  type Plan,
} from './model'
import { sectionCount, type MarketSession, type ReplayVisit } from './tour'
import { ShopperReplay, ticketNumber } from './ShopperReplay'

type Key = keyof Plan
const names = { bay: '鲜奶柜位置', every: '补货间隔', lanes: '开放台数' }
const bays = ['近库门', '居中', '远端']

export function PlanControls({
  session: v,
  only,
  change,
}: {
  session: MarketSession
  only?: Key
  change: (next: Partial<Plan>) => void
}) {
  const tx = useExperienceI18n(),
    unit = tx('分钟')
  const options = {
    bay: BAYS.map((_, i) => ({ id: String(i), label: tx(bays[i]) })),
    every: EVERY.map((n) => ({ id: String(n), label: n + ' ' + unit })),
    lanes: [1, 2, 3, 4].map((n) => ({ id: String(n), label: String(n) })),
  }
  const keys: Key[] = only ? [only] : ['bay', 'every', 'lanes']
  return (
    <div className={'sm-settings' + (only ? ' sm-single' : '')} data-experience-overlay="true">
      {keys.map((key) => (
        <div className="sm-setting" key={key}>
          {!only && <span>{tx(names[key])}</span>}
          <Tabs
            label={tx(names[key])}
            tabs={options[key]}
            value={String(v.plan[key])}
            onChange={(val) => change({ [key]: Number(val) })}
          />
        </div>
      ))}
    </div>
  )
}

function Metric({
  label,
  children,
  unit,
  hue = '',
}: {
  label: string
  children: ReactNode
  unit?: string
  hue?: string
}) {
  return (
    <div className={'sm-metric ' + hue}>
      <small>{label}</small>
      <strong>
        {children}
        {unit && <span>{unit}</span>}
      </strong>
    </div>
  )
}

export function FlowReadout({ session: v }: { session: MarketSession }) {
  const tx = useExperienceI18n(),
    l = v.ledger,
    s = v.work.day.result
  return (
    <div className="sm-strip wk-glass" data-experience-overlay="true">
      {v.shot === 'layout' ? (
        <>
          <Metric label={tx('单程补货距离')} unit="m" hue="sm-gold">
            {routeLength(v.plan.bay).toFixed(1)}
          </Metric>
          <Metric label={tx('全天往返')} unit="m">
            {Math.round(s.distance)}
          </Metric>
        </>
      ) : v.shot === 'queue' ? (
        <>
          <Metric label={tx('此刻排队')}>{l.waiting}</Metric>
          <Metric label={tx('全天平均等候')} hue="sm-gold" unit={tx('秒')}>
            {Math.round(meanWait(s))}
          </Metric>
          <Metric label={tx('全天弃购')}>{s.abandoned}</Metric>
        </>
      ) : v.shot === 'supply' ? (
        <>
          <Metric label={tx('全天巡架')}>{s.trips}</Metric>
          <Metric label={tx('全天缺货')} unit={tx('盒')} hue="sm-gold">
            {s.missed}
          </Metric>
          <Metric label={tx('补货人工')}>{yuan(s.restockCost)}</Metric>
        </>
      ) : (
        <>
          <Metric label={tx('冷库')}>{l.cold}</Metric>
          <Metric label={tx('在途')}>{l.onWay}</Metric>
          <Metric label={tx('在架')} hue={l.shelf ? 'sm-mint' : 'sm-coral'}>
            {l.shelf}
            <span>/ {CAPACITY}</span>
          </Metric>
        </>
      )}
    </div>
  )
}

export function LiveDay({ session: v }: { session: MarketSession }) {
  const tx = useExperienceI18n(),
    l = v.ledger
  return (
    <div data-experience-overlay="true" className="sm-live wk-glass">
      <div className="sm-live-top">
        <i />
        {v.original ? 'A' : 'B'} · {v.t >= CLOSE ? tx('已闭店') : tx('模拟营业中')}
      </div>
      <div className="sm-live-grid">
        <Metric label={tx('已结账')}>{l.receipts}</Metric>
        <Metric label={tx('排队中')}>{l.waiting}</Metric>
        <Metric label={tx('在架')} hue={l.shelf ? 'sm-mint' : 'sm-coral'}>
          {l.shelf}
        </Metric>
        <Metric label={tx('缺货')}>{l.missed}</Metric>
      </div>
      <div className="sm-live-bottom">
        <span>{tx('模拟结余')}</span>
        <b>{yuan(l.earnings)}</b>
      </div>
    </div>
  )
}

export function Comparison({
  session: v,
  swap,
  edit,
  details,
}: {
  session: MarketSession
  swap: () => void
  edit: () => void
  details: () => void
}) {
  const tx = useExperienceI18n(),
    a = v.base.day.result,
    b = v.work.day.result
  const diff = b.earnings - a.earnings
  const seconds = tx('秒'),
    cartons = tx('盒')
  const rows = [
    [tx('平均等候'), Math.round(meanWait(a)) + ' ' + seconds, Math.round(meanWait(b)) + ' ' + seconds],
    [tx('缺货'), a.missed + ' ' + cartons, b.missed + ' ' + cartons],
    [tx('鲜奶损耗'), a.waste + ' ' + cartons, b.waste + ' ' + cartons],
    [tx('模拟结余'), yuan(a.earnings), yuan(b.earnings)],
  ]
  return (
    <aside className="sm-paper" aria-label={tx('两种方案的模拟日结')} data-experience-overlay="true">
      <header>
        <Receipt aria-hidden="true" />
        <b>{tx('青禾 · 日结单')}</b>
        <span>20:00</span>
      </header>
      <div className="sm-profit">
        <small>{tx('结余变化')}</small>
        <strong data-down={diff < 0}>{yuan(diff, true)}</strong>
      </div>
      <table>
        <thead>
          <tr>
            <th>{tx('全天模拟')}</th>
            <th>A · {tx('原方案')}</th>
            <th>B · {tx('新方案')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([label, one, two]) => (
            <tr key={label}>
              <th>{label}</th>
              <td>{one}</td>
              <td>{two}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="sm-actions">
        <Action icon={ArrowsLeftRight} outline onClick={swap}>
          {v.original ? tx('看 B 卖场') : tx('看 A 卖场')}
        </Action>
        <Action icon={ListChecks} onClick={details}>
          {tx('明细')}
        </Action>
        <Action icon={ArrowCounterClockwise} onClick={edit}>
          {tx('再试')}
        </Action>
      </div>
    </aside>
  )
}

export function Breakdown({
  session: v,
  close,
  visit,
  replay,
}: {
  session: MarketSession
  close: () => void
  visit: (t: number) => void
  replay: ReplayVisit
}) {
  const tx = useExperienceI18n()
  const a = v.base.day.result,
    b = v.work.day.result
  const money = (n: number) =>
    '¥' + (n / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  const row = (key: string, f: (l: Ledger) => string | number) => (
    <tr>
      <th>{key}</th>
      <td>{f(a)}</td>
      <td>{f(b)}</td>
    </tr>
  )
  return (
    <Explain title={tx('核对两张日结单')} closeLabel={tx('关闭')} onClose={close}>
      <div className="sm-sheet-body">
        <History session={v} visit={visit} />
        <ShopperReplay session={v} replay={replay} />
        <table className="sm-details">
          <thead>
            <tr>
              <th>{tx('方案')}</th>
              <th>A</th>
              <th>B</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th>{tx(names.bay)}</th>
              <td>{tx(bays[DEFAULT.bay])}</td>
              <td>{tx(bays[v.plan.bay])}</td>
            </tr>
            <tr>
              <th>{tx(names.every)}</th>
              <td>60 {tx('分钟')}</td>
              <td>
                {v.plan.every} {tx('分钟')}
              </td>
            </tr>
            <tr>
              <th>{tx(names.lanes)}</th>
              <td>2</td>
              <td>{v.plan.lanes}</td>
            </tr>
            {row(tx('顾客'), () => CUSTOMERS.length)}
            {row(tx('已结账'), (l) => l.receipts)}
            {row(tx('弃购'), (l) => l.abandoned)}
            {row(tx('鲜奶售出'), (l) => l.sold)}
            {row(tx('鲜奶到期'), (l) => l.expired)}
            {row(tx('弃购报损'), (l) => l.waste - l.expired)}
            {row(tx('留到明天'), (l) => l.shelf + l.cold)}
            {row(tx('销售额'), (l) => money(l.revenue))}
            {row(tx('已售商品成本'), (l) => money(l.goodsCost))}
            {row(tx('报损成本'), (l) => money(l.waste * COST))}
            {row(tx('收银人工'), (l) => money(l.wage))}
            {row(tx('补货人工'), (l) => money(l.restockCost))}
            {row(tx('模拟结余'), (l) => money(l.earnings))}
          </tbody>
        </table>
        <p>{tx(METHOD[3][1])}</p>
      </div>
    </Explain>
  )
}

export function Method({ close }: { close: () => void }) {
  const tx = useExperienceI18n()
  return (
    <Explain title={tx('这家店怎样模拟？')} closeLabel={tx('关闭')} onClose={close}>
      <div className="sm-sheet-body">
        {METHOD.map(([title, paragraph]) => (
          <section key={title} className="sm-method">
            <h3>{tx(title)}</h3>
            <p>{tx(paragraph)}</p>
          </section>
        ))}
        <section className="sm-method">
          <h3>{tx('依据')}</h3>
          <p>
            {tx(
              '冷链交接参考 GB 31605—2020，冷藏范围按这盒奶的示例标签。店内补货和排队参考零售物流与收银研究。完整来源见作品资料。',
            )}
          </p>
        </section>
      </div>
    </Explain>
  )
}

function LaneStatus({ session: v }: { session: MarketSession }) {
  const tx = useExperienceI18n()
  let waiting = 0,
    paid = 0,
    serving = false
  for (const visit of v.day.visits) {
    if (visit.lane !== v.section || v.t < visit.join) continue
    if (v.t >= visit.paid) paid++
    else if (v.t >= visit.start) serving = true
    else waiting++
  }
  const closed = v.section >= v.day.plan.lanes || v.t >= CLOSE
  return (
    <div className="sm-ticket">
      <div>
        <span>{tx('状态')}</span>
        <b>{closed ? tx('关闭中') : serving ? tx('收银中') : tx('空闲')}</b>
      </div>
      <div>
        <span>{tx('排队中')}</span>
        <b>{waiting}</b>
      </div>
      <div>
        <span>{tx('已结账')}</span>
        <b>{paid}</b>
      </div>
    </div>
  )
}

function LotView({ session: v, move }: { session: MarketSession; move: (delta: number) => void }) {
  const tx = useExperienceI18n(),
    row = v.coldLedger
  const later = row.cold - row.coldEarly
  const text =
    v.section === 0
      ? DETAIL.cooler.body
      : v.section === 1
        ? row.coldEarly
          ? '橙签今晚到期，每趟先取这批。闭店时，架上和库里的余货都要撤下。'
          : '冷库里这批已经清空。货架和购物篮里可能还有橙签的奶。'
        : row.t < DELIVERY
          ? '蓝签那批 14:00 才入库。现在只能从橙签那批补货。'
          : '蓝签明天还可以卖。橙签用完后再动这批，今天剩下的可以结转。'
  return (
    <>
      <p>{tx(text)}</p>
      <div className="sm-setting sm-lots">
        <Tabs
          label={tx('按到期日查看批次')}
          value={String(v.section)}
          tabs={[
            { id: '0', label: tx('合计') + ' ' + row.cold },
            { id: '1', label: tx('橙签') + ' ' + row.coldEarly },
            { id: '2', label: tx('蓝签') + ' ' + later },
          ]}
          onChange={(id) => move(Number(id) - v.section)}
        />
      </div>
    </>
  )
}

export function FactCard({
  session: v,
  close,
  replay,
  play,
  move,
}: {
  session: MarketSession
  close: () => void
  replay: ReplayVisit
  play: () => void
  move: (dir: number) => void
}) {
  const tx = useExperienceI18n()
  if (!v.detail) return null
  const d = DETAIL[v.detail],
    l = v.ledger
  const lots = v.detail === 'cooler'
  const count = lots ? 1 : sectionCount(v.detail)
  const fact =
    v.detail === 'goods' ? AISLE_FACTS[v.section] : v.detail === 'produce' ? PRODUCE_FACTS[v.section] : undefined
  const name = tx(fact?.[0] ?? d.name) + (v.detail === 'checkout' ? ' 0' + (v.section + 1) : '')
  const body = tx(fact?.[1] ?? d.body)
  const browse =
    count > 1
      ? {
          onPrevious: () => move(-1),
          onNext: () => move(1),
          previousLabel: tx('上一处'),
          nextLabel: tx('下一处'),
        }
      : undefined
  const guest = v.detail === 'guest' ? v.day.visits[v.guest] : undefined
  const live = ['store', 'gap', 'layout', 'supply', 'queue', 'day', 'result'].includes(v.shot)
  const compare = guest && (v.shot === 'day' || v.shot === 'result')
  const ticket = guest
    ? ticketNumber(guest.basket.id) + (compare ? (v.original ? ' · A' : ' · B') : '') + ' · ' + clock(v.t)
    : lots
      ? clock(v.coldLedger.t) + ' · ' + tx('冷库盒数')
      : null
  const indicator = count > 1 ? ' · ' + (v.section + 1) + ' / ' + count : ''
  return (
    <Card
      {...browse}
      kicker={ticket ?? (live ? clock(v.t) : tx('流程示意')) + indicator}
      title={name}
      closeLabel={tx('关闭')}
      onClose={close}
    >
      {(v.shot !== 'cold' || v.shown) && (
        <div className="sm-fact-play">
          <Tool icon={v.playing ? Pause : Play} label={v.playing ? tx('暂停') : tx('播放')} onClick={play} />
        </div>
      )}
      {lots ? (
        <LotView session={v} move={move} />
      ) : compare ? (
        <ShopperReplay session={v} replay={replay} selected={v.guest} />
      ) : (
        <p>{body}</p>
      )}
      {live && v.detail === 'checkout' && <LaneStatus session={v} />}
      {guest && !compare && (
        <div className="sm-ticket">
          <div>
            <span>{tx('到店')}</span>
            <b>{clock(guest.basket.entry)}</b>
          </div>
          <div>
            <span>{tx('购物单')}</span>
            <b>
              {guest.basket.dry + Number(guest.basket.milk)} {tx('件')}
            </b>
          </div>
          <div>
            <span>{tx('鲜奶')}</span>
            <b>
              {!guest.basket.milk
                ? tx('没计划买')
                : v.t < guest.pick
                  ? tx('还在找')
                  : guest.got
                    ? tx('已拿到')
                    : tx('缺货')}
            </b>
          </div>
          {v.t >= guest.join && (
            <div>
              <span>{tx('收银台')}</span>
              <b>{guest.lane < 0 ? tx('弃购') : '0' + (guest.lane + 1)}</b>
            </div>
          )}
        </div>
      )}
      {live && !guest && ['milk', 'cart'].includes(v.detail) && (
        <div className="sm-ticket">
          <div>
            <span>{tx('冷库')}</span>
            <b>{l.cold}</b>
          </div>
          <div>
            <span>{tx('在途')}</span>
            <b>{l.onWay}</b>
          </div>
          <div>
            <span>{tx('在架')}</span>
            <b>{l.shelf}</b>
          </div>
        </div>
      )}
    </Card>
  )
}
