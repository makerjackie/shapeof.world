/** What the page says. Every line goes through the translator; English is in src/i18n/experience-en-overrides/aurora.json. */
import type { Sight } from './place'
import type { Level, burstAt } from './story'

type Words = { title: string; text: string }
export const burstWords: Record<NonNullable<ReturnType<typeof burstAt>['part']>, Words> = {
  start: { title: '忽然亮了', text: '地球背着太阳的那一侧，磁场像皮筋一样越拉越长。绷不住的那一刻，成群的电子被弹回来，砸向天空。' },
  dance: { title: '整片天在动', text: '光帘卷起来，光柱一根接一根跑过去。底边发粉的地方，电子冲得最快、扎得最低，点亮的是氮气。' },
  fade: { title: '慢慢散开', text: '攒的能量用完了，光帘碎成一片片淡光。真的爆发要十分钟到一小时，这里快进了。' },
}
export const eyeWords: Words = { title: '肉眼看，常常是这样', text: '太暗的时候，眼睛分不出颜色，淡的极光看着像灰白的云，很亮了才看得出绿。照片更鲜艳，是因为相机开着快门，攒了好几秒的光。' }

export const climbWords: Record<Level, Words & { tab: string }> = {
  shore: { tab: '海边', title: '从海边往上升', text: '这条峡湾是真的，在挪威特罗姆瑟西边。升上去看看，头顶的光到底有多高。' },
  plane: { tab: '飞机', title: '飞机只到这里', text: '云在几公里高，客机飞在十公里上下。极光的底边，还要再高十倍。' },
  edge: { tab: '紫边', title: '光的底边', text: '只有最快的电子能冲到一百公里以下。它们点亮氮气，给绿光镶上一道紫红的边。' },
  green: { tab: '绿光', title: '绿光，来自氧原子', text: '氧原子被撞一下，过 0.7 秒左右放出一点绿光。再往下空气太密，来不及发光，能量就被别的分子撞走了。' },
  red: { tab: '红光', title: '红光，还是氧原子', text: '发红光要安安静静等上将近两分钟，中间不能被碰到。只有两百公里往上，空气才稀到没人打扰它。' },
  station: { tab: '空间站', title: '从空间站的高度看', text: '四百多公里高。光帘一圈圈立在地球边上，下面绿，上面红。空间站里的人，就是这样从侧面看极光的。' },
}

export const windWords = {
  calm: { title: '太阳风撞上地球', text: '太阳一直往外吹带电的粒子，走两到四天到地球。地球的磁场把它们挡开，自己也被吹得一头扁、一头拖出长尾巴。' },
  strong: { title: '尾巴把电子甩回来', text: '风一强，磁尾里攒的能量突然放出来，电子顺着磁力线冲向两极。所以最亮的极光，在背着太阳的夜里。' },
  ring: { title: '光落成一个环', text: '磁力线把电子引到磁极周围，落成一个环，不是一个点。风越强，环越大，越往南推。拖动滑块试试。' },
} as const
export const stormWords = {
  before: { title: '风暴还在路上', text: '前几天，太阳上连着几次大爆发，喷出好几团气体，正一团追着一团赶来。环还缩在北极圈附近。' },
  hit: { title: '撞上了', text: '世界时 17 点 05 分，第一波到了。磁场向着太阳的一面，被压到平时一半的距离。环一下子胀大。' },
  peak: { title: '二十年来最强的一次', text: 'Kp 冲到最高一档 9。连墨西哥都有人看到。中国入夜时，北京和新疆的天边拍到了红光。' },
  after: { title: '环慢慢缩回去', text: '风弱下来，环退回北边。这一次过后，很多人第一次知道，自己住的地方也能看见极光。' },
} as const

export const sightWords: Record<Sight, Words> = {
  overhead: { title: '抬头就是', text: '环就在头顶附近，绿的、红的都看得到。' },
  low: { title: '贴着北边的天', text: '光在几百公里外。绿的低低挂在天边，红的站在它上面。' },
  camera: { title: '只剩最高的红光', text: '绿光在一百多公里高，被地球挡在了地平线下面。露出来的只有更高的红光，很淡，多半要靠相机才拍得到。' },
  none: { title: '今晚看不到', text: '环离这里太远，连最高的红光也在地平线下面。把太阳风调强一点。' },
}

/** In the night of 11 May 2024 people photographed it from the Great Wall at Mutianyu, Beijing (The Beijing News, 12 May 2024). */
export const wallWords: Words = { title: '只剩最高的红光', text: '绿光被地球挡在了地平线下面，只露出更高的红光，很淡。2024 年 5 月 11 日夜里，有人在怀柔的慕田峪长城上拍到过。' }

/** The same places without a camera. Hiranai, Aomori: 20° by eye, 70° on camera (Hayakawa and others 2024). */
export const eyeSightWords: Record<Exclude<Sight, 'none'>, Words> = {
  overhead: eyeWords,
  low: { title: '肉眼看，红光几乎没了', text: '眼睛在暗处分不出颜色，对红光尤其迟钝，只剩天边一片灰白，亮的地方带点绿。照片那么红，是相机开着快门，攒了好几秒的光。' },
  camera: { title: '肉眼看，几乎什么都没有', text: '这么淡的红光，眼睛在暗处看不出来。相机开着快门攒几秒，才拍得到。2024 年 5 月在日本青森，相机拍到 70° 高，肉眼只看到 20°。' },
}

export const energyWords = {
  slow: { title: '慢电子，停得高，发红', text: '还没往下走多远，力气就用完了。那里空气稀，氧原子有时间慢慢放出红光。' },
  middle: { title: '不快不慢，绿得最亮', text: '一头扎到一百多公里高。这里氧原子多，又不至于太挤，绿光最亮。平常看到的极光多半是这样。' },
  fast: { title: '更快，扎得更深', text: '冲到一百公里附近。氧原子少了，氮气多了，绿里透出蓝和紫红。' },
  wild: { title: '太快了，底边发紫', text: '一直冲到九十公里上下。这里空气挤，能量多半被氧分子抢走，发不出多少绿光。底下那道边，多是氮气的蓝紫光。' },
} as const
