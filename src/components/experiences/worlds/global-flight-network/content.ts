import type { Scene, Stop } from './journey'
import { angle, EARTH_KM, mapRuler } from './sphere'
import { nameOf } from './search'
import type { Pick } from './routes'

export const titles: Record<Stop, string> = {
  sky: '一座机场，能去多远？',
  one: '只有一个方向',
  more: '多飞一段呢？',
  atlanta: '亚特兰大，接起小城',
  london: '伦敦，飞向远方',
  beijing: '北京，两张网相接',
  singapore: '从新加坡出发',
  ruler: '沿地图画一条直线',
  shorter: '弯路反而更短？',
  pole: '把地图卷回地球',
  options: '如果北京首都机场关闭',
  bridge: '如果武汉机场关闭',
  records: '同一段路，多个航班号',
  start: '从你的城市出发',
  plan: '换你安排中转',
}

export const number = (value: number) => Math.round(value).toLocaleString('en-US')
type Text = (key: string) => string
type Fact = [label: string, value: string, colour?: 'amber' | 'blue' | 'red']
export type Panel = { title: string; line: string; facts: Fact[] }

export function panel(scene: Scene, tx: Text, en: boolean): Panel {
  const { page: { id, tried }, origin, end, info, access, route, original } = scene
  const title = tx(titles[id])
  const local = nameOf(origin, en)
  const format = (key: string, ...items: string[]) => tx(key).replace(/\{(\d+)\}/g, (_, index) => items[Number(index)])
  const detail = (line: string, facts: Fact[] = [], heading = title) => ({ title: heading, line, facts })
  const km = (value: number) => number(value) + ' km'
  if (id === 'sky') return detail(tx('转动地球，点一座机场。光点沿着 2014 年的部分航线移动，表示方向。'))
  if (id === 'one') return detail(tx('从恩施出发，这份记录里只通往武汉。跟着金色光点走。'), [
    [tx('不经停目的地'), '1', 'amber'], [tx('球面距离'), km(origin.out[0].km)],
  ])
  if (id === 'more') return detail(tx('把武汉当成中转站，新增的蓝线就连到了更远的地方。每座目的机场只算一次。'), [
    [tx('直接到达'), number(access.direct), 'amber'], [tx('最多转一次'), number(access.total), 'blue'],
  ])
  const hubs = {
    atlanta: '金色线通往美国境内，蓝色线越过国界。许多机场能从这里接上同一条远程航线。',
    london: '希思罗的出发线比亚特兰大少，却覆盖了更多国家和地区。试着转到地球另一面。',
    beijing: '首都机场通往内地其他机场的金线，与通往其他国家和地区的蓝线在这里相接。',
    singapore: '这份记录中，樟宜机场的每条出发线都飞往其他国家或地区。它也能做枢纽。',
  }
  if (id === 'atlanta' || id === 'london' || id === 'beijing' || id === 'singapore') {
    return detail(tx(hubs[id]), [
      [tx('不经停'), number(info.total)], [tx('同一国家或地区'), number(info.local), 'amber'],
      [tx('国家和地区'), number(info.regions), 'blue'],
    ])
  }
  if (scene.curve) {
    const ruler = mapRuler(origin,end).km, arc = angle(origin.point,end.point) * EARTH_KM
    if (id === 'ruler') return detail(tx('从香港到纽约，沿这张等距圆柱图的白色虚线飞。把它贴回球面，有多长？'), [[tx('地图直线对应'), km(ruler), 'blue']])
    if (id === 'shorter') return detail(tx('高纬地区被这张地图拉宽了。金线向北拐，看上去绕远，量一量却更短。'), [
      [tx('沿虚线'), km(ruler),'blue'], [tx('沿金线'),km(arc),'amber'],
    ])
    return detail(tx('金线沿大圆的短弧走。转动地球看看。真实航班还要考虑风、天气和空域。'), [
      [tx('球面最短距离'),km(arc),'amber'], [tx('少走约'),km(ruler-arc)],
    ])
  }
  if (id === 'options') {
    return detail(tried
      ? tx('从武汉去纽约，改从首尔仁川中转，仍然只换一次飞机。红色虚线是原来的走法。')
      : tx('从武汉到纽约肯尼迪机场，六个机场都能中转一次到达。金线经过北京，路程最短。'), [
      [tx('可选中转站'), number(scene.options.length), 'blue'],
      ...(route ? [[tx('最短组合'),km(route.km),'amber'] as Fact] : []),
    ], tried ? tx('还能经由首尔') : title)
  }
  if (id === 'bridge') return detail(tried
    ? tx('恩施唯一的出口断了。这份记录里找不到别的全程航空走法。换成火车呢？')
    : tx('把起点移到恩施。去纽约，得先飞到武汉。如果第一站就关了呢？'), [
    [tx('恩施出发线'),number(access.direct), tried ? 'red' : 'amber'],
    [tx('最多转一次'),number(access.total),'blue'],
  ], tried ? tx('第一段就断了') : title)
  if (id === 'records') return detail(tried
    ? tx('第一段只留下了代码共享记录。把它滤掉，路就断了。资料有缺口，不能断言当时没有飞机。')
    : tx('美国奥尔巴尼到亚特兰大的同一段路，多家航司都能销售。这里全是代码共享记录。'), [
    [tx('出发线'), tried ? '0' : '1', tried ? 'red' : 'amber'], [tx('经由'),'ATL'],
  ], tried ? tx('记录消失了') : title)
  if (id === 'start') return detail(
    info.total ? format('从{0}出发，点一条线看它通到哪里，或换一座机场。',local)
      : tx('这里只找到到达记录。反过来的航线可能没有收录。换一座机场试试。'),
    [[tx('不经停'),number(access.direct),'amber'], [tx('最多转一次'),number(access.total),'blue']],
    local + ' · ' + origin.code)
  if (!route) return detail(
    original && tried ? tx('拿掉这座机场后，记录里找不到可行的组合。恢复它，或换个起点。') :
      tx('这份历史记录里连不起来。可以交换起终点，看看另一个方向。'), [], tx('没有找到路径'))
  const stops = route.stops.length - 2
  const unchanged = !!scene.closed && original?.stops.every((port,i) => route.stops[i] === port)
  const line = unchanged ? tx('移除的机场不在原路径上。试试金线上用来中转的机场。') :
    route.shared > 0 ? tx('这条路有些航段只有代码共享记录。结果只反映连接关系，无法用来订票。') :
    tried && scene.closed ? format('已移除 {0}。红色虚线标出原路径，金色是重新计算的结果。',scene.closed.code) :
      stops === 0 ? tx('这两个机场之间有不经停记录。点击下方机场代码，换个目的地。') :
        tx('先找航段最少的组合，再选其中路程最短的。不考虑班次和等候时间。')
  return detail(line, [[tx('中转次数'),number(stops)], [tx('球面总长'),km(route.km),'amber']],
    tried && scene.closed ? tx('重新找路') : title)
}

/** The saved card should ask about the trip the reader actually chose. */
export function cardText(scene: Scene, picked: Pick | null, title: string, tx: Text) {
  const { page, route, closed } = scene
  const format = (key: string, ...items: string[]) => tx(key).replace(/\{(\d+)\}/g, (_, i) => items[Number(i)])
  if (picked) {
    const { via, port } = picked
    return via ? {
      summary: via.code + ' → ' + port.code + ' · 2014',
      question: tx('反方向也有这条航线吗？'),
    } : {
      summary: port.name,
      question: format('从 {0} 能直飞哪里？', port.code),
    }
  }
  if (page.id === 'plan' || page.id === 'bridge' || page.id === 'options' || page.id === 'records') {
    const summary = route ? route.stops.map(p => p.code).join(' → ') + ' · ' + number(route.km) + ' km' : tx('没有找到路径')
    return { summary, question: closed ? format('移除 {0} 后，{1} 还能飞到 {2} 吗？', closed.code,page.from,page.to)
      : format('{0} 到 {1}，最少要转几次机？',page.from,page.to) }
  }
  if (scene.curve) return { summary: 'HKG → JFK', question: tx('为什么向北绕，路却短了？') }
  if (page.id === 'start' || scene.pins.length === 1) {
    return { summary: title, question: format('从 {0} 能直飞哪里？',scene.origin.code) }
  }
  return { summary: title }
}
