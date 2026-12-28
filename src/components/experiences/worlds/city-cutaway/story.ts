import type { ExperienceTextTranslator } from '~/i18n/experience'
import { responses } from './model'
import { timeLabel, type Replay } from './replay'

export const steps = [
  {
    id: 'street', chapter: 'street',
    title: '拆开一座城市',
    description: '车轮溅起的水，最后去了哪里？',
    kicker: '潮湾 · 傍晚六点',
    note: '潮湾是一座虚构的滨海城市，街道、设备与天空均为原创三维场景。开场车速放慢约 3 倍。',
  },
  {
    id: 'slice', chapter: 'street',
    title: '掀起整条街',
    description: '车还在开，脚下的列车也没停。拖动滑杆，或点一处跟进去。',
    kicker: '地面与地下',
    note: '街面最多抬起 9.6 米。为了看清走向，管线被分层拉开，管径、楼间距和跨城距离都是示意。点发光的管线可以直接跟进。',
  },
  {
    id: 'inlet', chapter: 'water',
    title: '雨水从这里下去',
    description: '路面微微倾斜，水沿路缘流进雨水口。穿过箅子，它还得靠落差往下走。',
    kicker: '雨水口',
    note: '箅子拦住大块杂物，细沙和污染物仍可能随水流走。分流街区的雨水管和污水管各走各的。',
  },
  {
    id: 'outfall', chapter: 'water',
    title: '到了河边，水能出去吗？',
    description: '河水较低时，雨水靠落差排出。试着把外河水位抬高。',
    kicker: '河岸排口',
    action: '模拟涨潮',
    after: '潮位高，重力排水变慢。集水池水位升高后，泵把水抽到河里。',
    undo: '模拟退潮',
    note: '这里画的是有潮汐影响的低洼片区。止回装置限制倒灌，泵站在外排受阻、集水池水位升高时帮忙。别的街区可能只靠重力。',
  },
  {
    id: 'tap', chapter: 'water',
    title: '龙头里的水从哪儿来？',
    description: '拧开龙头，管网里的压力把清水送出来。顺着蓝管，逆着水流去找源头。',
    kicker: '街角饮水台',
    action: '拧开龙头',
    after: '清水从蓝管来。流进水盆的废水，另有一根管道接走。',
    undo: '关上龙头',
    note: '水厂送出的水已经过处理。管网维持水压，高楼还可能需要二次加压。蓝光的方向始终朝向用户。',
  },
  {
    id: 'source', chapter: 'water',
    title: '水库和龙头之间',
    description: '水库调蓄原水。水厂让杂质结团沉下去，再过滤、消毒，最后加压送出。',
    kicker: '水库与净水厂',
    note: '滨海城市也能从远处引水，先在水库调蓄。这里只展示一条简化的常规净水流程，实际工艺随原水水质而变。',
  },
  {
    id: 'sewer', chapter: 'water',
    title: '用过的水，另走一条路',
    description: '这条街雨污分流。废水进污水厂，微生物在曝气池里分解有机物。',
    kicker: '污水处理',
    note: '曝气提供氧气。随后沉淀分离污泥，处理后的水还要满足相应标准才能排放或再利用。画面省略了部分处理环节。',
  },
  {
    id: 'lamp', chapter: 'power',
    title: '顺着路灯找电',
    description: '电缆通到街边的箱式变电站。电压逐级降低，才送到灯具。',
    kicker: '配电支路',
    action: '断开这盏灯',
    after: '这盏灯暗了。水泵和地铁有各自的供电支路，这个开关管不到它们。',
    undo: '重新点亮',
    note: '金色光点表示能量传递方向。交流电网接着多种电源，不能从一盏灯认定哪座电厂在供电。',
  },
  {
    id: 'generator', chapter: 'power',
    title: '谁在转动发电机？',
    description: '沿电网追到一座电厂。蒸汽推动汽轮机，它和发电机共用一根轴。',
    kicker: '汽轮发电机',
    action: '打开机壳',
    after: '转子磁场扫过定子线圈，磁通变化感应出电压。电网还接着别的电源。',
    undo: '合上机壳',
    note: '转子提供旋转磁场，绕在铁芯里的定子线圈保持不动。转动和电能标记均为慢速示意，机组不按实际频率运行。',
  },
  {
    id: 'cooling', chapter: 'power',
    title: '把热带回冷站',
    description: '冷冻水去楼里吸热，再沿另一根管道回到冷站。看看白天用上夜里制的冰会怎样。',
    kicker: '区域供冷',
    action: '用蓄冰供冷',
    after: '冰融化时吸热，白天的制冷机少用电。循环泵还在工作。',
    undo: '只用制冷机',
    note: '参考深圳前海部分楼群。假设供回水 7 和 12 °C，流量 12 kg/s，制冷性能系数 5，泵耗电 8 kW。蓄冰分担六成负荷，夜间制冰也耗电。',
  },
  {
    id: 'gas', chapter: 'power',
    title: '灶前还要降一次压',
    description: '天然气从城市管网进来。调压器稳住下游压力，燃气表记录用了多少。',
    kicker: '燃气调压',
    action: '点火做饭',
    after: '用气量上升，调压器开度随之变化。燃气表的读数开始增加。',
    undo: '关火',
    note: '天然气沿途分级降压。为看清连接，厨房、表具和调压器移到同一剖面，位置和尺寸为示意。表盘加速显示累计用量。',
  },
  {
    id: 'fiber', chapter: 'routes',
    title: '消息走的另一条路',
    description: '手机用无线信号连上基站。再往远处走，这里靠埋在街下的光纤。',
    kicker: '通信回传',
    action: '发出一条消息',
    after: '信息沿光纤送进机房，回应再传回来。沿途设备也需要电。',
    undo: '再发一条',
    note: '光纤埋在地下，街边基站用天线收发无线电波。信息往返按慢速示意。备用电池能短时供电，通信还要有通畅的回传链路。',
  },
  {
    id: 'metro', chapter: 'routes',
    title: '列车头顶还有一座城',
    description: '列车用牵引电。车站另有动力和照明电源，低处的集水井配着排水泵。',
    kicker: '地铁站台',
    action: '升起挡水板',
    after: '挡水板把路面积水隔在入口外。站内渗入的水要另行收集、抽走。',
    undo: '收起挡水板',
    note: '挡水板减少地面来水，排水泵处理进入站内的水。它们和街道雨水泵各自工作。站内主要排水设备有更高的供电可靠性要求。',
  },
  {
    id: 'waste', chapter: 'routes',
    title: '从小车换到大车',
    description: '分类后的其他垃圾送来转运。压缩挤走空隙，重量并没有消失。',
    kicker: '垃圾转运站',
    action: '压缩装车',
    after: '大车把压紧的垃圾运往处理厂。厨余垃圾和可回收物另有去处。',
    undo: '再装一车',
    note: '小车灵活，便于沿街收集。转运后让大车跑远路。这里跟随的是已分类的其他垃圾，压缩、装箱和运输被加速。',
  },
  {
    id: 'furnace', chapter: 'routes',
    title: '垃圾也能发电？',
    description: '抓斗把垃圾送进炉里。燃烧的热量把水变成蒸汽，推动汽轮机发电。烟气要净化，灰渣另行处置。',
    kicker: '能源生态园',
    note: '储坑把收运和连续处理错开。锅炉的蒸汽给汽轮机做功，烟气经过净化和监测，飞灰与炉渣分别处理。',
  },
  {
    id: 'storm', chapter: 'storm',
    title: '雨水口被落叶挡住了',
    description: '清走落叶，看入口流量和路面水深，哪个先变？',
    kicker: '暴雨实验 · 时间 ×30',
    action: '清走落叶',
    after: '入口通了，水还得有地方去。下一步，追到河边。',
    undo: '让落叶堆回去',
    note: '按 4,320 平方米汇水区演算。道路先蓄水，再向周围漫流。交通减速和入口挡板是这个街区的演示规则，不能作通行依据。',
  },
  {
    id: 'tide', chapter: 'storm',
    title: '入口通了，还积水？',
    description: '同一场雨，高潮压住了排口。只改潮位，再看路面。',
    kicker: '强降雨 · 时间 ×30',
    action: '对比低潮',
    after: '外排先加快。路面要退水，流入雨水口的水还得超过新增径流。',
    undo: '对比高潮',
    note: '集水池最多存 16 立方米。存到 8 立方米启泵，降到 3.2 立方米停泵。调低潮位只改变排水能力，不会把积水直接抹去。',
  },
  {
    id: 'return', chapter: 'storm',
    title: '雨停了，城市还在忙',
    description: '路上看得见的这滩水，连着地下的管道、泵站的电和车站的入口。',
    kicker: '潮湾 · 雨后',
    action: '看整座城',
    after: '水库给街区送水，电网给泵站供电。点一个地点，沿着它的线路再走一遍。',
    undo: '回到街角',
    note: '一处入口、管道或排口都可能限制排水。只有沿着水、电和信息走一遍，才看得见它们如何协作。',
  },
] as const

export type StepId = (typeof steps)[number]['id']
export type Chapter = (typeof steps)[number]['chapter']
export type Stop = { id: StepId; chapter: Chapter; title: string; description: string; kicker: string; note: string; action?: string; after?: string; undo?: string }
export const ids = steps.map(s => s.id)
export const story = Object.fromEntries(steps.map(s => [s.id, s])) as Record<StepId, Stop>

/** Use measured differences in the paused caption. Before the event, the
 * two traces legitimately coincide. Pump timing is the first 1 s reading. */
export function pausedFinding(replay: Replay, tide: boolean, tx: ExperienceTextTranslator) {
  const { second, baseline, changed } = replay
  const mark = tide ? replay.lowAt : replay.clearAt
  if (!changed || mark === undefined) return
  if (second < mark) {
    return tx(tide ? 'B 组在 {time} 退潮，此前两组相同。' : 'B 组在 {time} 清障，此前两组相同。')
      .replace('{time}', timeLabel(mark))
  }
  const a = baseline[second], b = changed[second]
  const extra = tide ? b.outletRate - a.outletRate : b.inletRate - a.inletRate
  if (second === mark && extra > 0) {
    return tx(tide ? '水深没变，B 组每秒多排 {flow} 升水。' : '水深没变，B 组入口每秒多收 {flow} 升水。')
      .replace('{flow}', String(Math.round(extra * 1000)))
  }
  const shallower = responses(a).depthMm - responses(b).depthMm
  if (shallower <= 0) {
    if (responses(a).spill && responses(b).spill) return tx('两组都漫过了路缘，水深上限为 190 mm。')
    return tx('水深暂时一样，看看集水池里差了多少水。')
  }
  if (tide) {
    return tx(b.pumpRate > 0 ? '低潮组浅 {depth} mm，泵还在抽水。' : '低潮组浅 {depth} mm，此刻只靠重力排水。')
      .replace('{depth}', String(shallower))
  }
  const first = changed.find(row => row.pumping)
  if (first && second < first.time) {
    return tx('B 组约在 {time} 蓄到 8 m³，泵才会启动。').replace('{time}', timeLabel(first.time))
  }
  if (first) {
    return tx('B 组约在 {time} 启泵，此刻比 A 组浅 {depth} mm。')
      .replace('{time}', timeLabel(first.time)).replace('{depth}', String(shallower))
  }
  return tx('清障组比堵塞组浅 {depth} mm。').replace('{depth}', String(shallower))
}
