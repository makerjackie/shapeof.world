import type { Shot } from './model'
import type { Subject } from './simulation'

export const REFERENCES = {
  airbus: ['空客 · A320 机场规划资料', 'https://mediaassets.airbus.com/pm_38_916_916266-iujedqawwy.pdf?fileName=aca32001-jul-2026-2.pdf#page=232'],
  connection: ['樟宜机场 · 中转指南', 'https://www.changiairport.com/en/fly/transit-guide.html'],
  iata: ['国际航协 · 行李追踪', 'https://www.iata.org/en/programs/ops-infra/baggage/baggage-tracking/'],
  schiphol: ['史基浦机场 · 幕后流程', 'https://www.schiphol.nl/en/you-and-schiphol/the-journey-behind-your-journey-processes-baggage-passengers-cargo/'],
  acdm: ['欧洲航管组织 · 机场协同决策', 'https://www.eurocontrol.int/concept/airport-collaborative-decision-making'],
  delay: ['欧洲航管组织 · 延误传播', 'https://www.eurocontrol.int/publication/eurocontrol-data-snapshot-20-recovering-flights-and-increasing-delays'],
  faa: ['美国联邦航空局 · 机场标记', 'https://www.faa.gov/air_traffic/publications/atpubs/aim_html/chap2_section_3.html'],
  lights: ['美国联邦航空局 · 机场灯光', 'https://www.faa.gov/air_traffic/publications/atpubs/aim_html/chap2_section_1.html'],
} as const

type SceneNote = {
  title: string
  text: string
  heading: string
  detail: string
  reference: keyof typeof REFERENCES
  focus: Subject
}

/** The short line plays with the image. The longer explanation opens on request. */
export const SCRIPT: Record<Shot, SceneNote> = {
  approach: {
    title: '一座国际机场是如何运作的？',
    text: '跟一架客机落地，再陪阿遥和她的黄箱子转机。',
    heading: '越过跑道入口',
    detail: '虚构的湾港国际机场，09L 号跑道。飞机以约 70 米/秒越过入口。这 204 米用了约 3 秒，镜头放慢约 8 倍。机身尺寸参考 A320 系列。',
    reference: 'airbus', focus: 'aircraft',
  },
  touchdown: {
    title: '先让主轮着地',
    text: '机头略抬，主轮接住重量。等前轮落下，飞机还得滑很远。',
    heading: '轮胎为何会冒烟？',
    detail: '接地瞬间，轮胎从几乎不转加速到高速滚动。短暂的滑动和摩擦会留下橡胶痕。这里的接地点、减速曲线和烟雾均为示意。',
    reference: 'airbus', focus: 'aircraft',
  },
  taxi: {
    title: '把跑道让出来',
    text: '沿黄线滑向 A12。整架飞机越过等待标志，才算脱离跑道。',
    heading: '白线和黄线',
    detail: '跑道上的主要标记是白色，滑行道中线是黄色。跑道等待位置有两条实线和两条虚线。飞机从实线一侧进入跑道，须先获许可。',
    reference: 'faa', focus: 'aircraft',
  },
  dock: {
    title: '从 BY 217 到 BY 218',
    text: '17:00 停稳。廊桥接好，乘客下机。这架飞机原计划 17:46 推出。',
    heading: '停机位也有时钟',
    detail: '从飞机在机位停稳到离开机位，叫作过站。这里假设停稳、确认安全后，廊桥靠上左前门，右侧的货舱同时可以作业。离开机位还要滑行，起飞是另一个时刻。',
    reference: 'acdm', focus: 'bridge',
  },
  transfer: {
    title: '阿遥去 A12',
    text: '阿遥从隔壁 A11 转机。行李已直挂，她只要跟着转机指示走。',
    heading: '为什么没去取行李？',
    detail: '阿遥的两段国际航班在同一行程中，行李可直挂。实际是否要取箱、入境或再次安检，取决于机场和行程。镜头略去证件和安检环节。',
    reference: 'connection', focus: 'passenger',
  },
  sort: {
    title: '黄箱子走楼下',
    text: '扫描行李牌，系统查到 BY 218。分流器把箱子送向相应的装车口。',
    heading: '颜色只方便你认出它',
    detail: '行李牌上的识别码关联航班记录。IATA 第 753 号决议要求会员航空公司在接收、装机、中转交接和交付等节点追踪行李。这里把多次读取和分拣压缩成一段传送线。',
    reference: 'iata', focus: 'bag',
  },
  dispatch: {
    title: '最后一段靠拖车',
    text: '黄箱子从分拣口换乘拖车，去飞机右侧的货舱门。',
    heading: '从传送带到机坪',
    detail: '分拣完成的箱子按航班集结，再分批送到机位。本例用散装行李和拖斗。另一些航班使用集装箱。交接、等待和绕行距离已压缩。',
    reference: 'schiphol', focus: 'bag',
  },
  service: {
    title: '一架飞机，几组人',
    text: '回到 17:10。各组穿插作业，点圆点看分工。',
    heading: '为什么时间不能相加？',
    detail: '几组工作可以并行，开工和收尾的时刻各不相同。这一班把清洁、配餐和加油都完成，再留 2 分钟检查才登机。这里采用一种排班，实际协同受安全程序、机型和现场条件限制。',
    reference: 'airbus', focus: 'aircraft',
  },
  cabin: {
    title: '分区打扫客舱',
    text: '机上旅客刚走完，清洁员就分头整理这 150 个座位。',
    heading: '抢回来的几分钟',
    detail: '基准班次 17:24 清洁完，17:25 配餐完，17:26 加完油。即使清洁晚 2 分钟，到 17:26 三组也都能完成，登机时间不变。两名清洁员代表分区作业的团队。',
    reference: 'airbus', focus: 'aircraft',
  },
  board: {
    title: '这回，沿廊桥上机',
    text: '检查结束，阿遥上机。每分钟登机 12 人，150 人要走 12 分半。',
    heading: '一座廊桥的节拍',
    detail: '这里采用空客单廊桥示例的平均速率。下机每分钟 20 人，登机每分钟 12 人。最后一人登机后，另留 2 分钟就座、1 分半关门和撤桥。画面只跟随队伍中的一段。',
    reference: 'airbus', focus: 'passenger',
  },
  load: {
    title: '箱子也要赶上',
    text: '再看货舱一侧。黄箱子顺皮带升进机腹。等客舱、货舱都就绪，飞机才能走。',
    heading: '等不等这个箱子？',
    detail: '在这个故事里，航空公司决定等这只中转箱。货舱原定 17:38 就绪，距计划推出还有 8 分钟。实际装载还涉及核对、重量和平衡，不能用这里的时钟判断能否放行。',
    reference: 'iata', focus: 'bag',
  },
  together: {
    title: '隔着一层地板',
    text: '阿遥坐在 1F。往下看，那只黄箱子也登机了。',
    heading: '怎么找到同一只箱子？',
    detail: '行李牌把这只箱子与旅客和航班关联起来。两条路线在同一班飞机上会合。为了让你看清，特意把黄箱子放在靠近阿遥的前货舱。真实装载位置由配载和装卸安排决定。',
    reference: 'iata', focus: 'bag',
  },
  delay: {
    title: '让一项工作晚一点',
    text: '拖动滑杆，换一项工作试试。原定 17:46 推出。',
    heading: '谁决定离开时间？',
    detail: '等客舱关门撤桥、货舱就绪，且不早于计划的 17:46，飞机才能推出。分别让行李、清洁、加油晚 10 分钟，推出会晚 2、6、8 分钟。这里略去故障排除、配载放行等其他约束。',
    reference: 'acdm', focus: 'aircraft',
  },
  push: {
    title: '把机头转出去',
    text: '关门、撤桥，牵引车把客机倒推出机位，再让它自行滑行。',
    heading: '就绪还不等于起飞',
    detail: '协同决策让地服、航空公司和管制共享预计就绪等时刻。本例简化为就绪后只等原计划时间，推出到离地预留 8 分钟，镜头略去大部分滑行。',
    reference: 'acdm', focus: 'tug',
  },
  queue: {
    title: '跑道还空着吗？',
    text: '等前机离开并获准进入，才能穿过黄线。试试让前机多占 3 分钟。',
    heading: '两次等待会重叠',
    detail: '情景把前机影响折算为最早离地时刻推迟 3 分钟。如果本机因地面工作已经晚了 2 分钟，就只会再等 1 分钟。这里没有计算尾流间隔、管制许可和其他跑道流量。',
    reference: 'faa', focus: 'aircraft',
  },
  climb: {
    title: '一起离地',
    text: '阿遥和黄箱子一起启程。下一站还有 4 分钟余量，能追回多少？',
    heading: '飞机还要飞下一班',
    detail: '上一段晚到会挤占下一站的过站时间。这里假设航程不追回时间，下一站有 4 分钟余量，超出的部分才传给后续航班。它描述一种传播机制，实际航班还可以调机或重排任务。',
    reference: 'delay', focus: 'aircraft',
  },
}
