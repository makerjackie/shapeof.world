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
    text: '它约有 430 万个太阳重。橙线仍比蓝线长，恒星在视界外就会被拉散。继续增加黑洞的质量。',
  }
  if (Math.abs(Math.log10(suns / M87)) < .003) return {
    title: 'M87* 能整颗吞下太阳吗？',
    text: '这个黑洞约有 65 亿个太阳重。太阳可能完整地越过视界。跨过这道边界后，它发出的光就无法再传到外面。',
  }
  if (suns < 1.6e6) return {
    title: '黑影很小，潮汐却很强',
    text: '两条线用同一把尺子。恒星离视界还很远，两端的气体就已经被拉走了。',
  }
  if (suns < EVEN) return {
    title: '黑洞越重，视界越大',
    text: '黑洞质量变成 8 倍，视界半径也会变成 8 倍，撕裂半径只增至 2 倍。蓝线正在追上橙线。',
  }
  return {
    title: '撕裂半径落入视界',
    text: '按这个简化估算，太阳还来不及被撕开就可能越过视界。黑洞自转、恒星结构和轨道都会影响结果。',
  }
}

export function explanation(cue: Cue, mass: number) {
  switch (cue) {
    case 'intro': return '抓住这颗星，往黑洞那边拖。'
    case 'safe': return '距离远时，恒星两侧受到的引力相差很小。恒星自身的引力足以留住表面的气体。'
    case 'spill': return '与星心相比，靠近黑洞的一侧受到的引力更强，远侧更弱。从星心看，气体正往相反的方向流走。'
    case 'edge': return '这颗恒星与太阳一样大。模型估算，距黑洞中心约 1.13 亿公里时，它会被撕开。再拖近一点试试。'
    case 'stretch': return mass > .55
      ? '近侧气体进入更小的轨道，跑到前面。远侧的气体转得慢，落在后面。'
      : '内外两股气流越拉越长，星心也被拉散了。真实的结果还取决于擦过黑洞时靠得有多近。'
    case 'ring': return '碎片绕回时，气流可能相撞、升温，逐渐形成一个发光的盘。这里将漫长的过程压缩成几秒。'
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
