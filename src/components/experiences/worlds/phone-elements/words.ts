/** What the page says. Keys are Chinese; the English is in src/i18n/experience-en-overrides/phone-elements.json. */
import type { Stuff } from './numbers'
type Words = { title: string; text: string }

export const pullIds = ['nd', 'in', 'ir', 'li', 'co', 'ga', 'sn', 'k'] as const
export type PullId = (typeof pullIds)[number]
/** `much` is a lump drawn at true size; `where` stands in when there is too little to draw. */
export type Pull = { symbol: string; number: number; name: string; take: string; next: string; much?: string; where?: string; works: Words; gone: Words }
export const pulls: Record<PullId, Pull> = {
  nd: { symbol: 'Nd', number: 60, name: '钕', take: '抽走钕', next: '下一种：钕', much: '稀土共约 0.5 克', works: { title: '来电话了', text: '马达在抖，喇叭在响。推动它们的，是两块含钕的磁铁。' }, gone: { title: '没有钕，它哑了', text: '画面还在闪，可是不响，也不抖。镜头也没法对焦，那里面同样是磁铁。' } },
  in: { symbol: 'In', number: 49, name: '铟', take: '抽走铟', next: '下一种：铟', much: '约 5.5 毫克', works: { title: '划一下屏幕', text: '手指到哪，光跟到哪。屏幕上有一层又透明又导电的膜，里面有铟。' }, gone: { title: '没有铟，它不认手指', text: '画面好好的，怎么划都没反应。你试试。' } },
  ir: { symbol: 'Ir', number: 77, name: '铱', take: '抽走铱', next: '下一种：铱', where: '只有极少一点', works: { title: '凑近看，全是小灯', text: '红、绿、蓝三种小灯拼出所有颜色。红的和绿的靠铱发光。' }, gone: { title: '没有铱，只剩蓝色', text: '红灯和绿灯一起灭了。蓝灯用的是别的材料，还亮着。' } },
  li: { symbol: 'Li', number: 3, name: '锂', take: '抽走锂', next: '下一种：锂', much: '约 1 克', works: { title: '电量满格', text: '锂在电池两头来回跑，它一跑，电就流出来。' }, gone: { title: '没有锂，当场关机', text: '没有东西搬电了。电池还是那么大一块，只是不再是电池。' } },
  co: { symbol: 'Co', number: 27, name: '钴', take: '抽走钴', next: '下一种：钴', much: '约 10 克', works: { title: '正在充电', text: '充电，就是让锂离开家。那个家的架子，是钴和氧搭的。' }, gone: { title: '没有钴，充不进电', text: '架子塌了，锂没地方住，插着线也停在 0%。不用钴的电池也有，装一样多的电，个头要大一些。' } },
  ga: { symbol: 'Ga', number: 31, name: '镓', take: '抽走镓', next: '下一种：镓', much: '约 27 毫克', works: { title: '正在和基站说话', text: '基站常常在几百米外。两颗砷化镓做的小芯片，把手机的声音放大了喊出去。' }, gone: { title: '没有镓，喊不出去', text: '手机一切正常，只是没人听得见它。' } },
  sn: { symbol: 'Sn', number: 50, name: '锡', take: '抽走锡', next: '下一种：锡', much: '约 0.6 克', works: { title: '每个零件都焊在板上', text: '几百个零件，比芝麻还小的居多，全靠一点点锡粘住。' }, gone: { title: '没有锡，零件全掉了', text: '每一颗都没坏，只是谁也连不上谁。' } },
  k: { symbol: 'K', number: 19, name: '钾', take: '抽走钾', next: '下一种：钾', where: '只在玻璃表面薄薄一层', works: { title: '石子砸不坏它', text: '玻璃在滚烫的钾盐里泡过。大个的钾挤进表面，越挤越紧，磕一下也不裂。' }, gone: { title: '没有钾，一碰就碎', text: '同一块玻璃，同一颗石子。' } },
}

export const partIds = ['glass', 'touch', 'screen', 'frame', 'magnet', 'chip', 'board', 'battery', 'coil', 'back'] as const
export type PartId = (typeof partIds)[number]
export const parts: Record<PartId, Words & { symbol?: string; number?: number; name: string; pull?: PullId }> = {
  glass: { symbol: 'K', number: 19, name: '钾', pull: 'k', title: '玻璃盖板', text: '在滚烫的钾盐里泡过。钾挤进表面，把玻璃压得更紧，才经得起磕碰。' },
  touch: { symbol: 'In', number: 49, name: '铟', pull: 'in', title: '认手指的膜', text: '氧化铟锡又透明又导电。手指一碰，那一点的电就变了。整部手机的铟只有 5.5 毫克左右。' },
  screen: { symbol: 'Ir', number: 77, name: '铱', pull: 'ir', title: '屏幕', text: '几百万个红、绿、蓝小灯。红的和绿的靠铱发光，蓝的不用。' },
  frame: { symbol: 'Al', number: 13, name: '铝', title: '中框和骨架', text: '铝是手机里最多的金属，又轻又硬。不算电池，大约 22 克。' },
  magnet: { symbol: 'Nd', number: 60, name: '钕', pull: 'nd', title: '马达、喇叭、镜头', text: '里面都有含钕的磁铁，加起来大约 5 克。通上电，它们就推着东西动起来。' },
  chip: { symbol: 'Ga', number: 31, name: '镓', pull: 'ga', title: '芯片', text: '大多数芯片是硅做的，沙子里全是硅。往基站喊话的两颗，用的是砷化镓。' },
  board: { symbol: 'Au', number: 79, name: '金', title: '主板', text: '接头和触点镀着薄薄一层金，不生锈，一碰就通。整部手机的金只有 6.3 毫克左右。' },
  battery: { symbol: 'Li', number: 3, name: '锂', pull: 'li', title: '电池', text: '大约 1 克锂在里面来回搬电，将近 10 克钴给它搭架子。' },
  coil: { symbol: 'Cu', number: 29, name: '铜', title: '无线充电的线圈', text: '一圈圈铜线，隔着后盖也能接到电。' },
  back: { title: '后盖', name: '', text: '也是玻璃。花纹照着孔雀石画的，那是一种铜矿石，铜就能从它里面炼出来。' },
}

export const openWords = {
  apart: { title: '点一样零件，看它靠谁', text: '小方块上是元素的名字。少了哪一种，手机都会坏一样东西。' },
  whole: { title: '合起来，就是你手里那块', text: '里面有 50 多种金属，每一种都从石头里来。' },
} as const satisfies Record<string, Words>

export const stuff: Record<Stuff, { name: string; text: string }> = {
  glass: { name: '玻璃', text: '正面一块，背面一块。' }, aluminium: { name: '铝', text: '中框、骨架，还有电池里的铝箔。' }, plastic: { name: '塑料', text: '支架、垫片、电线的皮。' }, copper: { name: '铜', text: '线路、线圈，还有电池里的铜箔。' }, cobalt: { name: '钴', text: '几乎全在电池里。' }, iron: { name: '铁', text: '螺丝、铁皮，还有磁铁。' }, graphite: { name: '石墨', text: '铅笔芯里也是它。电池充满时，锂就住在这儿。' },
  zinc: { name: '锌', text: '多半和铜混在一起。' }, nickel: { name: '镍', text: '' }, lithium: { name: '锂', text: '最轻的金属，能浮在水上。' }, chromium: { name: '铬', text: '掺在钢里，钢就不生锈。' }, silicon: { name: '硅', text: '芯片就是它做的。' }, tin: { name: '锡', text: '把几百个零件焊在板上。' }, magnesium: { name: '镁', text: '' }, rare: { name: '稀土', text: '几乎都在磁铁里，钕最多。' },
  silver: { name: '银', text: '到这里，一样东西就只有一小粒了。' }, gallium: { name: '镓', text: '放在手心里就会化。' }, germanium: { name: '锗', text: '' }, indium: { name: '铟', text: '整块屏幕认手指，靠的就是这么一点。' }, tantalum: { name: '钽', text: '' }, palladium: { name: '钯', text: '不到 1 毫克。' }, gold: { name: '金', text: '比一粒芝麻还小得多。可是为了它，要挖的石头最多。' },
}
export const weighWords = { all: { title: '一部手机，摊开是这些', text: '每一粒 0.1 克，每一堆都是真实大小。慢慢走近，最后一样最小。' } } as const

export const rockIds = ['one', 'sort', 'old'] as const
export type RockId = (typeof rockIds)[number]
export const rockWords: Record<RockId, Words> = {
  one: { title: '为这一部手机，挖开了 40 公斤石头', text: '和一个 12 岁的孩子差不多重。手机才 169 克。' },
  sort: { title: '快一半，只为了那一粒金', text: '金太稀了，一吨金矿石里平均只有 3 克，上面还盖着不要的石头。' },
  old: { title: '旧手机，是更好的金矿', text: '想要 1 克金，可以挖 330 公斤金矿石，也可以拆 159 部旧手机。同样一吨，旧手机里的金是矿石的 17 倍。' },
}

export const leftOut: readonly Words[] = [
  { title: '这是一部普通手机', text: '数字来自德国联邦地球科学与自然资源研究所的一次实测，拆的是 2024 年全球卖得最多的两款。你手里那部会有出入，所以都写“大约”。画里的手机是我们自己设计的，不是哪个牌子。' },
  { title: '40 公斤怎么算', text: '每种金属的重量，乘上全世界平均挖多少石头才得到这么多，再加起来。矿石和为了挖到它而剥掉的石头都算。几种金属常从一个矿里出来，这笔账按卖价分摊，金贵，所以分得多。各个矿差别很大，稀土、铱和钨没有算进去。' },
  { title: '330 公斤和 19 公斤', text: '两种算法。330 公斤只是金矿石，1 克金要这么多。算上剥掉的废石，1 克金要动大约 3 吨石头，一部手机里的 6.3 毫克，就是 19 公斤。' },
  { title: '旧手机真能变成金吗', text: '能，已经有工厂在做。那 159 部没算电池，电池要先单独拆下来。难的是把它们收回来，很多还躺在抽屉里。' },
  { title: '少一种元素，不一定就没办法', text: '铟、铱、钴都有人在找替代品，有的已经能用，只是各有各的麻烦。画里演的是：现在这部手机，此刻少了它会怎样。' },
  { title: '画出来的部分', text: '零件的样子和位置照着常见手机画，散开的距离放大过。声音和信号本来看不见，圆圈是画的。石头的颜色按矿石分了类，好认。电池里的电解液、隔膜，还有胶水，没有摆出来。' },
]
