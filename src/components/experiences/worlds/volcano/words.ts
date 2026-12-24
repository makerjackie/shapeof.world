/** What is said in each view. English is in the dictionary. */
import { BUBBLE_DEPTH, TEAR_DEPTH, type EruptionId, type Under } from './model'

export type Words = { title: string; text: string }

export const eruptWords = (open: boolean): Words => open
  ? { title: '推着它往上冲的，是气泡', text: '岩浆里溶着水。越往上压力越小，水就变成气，一升岩浆能胀出几百升。山顶这根柱子，是被气撑碎的岩浆。' }
  : { title: '山脚那片灯，是一座城', text: '大喷发的灰柱能冲到几十公里，这里画矮了。灰里的碎屑互相摩擦，磨出电来，就成了闪电。' }

/** Under the lid. lift: 0 is shut, 1 is gone. */
export function lidWords(u: Under, lift: number, thin: boolean): Words {
  if (u.torn >= 0) return { title: '岩浆被撑碎，冲出去了', text: '气泡挤到一起，中间的岩浆只剩薄薄一层，再也拉不住。它碎成一块块、一粒粒，跟着气一起往上喷。这就是火山灰。' }
  if (thin) {
    if (u.big > 0.45 || lift > 0.75) return { title: '气泡自己跑掉了', text: '岩浆稀，气泡就能往上钻，在表面一个个破掉。气放走了，压力攒不起来，山就不炸，只是往外流。' }
    if (u.gas > 0.02) return { title: '一样冒泡，再松一点', text: '里面溶的水一样多，气泡也一样长出来。差别在后头：它们能不能跑掉。' }
    return { title: '换成稀的，再试一次', text: '像夏威夷那样的岩浆，稀得能流。水还是那么多，把盖子往上拖，看看有什么不同。' }
  }
  if (u.gas < 0.004) return { title: '水藏在岩浆里，看不见', text: lift > 0.02 ? '压力还够大，水还溶在里面，一个气泡也没有。再往上拖一点。' : '这罐岩浆里有百分之五是水，全溶着，像没开盖的汽水。把盖子往上拖，松开一点压力。' }
  if (u.gas < 0.3) return { title: '一松，气泡就冒出来', text: '压力小了，岩浆装不下这么多水，水变成气，钻了出来。往下按，它们又会缩回去。' }
  if (u.gas < 0.62) return { title: '气泡长大，挤在一起', text: '压力越小，每个气泡胀得越大。岩浆太稠，气泡钻不上去，只能把上面的岩浆整个往上顶。' }
  return { title: '快撑不住了', text: '快有四分之三是气了，岩浆只剩气泡之间的薄墙。盖子在抖。再松一点点。' }
}

/** One mountain, 0 thin to 1 thick. */
export function thickWords(thick: number): Words {
  if (thick < 0.22) return { title: '稀的，喷成一座喷泉', text: '气泡跑得掉，带着岩浆往上洒，落下来又汇成河，顺着山流。夏威夷的火山就常这样。' }
  if (thick < 0.45) return { title: '稠一点，一下一下地炸', text: '小气泡并成大气泡，隔一会儿冒上来一个，在火山口炸开，把红亮的岩浆块抛出去。' }
  if (thick < 0.7) return { title: '再稠，气就闷在里面了', text: '气泡钻不动了，压力越攒越大。喷出来的不再是流动的岩浆，是碎块和滚滚的灰。' }
  return { title: '最稠的，直冲几十公里', text: '气全困在里面，一到浅处就把岩浆撑成粉末。热灰一路吸进空气、越冲越高，再往四面摊开。' }
}

/** On the way down, by depth in kilometres. */
export function deepWords(km: number): Words {
  if (km < TEAR_DEPTH * 0.62) return { title: '管口：全是灰和碎块', text: '岩浆到这里已经碎了。气带着碎屑往上冲，一秒能跑上百米，像一根竖着的炮管。' }
  if (km < 1.5) return { title: '这里，岩浆正在变成泡沫', text: '头顶的重量不够了，压不住里面的水。气泡一个挨一个，再往上几百米，泡沫就被撕碎。' }
  if (km < BUBBLE_DEPTH - 0.2) return { title: '越往下，气泡越小越少', text: '每深一公里，一平方米上就多压两千多吨石头。气泡越压越小，水又溶回岩浆里。' }
  if (km < 6.95) return { title: '一个气泡也没有了', text: '水还在，百分之五那么多，全溶进去了，看不见。整座山的力气，就藏在这一段清亮的岩浆里。' }
  return { title: '到底了：一堆热晶体', text: '岩浆库不是一个装满火的大洞。大多数时候，它更像泡在岩浆里的碎冰：晶体挤着晶体，缝里才是液体。' }
}

const SIZE: Record<EruptionId, Words> = {
  kilauea: { title: '夏威夷，1959 年', text: '基拉韦厄伊基的岩浆喷泉有 580 米高，比很多摩天楼还高。放在这张图里，只有这么一点点。' },
  helens: { title: '圣海伦斯，1980 年', text: '山的北坡先滑掉了，等于一下子拿走了盖子。不到 15 分钟，灰就冲到 24 公里。57 人遇难。' },
  pinatubo: { title: '皮纳图博，1991 年', text: '灰柱冲到 40 公里。喷发前有人看懂了预兆，几万人提前撤走。灰和硫酸雾挡住阳光，全球凉了约半度。' },
  tambora: { title: '坦博拉，1815 年', text: '有记录以来最大的一次。喷出的岩石能堆成边长 3.4 公里的方块。第二年，欧洲和北美的夏天冷得反常。' },
  tonga: { title: '汤加，2022 年', text: '海底的火山，顶端冲到 57 公里，是测到过的最高的一次。海水碰上岩浆，也变成了气，一起推。' },
}
export const sizeWords = (id: EruptionId) => SIZE[id]

/** For those who want to know more. */
export const notes: (Words & { url: string; source: string })[] = [
  { title: '真和开汽水一样吗？', text: '道理一样：压力一松，溶着的气就跑出来。不一样的是，汽水里是二氧化碳，岩浆里主要是水；汽水能胀出三四倍的气，岩浆能胀出几百倍。', url: 'https://www.usgs.gov/geology-and-ecology-of-national-parks/geology-mount-st-helens-national-volcanic-monument', source: '美国地质调查局：圣海伦斯火山' },
  { title: '岩浆到底怎么碎的？', text: '还没有完全弄清。一种说法是气泡占到四分之三就碎；另一种说法是拉得太快，岩浆来不及流动，像玻璃一样断开。多半两样都有份。', url: 'https://www.seismo.berkeley.edu/~manga/gonnermannmanga2012.pdf', source: 'Gonnermann 和 Manga，2012' },
  { title: '只看稀和稠，够吗？', text: '不够。岩浆升得多快、溶了多少水、有没有碰上地下水，都会改变喷法。同一座火山，也会有时流、有时炸。稀和稠，是最要紧的一样。', url: 'https://pubs.usgs.gov/pp/1801/', source: '美国地质调查局：夏威夷火山' },
  { title: '岩浆库是什么样？', text: '以前的图常画成一个装满岩浆的大洞。现在看，大部分地方是热晶体挤在一起，岩浆在缝里。快喷发时，有些地方才聚成一池能动的岩浆。', url: 'https://doi.org/10.1126/science.aag3055', source: 'Cashman、Sparks 和 Blundy，2017' },
]
