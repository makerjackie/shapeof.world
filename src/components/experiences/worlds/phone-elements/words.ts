/** Chinese UI text. The English equivalents are supplied with the world. */
import type { Stuff } from './numbers'
type Words = { title: string; text: string }

export const pullIds = ['nd', 'in', 'ir', 'li', 'co', 'ga', 'sn', 'k'] as const
export type PullId = (typeof pullIds)[number]
export type Pull = {
  symbol: string; number: number; name: string; take: string
  much?: string; where?: string; works: Words; gone: Words
}
export const pulls: Record<PullId, Pull> = {
  nd: {
    symbol: 'Nd', number: 60, name: '钕', take: '抽走钕', much: '稀土共约 0.5 克',
    works: { title: '来电话了', text: '配重正在振动，喇叭也在响。马达、喇叭和对焦镜头都用到了含钕的磁铁。' },
    gone: { title: '手机安静了', text: '来电还在闪，但这套马达和喇叭动不了了，镜头也没法自动对焦。' },
  },
  in: {
    symbol: 'In', number: 49, name: '铟', take: '抽走铟', much: '约 5.5 毫克',
    works: { title: '划一下屏幕', text: '透明电极能感知你的手指。这里的氧化铟锡用到了约 5.5 毫克铟。' },
    gone: { title: '屏幕不认手指了', text: '图像还在，触摸信号却传不过去了。再划一次看看。' },
  },
  ir: {
    symbol: 'Ir', number: 77, name: '铱', take: '抽走铱', where: '用量极少',
    works: { title: '看看放大镜里', text: '红、绿、蓝子像素拼出彩色图像。试着关掉用铱的发光材料。' },
    gone: { title: '只剩蓝光', text: '这块屏幕的红光和绿光依赖含铱材料，蓝色子像素还能独立发光。' },
  },
  li: {
    symbol: 'Li', number: 3, name: '锂', take: '抽走锂', much: '约 1.1 克',
    works: { title: '满电也靠它', text: '锂离子在正负极之间移动。试试没有锂离子时，这块电池还能不能供电。' },
    gone: { title: '屏幕熄灭了', text: '没有锂离子在电池内部传递电荷，外部电路也无法持续供电。' },
  },
  co: {
    symbol: 'Co', number: 27, name: '钴', take: '抽走钴', much: '约 9.6 克',
    works: { title: '正在充电', text: '这里用的是钴酸锂电池。充电时，锂离子从正极材料中移出，进入石墨。' },
    gone: { title: '充不进电了', text: '抽掉钴，原来的正极材料就不成立了。也有用其他材料的无钴电池。' },
  },
  ga: {
    symbol: 'Ga', number: 31, name: '镓', take: '抽走镓', much: '约 27 毫克',
    works: { title: '手机怎样发出信号', text: '主板上的砷化镓功率放大器增强射频信号，让天线把它发出去。' },
    gone: { title: '信号发不出去了', text: '屏幕和电池都正常。这条发射通路失去放大器，手机无法与基站保持连接。' },
  },
  sn: {
    symbol: 'Sn', number: 50, name: '锡', take: '抽走锡', much: '约 0.6 克',
    works: { title: '焊点有两个任务', text: '含锡焊料把元件固定在主板上，也把它们接入电路。' },
    gone: { title: '焊点消失了', text: '看主板上留下的焊盘。元件还在，原来的电路却断开了。' },
  },
  k: {
    symbol: 'K', number: 19, name: '钾', take: '抽走钾', where: '玻璃表层',
    works: { title: '同一颗石子', text: '较大的钾离子挤进玻璃表层，产生压应力。这次撞击下，强化玻璃撑住了。' },
    gone: { title: '裂纹扩展开来', text: '去掉表面的强化效果，同样的撞击产生了裂纹。实际结果还取决于撞击角度和力度。' },
  },
}

export const partIds = ['glass', 'touch', 'screen', 'frame', 'board', 'chip', 'camera', 'battery', 'coil', 'motor', 'speaker', 'back'] as const
export type PartId = (typeof partIds)[number]
export type Part = Words & { symbol: string; number: number; name: string; pull?: PullId; material: Stuff }
export const parts: Record<PartId, Part> = {
  glass: {
    symbol: 'K', number: 19, name: '钾', pull: 'k', material: 'glass',
    title: '玻璃盖板', text: '大一点的钾离子替换玻璃表面的钠离子，周围挤得更紧。表层的压应力让裂纹更难扩展。',
  },
  touch: {
    symbol: 'In', number: 49, name: '铟', pull: 'in', material: 'indium',
    title: '识别手指的薄膜', text: '氧化铟锡既透光又导电。手指改变附近的电容，电路就能算出位置。划一下试试。',
  },
  screen: {
    symbol: 'Ir', number: 77, name: '铱', pull: 'ir', material: 'glass',
    title: '放大屏幕', text: '红、绿、蓝子像素一起发光。放大看看，这块 OLED 的红光和绿光用到了铱。',
  },
  frame: {
    symbol: 'Al', number: 13, name: '铝', material: 'aluminium',
    title: '铝合金中框', text: '中框固定屏幕和内部零件。拧出螺丝，看看它们固定在哪里。电池以外的铝有大约 22 克。',
  },
  board: {
    symbol: 'Au', number: 79, name: '金', pull: 'sn', material: 'gold',
    title: '掀开金属屏蔽罩', text: '金属罩能减少电磁干扰。看主板上的金色触点，薄薄的镀金层能防腐蚀。整部手机约有 6.3 毫克金。',
  },
  chip: {
    symbol: 'Ga', number: 31, name: '镓', pull: 'ga', material: 'gallium',
    title: '芯片下面有什么', text: '大多数芯片用硅，射频放大器可以用砷化镓。抬起芯片，看看底下密密麻麻的焊点。',
  },
  camera: {
    symbol: 'Nd', number: 60, name: '钕', pull: 'nd', material: 'rare',
    title: '镜头怎么对焦', text: '线圈和磁铁推动镜片组。对准近处时，镜片组要离感光芯片更远。试着把焦点拉近。',
  },
  battery: {
    symbol: 'Li', number: 3, name: '锂', pull: 'li', material: 'lithium',
    title: '电池里的两条路', text: '放电时，锂离子从石墨穿过隔膜去往正极。电子绕道外部电路，给手机供电。充电时方向相反。',
  },
  coil: {
    symbol: 'Cu', number: 29, name: '铜', material: 'copper',
    title: '隔空充电', text: '充电座里的交流电产生变化的磁场，让手机线圈两端出现电压。拖动充电座，看看对齐有什么用。',
  },
  motor: {
    symbol: 'Nd', number: 60, name: '钕', pull: 'nd', material: 'rare',
    title: '手指感到的震动', text: '线圈推拉带磁铁的配重，弹簧把它拉回来。配重来回运动，机身就跟着震动。',
  },
  speaker: {
    symbol: 'Nd', number: 60, name: '钕', pull: 'nd', material: 'rare',
    title: '喇叭在推动空气', text: '音圈在磁场中带着振膜前后运动。把音量调高，看看振膜的行程有什么变化。',
  },
  back: {
    symbol: 'Cu', number: 29, name: '铜', material: 'copper',
    title: '后盖上的矿石纹', text: '这块玻璃上的花纹取自孔雀石。孔雀石含铜，手机里的电线、主板和充电线圈都用到了铜。',
  },
}

type Drive = { label: string; start: string; end: string; note: string }
export const drives: Record<PartId, Drive> = {
  glass: { label: '换进钾离子', start: '钠离子', end: '钾离子', note: '紫色是钾离子，比黄色的钠离子大一圈' },
  touch: { label: '触摸轨迹', start: '起点', end: '终点', note: '横竖两串电极亮起，交点就是手指。电极为示意' },
  screen: { label: '放大像素', start: '全屏', end: '子像素', note: '子像素排列和尺寸为示意' },
  frame: { label: '松开螺丝', start: '锁紧', end: '取出', note: '螺丝行程已放大，铝块不按比例' },
  board: { label: '抬起屏蔽罩', start: '盖上', end: '揭开', note: '镀金层位于触点表面，金块不按比例' },
  chip: { label: '抬起芯片', start: '贴合', end: '分离', note: '焊点和间隙已放大' },
  camera: { label: '调整焦点', start: '远处', end: '近处', note: '镜片行程已放大' },
  battery: { label: '电池内的电荷流动', start: '放电', end: '充电', note: '蓝色为锂离子，金色为电子' },
  coil: { label: '对齐线圈', start: '偏开', end: '对齐', note: '磁场变化已放慢' },
  motor: { label: '振动强度', start: '停止', end: '强', note: '振动放慢演示，行程已放大' },
  speaker: { label: '振膜振幅', start: '静音', end: '响亮', note: '振膜运动已放慢和放大' },
  back: { label: '从孔雀石到铜', start: '花纹', end: '铜', note: '孔雀石能炼出铜。标本不按比例' },
}

export const stuff: Record<Stuff, { name: string; text: string }> = {
  glass: { name: '玻璃', text: '正面一块，背面一块。' }, aluminium: { name: '铝', text: '中框、骨架，还有电池里的铝箔。' }, plastic: { name: '塑料', text: '支架、垫片、电线的皮。' }, copper: { name: '铜', text: '线路、线圈，还有电池里的铜箔。' }, cobalt: { name: '钴', text: '几乎全在电池里。' }, iron: { name: '铁', text: '螺丝、铁皮，还有磁铁。' }, graphite: { name: '石墨', text: '铅笔芯里也是它。电池充满时，锂离子嵌在石墨层之间。' },
  zinc: { name: '锌', text: '多半和铜混在一起。' }, nickel: { name: '镍', text: '可用在合金和接触件的镀层里。' }, lithium: { name: '锂', text: '锂在电池里以离子形式工作。这里按金属锂的密度来比较体积。' }, chromium: { name: '铬', text: '钢里加入足量铬，表面会形成一层保护膜，能提高耐腐蚀性。' }, silicon: { name: '硅', text: '芯片的主要半导体材料是硅。' }, tin: { name: '锡', text: '把几百个零件焊在板上。' }, magnesium: { name: '镁', text: '能和铝组成轻合金。' },
  rare: { name: '稀土', text: '这是整机的稀土总量，约 96% 在磁铁里。估算 40.7 公斤岩石时没有计入稀土。' },
  silver: { name: '银', text: '到这里，一样东西就只有一小粒了。' }, gallium: { name: '镓', text: '金属镓在约 30 ℃ 就会熔化。这里的镓用于化合物半导体。' }, germanium: { name: '锗', text: '一种可以调节导电性能的半导体材料。' }, indium: { name: '铟', text: '整块屏幕认手指，靠的就是这么一点。' }, tantalum: { name: '钽', text: '钽电容能在小体积里存储电荷。' }, palladium: { name: '钯', text: '不到 1 毫克。' }, gold: { name: '金', text: '金珠直径约 0.85 毫米。旁边的芝麻约长 3.1 毫米，米粒约长 6.5 毫米。' },
}
/** What stands next to the lump once it is out. */
export const specimenWords = { metal: '单质的样子', stone: '孔雀石', ore: '含铜的矿石' } as const
export const weighWords = { all: { title: '一部手机，摊开是这些', text: '按密度换算每堆的体积。大堆每粒约 0.1 克，微量材料各缩成一粒。拖动滑杆，看看最后那粒金。' } } as const

export const rockIds = ['one', 'sort', 'old'] as const
export type RockId = (typeof rockIds)[number]
export const rockWords: Record<RockId, Words> = {
  one: { title: '40 公斤石头，换来一部手机', text: '这部手机重 169 克。按 2018 年全球平均值估算，仅为其中 16 种材料，就要移动约 40.7 公斤矿石和废石。' },
  sort: { title: '快一半，只为了那一粒金', text: '拖动滑杆查看各堆。按金属价值分摊，单是 6.3 毫克的金，就分到了约 19.2 公斤的矿石和废石。' },
  old: { title: '旧手机，是更好的金矿', text: '约 159 部去电池的旧手机和 330 公斤金矿石，都含约 1 克金。按重量算，前者含金量约为后者的 17 倍。' },
}

export const leftOut: readonly Words[] = [
  { title: '这是一部普通手机', text: '德国 BGR 研究了 2024 年全球销量领先的两款手机。整机约重 169 克。电池外的金属按报告取值，电池内部另作估算。不同机型会有差异。' },
  { title: '电池里的数值是估算', text: '假设 46.8 克的电池采用钴酸锂体系。按钴酸锂占 34%、石墨占 16% 推算，约有 9.6 克钴和 1.1 克锂。不同配方会改变结果。' },
  { title: '40 公斤怎么算', text: '每种金属的重量，乘上全世界平均挖多少石头才得到这么多，再加起来。矿石和为了挖到它而剥掉的石头都算。几种金属常从一个矿里出来，这笔账按卖价分摊，金贵，所以分得多。各个矿差别很大，稀土、铱和钨没有算进去。' },
  { title: '330 公斤和 19 公斤', text: '两种算法。330 公斤只是金矿石，1 克金要这么多。算上剥掉的废石，1 克金要动大约 3 吨石头，一部手机里的 6.3 毫克，就是 19 公斤。' },
  { title: '旧手机真能变成金吗', text: '它们也能回到生产线上。这里按每部 6.3 毫克金计算，比较材料的含金量。实际能回收多少，还要看收集率和工艺。' },
  { title: '少一种元素，哪一处先失效', text: '这些是假设实验。我们让一种材料失去原本的作用，暂不计其他连锁反应。有些厂商会改用其他材料，例如无钴电池。' },
  { title: '画出来的部分', text: '整机按常见结构建模。相机用焦距 4 毫米的薄透镜示意，失去磁力时镜片停在远焦位。拆开距离、镜片和马达行程已放大。电池剖面、芯片焊点、磁场和声波为示意。飞出来的元素标本是单质的样子，大小不按比例。22 堆材料按密度换算体积，未列出电解液、胶等。' },
]

/** Same order as ORE with the combined remainder at the end. */
export const oreDetails = [
  '金来自主板触点上的薄镀层。按 2018 年平均值，算上废石，每克金对应约 3 吨岩石。',
  '这里的钴按一块 46.8 克的钴酸锂电池估算。换一种电池配方，结果也会变。',
  '铜既在电路板和线圈里，也在电池的集流体中。把这两部分加起来再换算。',
  '按钴酸锂的组成估算锂的质量，再用同一年的全球平均值换算。',
  '锡在焊点里。用量不到一克，也要分摊一公斤以上的岩石。',
  '银的用量只有约 50 毫克，分摊到的矿石和废石却超过一公斤。',
  '合计另外十种材料，包括铝、铁和锌。此处只计算纳入比较的 16 种材料。',
] as const
