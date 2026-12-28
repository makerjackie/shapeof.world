/** What is said for each age. English is in the dictionary. */
import type { Belt, Ground, Here, Moment } from './model'

export type Words = { title: string; text: string }

/** Oldest first: said from this age (millions of years) on. While the land drifts, the title is about the home and only the text is used. */
const STORY: [until: number, Words][] = [
  [4425, { title: '到处是岩浆', text: '一颗火星大小的天体撞了上来，整个地面都熔了。溅出去的碎块聚成月亮，就是前面那颗。它只有地球的四分之一宽，离得近才显得这么大。' }],
  [3900, { title: '第一片海', text: '地面凉下来，蒸汽变成雨，下了很久很久。最老的矿物颗粒有 44 亿岁，里面已经留着水的痕迹。' }],
  [3000, { title: '只有海，和几座火山岛', text: '大陆才刚开始长。海里至少在 35 亿年前就有了生命，全是眼睛看不见的小东西。' }],
  [2410, { title: '天可能是橙色的', text: '空气里几乎没有氧。甲烷多的时候，会蒙上一层橙色的雾，像今天的土卫六。是不是真这样，还在争论。' }],
  [1900, { title: '空气里第一次有了氧', text: '海里的小生命晒着太阳，一点点放出氧气。石头里的铁开始生锈，陆地慢慢变红。' }],
  [722, { title: '陆地上，一棵草也没有', text: '海里有生命，陆地却光秃秃的：没有树，没有虫子，只有石头和风。这样的日子过了几十亿年。' }],
  [659, { title: '地球冻成一个雪球', text: '冰从两极铺到赤道附近，一冻就是五千多万年。最后靠火山喷出的二氧化碳才化开。赤道有没有留一圈水，还在争论。' }],
  [646.5, { title: '冰化开了一阵', text: '海重新露了出来。隔了一两千万年，又要冻上。' }],
  [634, { title: '又冻了一次', text: '冰再一次铺满地球。这回冻了几百万年，还是上千万年，还没说定。' }],
  [541, { title: '冰化了，海底热闹起来', text: '第一批大个子的动物躺在海底，软软的，没有壳，也没有腿。陆地上还是空的。' }],
  [470, { title: '陆地光秃秃，海里很热闹', text: '陆地上还没有树，也没有草。热闹都在海里。' }],
  [393, { title: '第一批植物爬上岸', text: '第一批植物刚爬上岸，像苔藓一样矮，只能贴着水边长。' }],
  [350, { title: '陆地变绿了', text: '植物有了根和木头，长成了第一片树林。' }],
  [300, { title: '大陆正往一处撞', text: '大陆正往一处撞。沼泽里的森林被埋进地下，后来成了煤。' }],
  [201, { title: '陆地几乎连成一块', text: '陆地几乎连成一块，这就是盘古大陆。' }],
  [120, { title: '盘古大陆裂开了', text: '盘古大陆裂开，海水灌进来，就是最早的大西洋。它一年只张开几厘米，和指甲长得差不多快。' }],
  [66.4, { title: '海水漫上了大陆', text: '海水漫上了大陆，北美洲被切成两半。' }],
  [63.5, { title: '恐龙消失的那一天', text: '一颗十来公里宽的小行星，砸在今天的墨西哥。恐龙里只有会飞的那一支活了下来，就是鸟。' }],
  [50, { title: '印度正在过海', text: '印度成了一座大岛，独自往北漂，一年走十来厘米，比今天快上两三倍。前面就是亚洲。' }],
  [25, { title: '印度撞上了亚洲', text: '印度漂过一片大洋，撞上了亚洲。海底的石头被顶上天，成了喜马拉雅山。它今天还在长。' }],
  [3.2, { title: '快拼成今天的样子了', text: '南极盖上了冰，草原铺开了，喜马拉雅还在长高。' }],
  [0.33, { title: '冰来了又走，走了又来', text: '天一冷，北边就长出几公里厚的冰，海面降下去一百多米；一暖又化掉。来来回回几十次。' }],
  [0.031, { title: '人出现了', text: '最早的智人化石约 30 万年，在非洲找到。' }],
  [0.0145, { title: '最冷的时候', text: '两万年前，海面比今天低了一百三十米上下。浅海露出来变成陆地，从上海往东走好几百公里，才到海边。' }],
  [0.0002, { title: '冰化了，人开始种地', text: '从第一批庄稼到今天，一万多年。城市、文字、所有朝代，都在这一段里。' }],
  [-1, { title: '半夜十二点，就是今天', text: '恐龙在 23 点 39 分消失。人，只赶上最后 6 秒。电灯亮了还不到百分之一秒。' }],
]
export const storyAt = (age: number): Words => STORY.find(([until]) => age > until)![1]
export const stories = STORY.map(([, words]) => words)

export const NAMES: Record<Moment, string> = {
  magma: '岩浆', water: '有了海', haze: '橙色的天', oxygen: '有了氧', snowball: '雪球', sea: '四亿多年前', plants: '树林', pangaea: '盘古大陆', atlantic: '大西洋裂开', high: '海面高', dinosaurs: '恐龙消失', india: '印度撞亚洲', ice: '冰期开始', people: '人出现', today: '今天',
}
export const GROUND: Record<Ground, string> = { deep: '沉在深海底', sea: '在海底', shallow: '泡在浅海里', shore: '就在海边', land: '是一片陆地', hills: '是一片山地', high: '是一片高原', ice: '盖着冰雪' }
export const BELT: Record<Belt, string> = {
  equator: '在赤道上', near: '在赤道附近', tropics: '在热带', northTropics: '在赤道北边', southTropics: '在赤道南边', north: '在北半球', south: '在南半球',
  either: '说不准在赤道哪一边', northHigh: '快到北极圈了', southHigh: '快到南极圈了', northPole: '在北极圈里', southPole: '在南极圈里',
}
/** What it is like there, before the news of the world. */
export const HERE: Record<Here, string> = {
  ice: '这里一年到头冻着，脚下是厚厚的冰。', dark: '上面压着很深的海水，几乎没有光。', trilobites: '三叶虫就在这片海底爬。', ammonites: '菊石就在这片海水里游。', bright: '头顶是又浅又亮的海水。', shore: '海浪就在门口。',
  hot: '这里又干又热，一年下不了几场雨。', dry: '这里很干，一年下不了几场雨。', bare: '脚下全是光秃秃的石头。', frozen: '这里冬天又长又冷，夏天才化冻。', wet: '这里又热又湿，雨水很多。', warm: '这里很热，雨水够树长。', cool: '这里天气偏冷，冬天会下雪。', mild: '这里不冷不热，雨水够树长。',
}
/** 亿年 and 万年 in Chinese; billion and million in English. */
export const AGO = { yi: '{n} 亿年前', wan: '{n} 万年前', billion: '{n} 十亿年前', million: '{n} 百万年前', year: '{n} 年前' } as const

/** For those who want to know more. */
export const notes: (Words & { url: string; source: string })[] = [
  { title: '怎么知道家以前在哪？', text: '岩石里有带磁性的小颗粒，凝固时像指南针一样排好，记下了当时的纬度。再对上两边大陆的岩石、化石和海底的条纹，就能一步步拼回去。', url: 'https://doi.org/10.5281/zenodo.5460860', source: 'Scotese 和 Wright，PALEOMAP，2018' },
  { title: '能信到什么程度？', text: '最近一亿多年最可靠，海底的条纹还在。再往前，越老越模糊。四亿八千万年前的成都，有的模型放在赤道北边，有的放在南边，能差出五千公里。东西方向更难，石头只记得离赤道多远。哪里是海、哪里是陆地，也只能看个大概。', url: 'https://doi.org/10.1016/j.earscirev.2020.103477', source: 'Merdith 等，十亿年板块模型，2021' },
  { title: '颜色是拍的，还是画的？', text: '今天的颜色是卫星拍的。以前的，是先看今天多热、多少雨的地方长什么颜色，再照着古气候的计算结果去涂。植物上岸以前，去掉了绿色。', url: 'https://doi.org/10.1038/s41597-022-01490-4', source: 'Li 等，五亿四千万年气候模拟，2022' },
  { title: '那时一天真有 24 小时吗？', text: '没有。月亮离得近，地球转得快，14 亿年前一天只有约 18.7 小时。月亮一直在走远，现在每年远 3.8 厘米。画面里月亮的远近是按真的比例放的，最早那段是估计。', url: 'https://doi.org/10.1073/pnas.1717689115', source: 'Meyers 和 Malinverno，2018' },
]
