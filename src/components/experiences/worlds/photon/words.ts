/** Every sentence on the page, in Chinese; the English is in the dictionary. */
import { visibility } from './optics'

type Words = { title: string; text: string }

export const watchWords = {
  few: { title: '落在哪里，没准', text: '上一个光子早就到了，下一个才出发。路上从来只有一个。' },
  some: { title: '还看不出规律', text: '每个光子只留下一个点。接着攒。' },
  stripes: { title: '条纹自己出来了', text: '没有两个光子同时在路上，所以不是它们互相挤出来的。每一个，都各自照着这个图案在落。' },
  many: { title: '有些地方，几乎从来不落', text: '每个点都是碰运气落下的，可运气有厚有薄。亮纹里挤满了点，暗纹里几乎一个也没有。' },
} satisfies Record<string, Words>
export const watchAt = (photons: number): keyof typeof watchWords => (photons < 40 ? 'few' : photons < 900 ? 'some' : photons < 30_000 ? 'stripes' : 'many')

export const blockWords = {
  both: { title: '盯住黄线中间', text: '这里是一道暗纹。两万个光子打到屏上，只有几个落在这儿。现在堵上一条缝。' },
  shut: { title: '堵上一条，暗处反而亮了', text: '光少了一半，条纹没了。原来几乎没有光点的地方，现在到处都是。' },
} satisfies Record<string, Words>

export const spyWords = {
  off: { title: '不放探测器，条纹在', text: '没有任何东西记下光子走的是哪条缝。' },
  sure: { title: '一记下走哪条，条纹就没了', text: '两条缝都开着，光也没被挡住。只是每个光子走了哪条，都被记了下来。' },
  trace: { title: '快全认出来了，条纹只剩一点', text: '探测器很少认错，条纹只剩淡淡的影子。再准一点，就什么也不剩了。' },
  partly: { title: '记得越准，条纹越淡', text: '探测器大多认得对，亮纹和暗纹就开始混在一起。' },
  poor: { title: '认得马虎，条纹还在', text: '探测器常常认错，留不下多少线索。条纹几乎没变。' },
  guess: { title: '认不出来，条纹就在', text: '探测器放着，却分不清光子走的是哪条缝，跟没放一样。' },
  unread: { title: '没人看，条纹也回不来', text: '跟有没有人看没关系。走哪条缝，已经留在探测器里了。' },
  unreadPartly: { title: '没人看，也是一样', text: '有没有人看都不要紧。条纹剩多少，只看探测器认得有多准。' },
} satisfies Record<string, Words>
/** Chosen by how much of the stripes is left, the same number that stands beside the words, so the two can never disagree. */
export function spyAt(spy: 'off' | 'on' | 'unread', knows: number): keyof typeof spyWords {
  const left = visibility(knows)
  if (spy === 'off') return 'off'
  if (left >= 0.995) return 'guess'
  if (spy === 'unread') return left < 0.1 ? 'unread' : 'unreadPartly'
  return left < 0.1 ? 'sure' : left < 0.4 ? 'trace' : left < 0.85 ? 'partly' : 'poor'
}

export const waysWords = {
  crest: { title: '波峰碰波峰，这里亮', text: '光子到这儿有两条路，两条都要算。两边的波同时到顶，加起来更高。' },
  trough: { title: '波峰碰波谷，这里黑', text: '一条路到顶时，另一条正好到底，加起来什么也不剩。所以光子不来。' },
  between: { title: '两条路，都要算', text: '一次只来一个光子，算的时候却要把两条缝都算上，再加起来。' },
} satisfies Record<string, Words>

export const tuneWords = {
  wavelength: { title: '越红，条纹越宽', text: '红光的波长长一些，要往旁边走得更远，两条路才差出一个波。' },
  gap: { title: '缝靠得越近，条纹越宽', text: '跟直觉反着来：两条缝挤在一起，条纹就散开。' },
  width: { title: '缝越窄，光铺得越开', text: '条纹的间隔没变，变的是外面那片大光斑。每条缝自己管亮到多远，两条缝一起才有条纹。' },
} satisfies Record<string, Words>

/** Experiments that were really done: with photons first, then with bigger and bigger things. */
export const trials = [
  { year: '2005', title: '真的一次一个光子', text: '法国的一个团队让一粒小钻石每次只发出一个光子，用相机一个点一个点地记。272 个还看不出什么，2240 个有了影子，19773 个，条纹清清楚楚。他们用一块棱镜分出两条路，道理和两条缝一样。', url: 'https://arxiv.org/abs/2011.12664', source: 'Jacques 等，2005' },
  { year: '1989', title: '电子也这样', text: '日立的外村彰等人一次只放一个电子，每秒大约十个，机器里从来没有两个同时在。二十分钟后，屏上出现了条纹。更早的 1974 年，意大利的一个小组也拍到过。', url: 'https://www.hitachi.com/rd/research/materials/quantum/doubleslit/index.html', source: '日立研究所' },
  { year: '2019', title: '两千个原子一起', text: '维也纳大学把最多两千个原子组成的大分子送进干涉仪，照样量到条纹。2026 年，同一批人用七千多个原子的钠颗粒又做了一次。多大的东西就不行了，还没有找到。', url: 'https://www.nature.com/articles/s41567-019-0663-9', source: 'Fein 等，2019' },
] as const

export const views = [
  { title: '那它到底走了哪条？', text: '怎么算，没有争议：两条路加起来，再得出落在各处的机会，跟实验对得上。半路上发生了什么，这套算法没有说。' },
  { title: '物理学家没谈拢', text: '有人说没量之前就别问；有人说两条都走了，在不同的世界里；有人说它只走一条，被一片看不见的波带着走。2025 年《自然》问了一千多位研究者，选得最多的一种也只有三成六。' },
] as const
