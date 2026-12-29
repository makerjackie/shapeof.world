import { EVEN } from './orbit'
import { room } from './tide'
import type { Cue } from './course'

/** Mass estimates in solar units from GRAVITY (2022) and EHT (2019). */
export const MILKY = 4.297e6, M87 = 6.5e9
/** An idealised Sun filling its Roche lobe on a circular orbit (Eggleton 1983). */
export const SPILL = 1 / room(1, MILKY)
export type Words = { title: string; text: string }

export function heavyWords(suns: number): Words {
  if (Math.abs(Math.log10(suns / MILKY)) < .003) return {
    title: '银河系中心的黑洞',
    text: '它约有 430 万个太阳重。太阳要是掉过去，在外面就先被扯碎了。把黑洞再加重些，看看会怎样。',
  }
  if (Math.abs(Math.log10(suns / M87)) < .003) return {
    title: 'M87 能整颗吞下太阳',
    text: 'M87 星系中心的黑洞约有 65 亿个太阳重。太阳还没被扯碎，就已经越过它的边缘。进去以后，连光也出不来。',
  }
  if (suns < 1.6e6) return {
    title: '小黑洞，也能扯碎一颗星',
    text: '蓝线从黑洞中心量到它的边缘，橙线量到太阳会被扯碎的地方，用的是同一把尺子。太阳离边缘还远得很，就已经碎了。',
  }
  if (suns < EVEN) return {
    title: '蓝线正在追上橙线',
    text: '黑洞重 8 倍，边缘就远 8 倍，扯碎太阳的地方却只远 2 倍。再加重下去，边缘会追上来。',
  }
  return {
    title: '还没扯碎，就掉进去了',
    text: '现在蓝线更长。太阳先越过黑洞的边缘，外面就看不到它被扯碎了。这是简化的估算，黑洞自转会让结果有些出入。',
  }
}

export function explanation(cue: Cue, mass: number) {
  switch (cue) {
    case 'intro': return '抓住这颗星，往黑洞那边拖。'
    case 'safe': return '离得远，星的两头受到的拉力差不多大。它靠自己的引力，还抓得住身上的气体。'
    case 'spill': return '靠近黑洞的一头被拉得更狠，另一头轻一些。相差太多，星就抓不住气体，两头各流走一股。'
    case 'edge': return '这颗星和太阳一样大。离黑洞中心大约 1.13 亿公里，它就撑不住了。再拖近一点试试。'
    case 'stretch': return mass > .55
      ? '靠里的气体绕小圈，跑到前面。靠外的绕大圈，落在后面。一颗星就这样越拉越长。'
      : '里外两股气体越拉越长，星心也散了。真的星会散成什么样，还要看它擦过黑洞时靠得多近。'
    case 'ring': return '碎片绕回来，前后撞在一起，越撞越烫，慢慢绕成一个发光的盘。这个过程很长，这里只放几秒。'
    case 'peak': return '2019 年，天文学家在另一个星系看见类似的闪光。约一个月后，炽热的气体亮到相当于 94 亿个太阳。'
    case 'fade': return '从最高点沿曲线往右拖。最亮的时刻过去两个月后，这团气体还剩几成亮度？'
    default: return ''
  }
}

export type Note = { title: string; text: string; source: string; url: string }
export const notes: Note[] = [
  {
    title: '望远镜真的看到过吗？',
    text: 'AT2019qiz 距我们约 2.15 亿光年，黑洞约有一百万个太阳重。曲线用论文拟合的上升和衰减斜率绘制，以最亮的一天为第 0 天。这是另一个星系的观测实例，用来和前面的银河系模型对照。',
    source: 'Nicholl 等，2020', url: 'https://doi.org/10.1093/mnras/staa2824',
  },
  {
    title: '恒星会这样慢慢靠近吗？',
    text: '有这种可能。这里选的是近圆轨道，气体可以提前溢出。多数被发现的事件中，恒星从远处掠过黑洞，一次近距离相遇就可能被撕开。',
    source: 'Linial 和 Quataert，2024', url: 'https://arxiv.org/abs/2407.00149',
  },
  {
    title: '有些碎片还能逃走吗？',
    text: '恒星从远处沿近抛物线轨道飞来，完全解体后，可能有约一半的碎片逃走，另一半沿长轨道返回。对一百万个太阳重的黑洞，最早一批大约 41 天后回来。',
    source: 'Gezari，2021', url: 'https://arxiv.org/abs/2104.14580',
  },
  {
    title: '黑洞越大，潮汐越弱？',
    text: '在各自视界附近比较，黑洞越重，恒星两端的引力差越小。线段比较撕裂半径与不自转黑洞的视界半径。画面把恒星放在稳定轨道上，最近到视界半径的 3 倍。真实的黑洞自转也会改变结果。',
    source: 'Kesden，2012', url: 'https://doi.org/10.1103/PhysRevD.85.024037',
  },
]
