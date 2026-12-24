/** What is said at each moment. Titles and lines are looked up in the dictionary by the component. */
import type { Dance } from './dance'
import type { Measured } from './odds'
import { torn } from './story'

export type Words = { title: string; text: string }

export const openingWords = { kicker: '约 48 亿年后的夜空', title: '仙女座会撞上来吗', text: '这是算出来的画面：仙女座星系从头顶擦过的那一夜。今天，它还只是天边很小的一团光。' }

export function skyWords(d: Dance, t: number): Words {
  if (t < 0.12) return { title: '今晚，它在那儿', text: '仙女座星系离我们 250 万光年。它有六个满月那么宽，只是太暗，肉眼只看得见中间一小团。' }
  if (t < 1.3) return { title: '太阳越来越亮', text: '十亿年大约亮一成。等到那时，海洋就开始蒸发了。' }
  if (t < 1.9) return { title: '海水干了', text: '海洋一点点蒸发，直到烧干。往后的夜空，没有人在看。' }
  const p = d.passes[0].time
  if (t > 7.32) return { title: '到这里就看不到了', text: '再过不到两亿年，太阳胀成红巨星，会把地球吞进去。' }
  if (!torn(d)) return t < p - 0.8 ? { title: '它越来越近', text: '两个星系互相拉着，靠得越近，跑得越快。' } : { title: '它从远处飞过去了', text: '横着跑得快一点，它就擦不到我们，只是在天上变大，再慢慢变小。' }
  if (t < p - 0.1) return { title: '它越来越大', text: '两个星系互相拉着，靠得越近，跑得越快。' }
  if (t < p - 0.012) return { title: '铺满半边天', text: '它没有变亮，只是离得近了，占的地方大了。用肉眼看，会比画面暗很多。' }
  if (t < p + 0.11) return { title: '它正穿过我们', text: '几千亿颗恒星擦身而过，几乎没有一颗相撞。' }
  if (d.merged === null) return { title: '它又走远了', text: '这一次没有撞到一起，但两边都被拉乱了。' }
  const back = (d.passes[1]?.time ?? d.merged) - 0.14
  if (t < back) return { title: '回头，看见整个银河系', text: '太阳被甩到了外面，从这里能看见我们自己的星系。那时太阳到底在哪儿，谁也说不准，这是其中一种可能。' }
  if (t < d.merged + 0.12) return { title: '它掉头又撞回来', text: '两边的气体撞到一起，一下子生出许多新恒星。' }
  return { title: '两个星系成了一个', text: '气体快用光了，几乎不再有新恒星，只剩一大团暖黄的光。' }
}

export function spaceWords(d: Dance, t: number): Words {
  const p = d.passes[0].time
  if (!torn(d)) return t < p ? { title: '两个星系，正在靠近', text: '隔着 250 万光年，每秒拉近一百多公里。' } : { title: '错过去了', text: '横着跑得太快，引力拉不住它。' }
  if (t < p - 0.12) return { title: '两个星系，正在靠近', text: '隔着 250 万光年，每秒拉近一百多公里。' }
  if (t < p + 0.045) return { title: '第一次擦过', text: '恒星没有相撞，可是引力把两边的队形全拉乱了。' }
  if (d.merged === null && d.passes[1] && t > d.passes[1].time - 0.12) return { title: '掉头又撞回来', text: '气体撞在一起，新恒星成批点亮。触须星系现在就在这一步。' }
  if (d.merged === null) return t < p + 0.9 ? { title: '甩出长尾巴', text: '离得近的一边被拉得更狠，星星成串甩出去。' } : { title: '慢慢走远', text: '引力还在拉着它，再过几十亿年，它可能又会回来。' }
  const back = (d.passes[1]?.time ?? d.merged) - 0.1
  if (t < back) return { title: '甩出长尾巴', text: '离得近的一边被拉得更狠，星星成串甩出去。双鼠星系的照片里，就有这样的尾巴。' }
  if (t < d.merged + 0.12) return { title: '掉头又撞回来', text: '气体撞在一起，新恒星成批点亮。触须星系现在就在这一步。' }
  return { title: '合成一个新星系', text: '旋臂没了，剩下一大团老恒星。天文学家连名字都起好了，叫“银河仙女星系”。' }
}

/** The count is the title on the page with a hundred futures. */
export const oddsTitle = (hits: number, english: boolean) => english ? `${hits} of 100 futures collide` : `一百种未来，${hits} 种会撞`
export const oddsWords: Record<Measured | 'free', Words & { tab: string }> = {
  free: { tab: '', title: '', text: '仙女座一边冲过来，一边往旁边挪。挪得慢，就会掉进来；挪得快，就擦过去。拖动下面的滑块试试。' },
  hubble: { tab: '哈勃 2012', title: '', text: '哈勃盯了好几年，量出它每秒只往旁边挪十几公里，差不多是直直冲过来。那时大家都说：一定会撞。' },
  gaia: { tab: '盖亚 2021', title: '', text: '盖亚卫星量出来快得多，误差也大。2025 年，有人把旁边两个小星系也算进去，说撞不撞是一半一半。' },
  slow: { tab: '2026 甲', title: '', text: '2026 年 12 月，盖亚放出新数据。甲组先剔掉混进来的银河系恒星，得到每秒 19 公里：几乎一定撞。' },
  fast: { tab: '2026 乙', title: '', text: '还是这批数据，乙组换一种算法，得到每秒 181 公里：几乎不会撞。谁对，现在还没有定论。' },
}

export const starsWords = {
  real: { title: '恒星会撞吗', text: '两群恒星迎面穿过，间隔是真的。蓝的是我们的，黄的是仙女座的，光点画大了。太阳要是北京的一颗乒乓球，离它最近的恒星在上海。' },
  none: { title: '还是一颗没撞', text: '恒星已经放大了这么多，两群星照样互相穿过去。' },
  few: { title: '总算撞上了', text: '要把恒星放大到这个地步，才偶尔有两颗碰上。' },
  many: { title: '放大到这样才会乱撞', text: '真正的恒星要小几百万倍。所以星系相撞，撞的是引力和气体，不是恒星。' },
}

export type PhotoId = 'andromeda' | 'mice' | 'antennae' | 'fornax'
/** `when` is the moment in our own simulation that looks most like it, counted from a pass or from the end. */
export const photos: { id: PhotoId; tab: string; title: string; text: string; credit: string; url: string; when: (d: Dance) => number }[] = [
  { id: 'andromeda', tab: '还没撞', title: '仙女座星系', text: '它现在的样子，离我们 250 万光年。哈勃望远镜拼了 600 多个画面才拍全。', credit: 'NASA, ESA, B. Williams (University of Washington)', url: 'https://esahubble.org/images/heic2501a/', when: d => d.passes[0].time - 0.5 },
  { id: 'mice', tab: '刚擦过', title: '双鼠星系', text: '两个星系擦过以后，各甩出一条长尾巴，像两只老鼠。离我们 3 亿光年。', credit: 'NASA, H. Ford (JHU), G. Illingworth (UCSC/LO), M. Clampin (STScI), G. Hartig (STScI), the ACS Science Team, and ESA', url: 'https://esahubble.org/images/heic0206h/', when: d => d.passes[0].time + 0.2 },
  { id: 'antennae', tab: '撞到一起', title: '触须星系', text: '两团黄色是老恒星的核心，蓝的是新恒星，粉的是被它们照亮的气体，暗的是尘埃。', credit: 'NASA, ESA, and the Hubble Heritage Team (STScI/AURA)-ESA/Hubble Collaboration. Acknowledgement: B. Whitmore (Space Telescope Science Institute) and James Long (ESA/Hubble)', url: 'https://esahubble.org/images/heic0615a/', when: d => (d.passes[1]?.time ?? 5.6) + 0.05 },
  { id: 'fornax', tab: '合并以后', title: 'NGC 1316', text: '两个气体很多的星系并成了它。旋臂没有了，只留下一些没散干净的尘埃。', credit: 'NASA, ESA, and The Hubble Heritage Team (STScI/AURA)', url: 'https://esahubble.org/images/opo0511a/', when: d => (d.merged ?? 5.8) + 0.5 },
]
