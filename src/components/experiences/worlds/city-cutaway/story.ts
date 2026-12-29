import type { ExperienceTextTranslator } from '~/i18n/experience'
import type { Layer } from './focus'
import { responses } from './model'
import { timeLabel, type Replay } from './replay'

export const steps = [
  {
    id: 'street', chapter: 'cut',
    title: '切开一座城',
    description: '你每天走的路，下面还有三十多米。',
    kicker: '潮湾 · 一个晴天',
    note: '潮湾是一座虚构的滨海城市。地层顺序参考深圳沿海。街道、楼房、管线和地铁都是原创的三维场景。',
  },
  {
    id: 'slice', chapter: 'cut',
    title: '一层一层往下走',
    description: '拖动滑杆，走到哪一层，哪一层就亮起来。',
    kicker: '路面到岩石',
    note: '管线从上到下的次序照着国家标准排。为了看清楚，管子之间的距离拉开了，管径大约放大了一倍。真实的街道里，它们挤在路面下两三米之内。',
  },
  {
    id: 'lamp', chapter: 'lines',
    title: '一条街，共用一根电缆',
    description: '电从地下来，进了绿色的变电箱，再分给路灯、店铺和红绿灯。',
    kicker: '电力电缆',
    action: '断掉这条街的电',
    after: '灯全灭了，车慢慢挪。地铁另有电源，还亮着。',
    undo: '送上电',
    note: '黄色光点只表示电往哪边送，走得比真实慢得多。地铁由自己的变电所供电，重要设备还接着第二路电源，街上停电不会让它立刻停下。',
  },
  {
    id: 'tap', chapter: 'lines',
    title: '干净的水靠压力，脏水靠坡度',
    description: '蓝管里的水一直被顶着，龙头一开就往上冲。棕色的管子稍稍倾斜，脏水自己往低处流。',
    kicker: '给水管和污水管',
    action: '拧开龙头',
    after: '蓝管把水推上来。流进水盆的水，顺着棕管慢慢走掉。',
    undo: '关上龙头',
    note: '给水管整条都有压力，所以可以跟着路面起伏。污水管大多不加压，只能一路往低处铺，越走越深，深到一定程度就要用泵提上来。',
  },
  {
    id: 'pile', chapter: 'deep',
    title: '楼站在石头上',
    description: '地下室底下是软土，托不住楼。桩一直伸到硬岩里，把重量交给石头。',
    kicker: '桩基础',
    action: '把桩截短',
    then: '桩短了，楼就歪了',
    after: '桩尖停在软土里，楼就往下沉，还会歪。画里的沉降放大了很多倍。',
    undo: '把桩打到岩石',
    note: '桩身四周的摩擦和桩尖下的岩石一起托住楼。真实的沉降通常以毫米计，这里放大到能一眼看出来。',
  },
  {
    id: 'metro', chapter: 'deep',
    title: '最忙的一层在二十米下',
    description: '一节节混凝土圆环拼成隧道，列车从管线和楼桩之间穿过去。',
    kicker: '地铁',
    action: '到早高峰',
    after: '车一趟接一趟，站台站满了人，牵引用电也跟着涨。',
    undo: '回到平时',
    note: '隧道由盾构机一边挖一边拼出来。深圳地铁 1 号线工作日早高峰，最短 1 分 55 秒来一趟车。画面里的时间压缩过。',
  },
  {
    id: 'storm', chapter: 'rain',
    title: '下大雨，先看雨水口',
    description: '落叶堵住了铁箅子，水下不去，只能留在路上。',
    kicker: '一场 15 分钟的大雨',
    action: '清走落叶',
    after: '水一下子灌进竖井，再沿着大管子往河边跑。',
    undo: '落叶又堵上',
    note: '按 4,320 平方米的街区演算。两次用的是同一场雨，只差在落叶。水深上限是路缘的高度。',
  },
  {
    id: 'tide', chapter: 'rain',
    title: '河水太高，水出不去',
    description: '涨潮时河面高过排水口，盖板被压住，雨水只能等泵来抽。',
    kicker: '同一场雨',
    action: '换成退潮',
    then: '河面一低，水自己流走',
    after: '河面降下去，盖板自己打开，雨水顺着坡流进河里。',
    undo: '换回涨潮',
    note: '排水口上的盖板只能往外开，防止河水倒灌进来。集水井蓄到一半，泵就会启动。',
  },
  {
    id: 'outfall', chapter: 'rain',
    title: '高潮加大雨，全靠两台泵',
    description: '泵把水从井底提到河里，路面还是干的。现在把它们关掉试试。',
    kicker: '潮湾泵站',
    action: '关掉水泵',
    then: '泵一停，水就漫上来',
    after: '水一路漫到地铁口，挡板升了起来。泵一停，整条街都跟着停。',
    undo: '重新开泵',
    note: '雨一直按每小时 64 毫米下，时间加快 60 倍。车速和挡板的动作是这个街区的演示规则，不能当成通行依据。',
  },
  {
    id: 'return', chapter: 'rain',
    title: '脚下还有这么多',
    description: '雨停了。随便点一处，再下去看看。',
    kicker: '雨后',
    note: '楼、管线、地铁和泵站分属不同的人管，却挤在同一块地里。动其中一处，别处多半也会跟着动。',
  },
] as const

export type StepId = (typeof steps)[number]['id']
export type Chapter = (typeof steps)[number]['chapter']
export type Stop = { id: StepId; chapter: Chapter; title: string; description: string; kicker: string; note: string; action?: string; /** The title once it has been done, where the first one is no longer true. */ then?: string; after?: string; undo?: string }
export const ids = steps.map(s => s.id)
export const story = Object.fromEntries(steps.map(s => [s.id, s])) as Record<StepId, Stop>

/** The walk down. Depth is measured from the road surface, in metres. */
export const floors: { layer: Layer; name: string; line: string; depth: number; step: StepId }[] = [
  { layer: 'road', name: '路面', line: '沥青下面垫着几层碎石，把车的重量摊开。', depth: .5, step: 'slice' },
  { layer: 'fiber', name: '通信', line: '光缆最细，拐弯也最容易。碰上大管子，都是它绕开。', depth: 1.36, step: 'slice' },
  { layer: 'power', name: '电力', line: '几根电缆裹在混凝土里，免得被铲子碰到。', depth: 2.08, step: 'lamp' },
  { layer: 'gas', name: '燃气', line: '黄色的钢管送天然气，要离别的管子远一点。', depth: 2.78, step: 'slice' },
  { layer: 'water', name: '给水', line: '干净的水一直带着压力，等你拧开龙头。', depth: 3.62, step: 'tap' },
  { layer: 'storm', name: '雨水', line: '最粗的一根，平时几乎是空的，等着下雨。', depth: 5.4, step: 'storm' },
  { layer: 'sewer', name: '污水', line: '它要一路往低处流，所以埋在管线的最底下。', depth: 7.5, step: 'tap' },
  { layer: 'soil', name: '软土和黏土', line: '海边的泥、黄色的黏土、沙，再往下是红土。', depth: 13, step: 'pile' },
  { layer: 'metro', name: '地铁', line: '车站和隧道绕开管线，走在更深的地方。', depth: 20.4, step: 'metro' },
  { layer: 'pile', name: '楼的桩', line: '桩穿过软土，一直伸到石头里。', depth: 27, step: 'pile' },
  { layer: 'rock', name: '花岗岩', line: '到了这里才是石头。整座城都压在它上面。', depth: 32, step: 'pile' },
]
export function floorAt(p: number) {
  const x = Math.min(1, Math.max(0, p)) * (floors.length - 1)
  const i = Math.min(floors.length - 2, Math.floor(x)), f = x - i
  return { ...floors[Math.round(x)], metres: floors[i].depth + (floors[i + 1].depth - floors[i].depth) * f }
}

/** Use measured differences in the paused caption. Before the event, the
 * two traces legitimately coincide. */
export function pausedFinding(replay: Replay, tide: boolean, tx: ExperienceTextTranslator) {
  const { second, baseline, changed } = replay
  const mark = tide ? replay.lowAt : replay.clearAt
  if (!changed || mark === undefined || second < mark) return
  const a = baseline[second], b = changed[second]
  const shallower = responses(a).depthMm - responses(b).depthMm
  if (shallower <= 0) return
  return tx(tide ? '到 {time}，退潮时路上的水比涨潮时浅 {depth} 毫米。' : '到 {time}，清了落叶的路比没清的浅 {depth} 毫米。')
    .replace('{time}', timeLabel(second)).replace('{depth}', String(shallower))
}
