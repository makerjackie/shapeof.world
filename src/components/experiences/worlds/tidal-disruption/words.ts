/** What the page says. Every sentence here has its English in experience-en-overrides/tidal-disruption.json. */
import type { Phase } from './flight'
import { EVEN } from './orbit'

export type Words = { title: string; text: string }

/** By the share of the star that still holds together, and how near the hole is. */
export function tearWords(mass: number, far: number): Words {
  if (mass <= 0.02) return { title: '碎了', text: '一半被甩向太空，再也不回来。另一半被抓住，绕着黑洞转成一张发光的盘。' }
  if (mass < 0.55) return { title: '它拉不住自己了', text: '近的一面被拉得最狠，远的一面落在后面。两头一扯，星就成了一条河。' }
  if (mass < 0.97) return far > 2.5 ? { title: '拖走，剩下的缩回去', text: '黑洞不是吸尘器。离远一点，星还是一颗星，只是少了一层皮。' } : { title: '皮先被扯下来', text: '星自己的重力，也在拼命往回拉。再近一点，它就输了。' }
  return { title: '星被拉长了', text: '黑洞拉近的一面，比拉远的一面更用力。这个差别叫潮汐，月亮就是这样拉起海水的。' }
}

/** The thrown Sun. share: how much of it comes off in the end; after: units of time since the closest point. */
export function throwWords(phase: Phase, share: number, mass: number, curve: number, falls: boolean): Words {
  if (phase === 'aim') return { title: '扔一颗太阳过去', text: '拖动太阳，选它擦过黑洞多近，松手就扔。虚线圈是撕裂线，进得越深，碎得越彻底。' }
  if (phase === 'gone' || (phase === 'fly' && falls && mass < 0.97)) return { title: '一头扎进去了', text: '瞄得太正。离得这么近，连碎片都逃不掉，外面几乎什么也没剩下。' }
  if (phase === 'away') return { title: '没事，走了', text: '黑洞不是吸尘器。离得够远，星只是拐个弯，接着赶路。' }
  if (phase === 'glow') return curve < 20 ? { title: '第一批碎片回来，亮了', text: '回来的碎片撞在一起，转成盘，烧得滚烫。那条曲线，是真的看到过的一次。' } : { title: '慢慢暗下去', text: '回来的碎片一天比一天少，盘也一天比一天暗。几个月后，黑洞又看不见了。' }
  if (phase === 'spread') return share > 0.97 ? { title: '一半飞走，一半回来', text: '外侧的碎片快了一点，再也不回来。里侧的慢了一点，被黑洞抓住，正在掉头。' } : { title: '掉了一层皮', text: '星还在，只是瘦了，继续赶路。掉下来的那些，一半飞走，一半会回来。' }
  if (mass < 0.97) return share > 0.97 ? { title: '撕开了', text: '近的一面被拉得更狠，远的一面跟不上。一个多小时，太阳就成了一条线。' } : { title: '外层保不住了', text: '进了撕裂线，但进得不深。外面几层被扯走，里面还抱得住。' }
  return { title: '它自己掉过去', text: '黑洞没有去吸它。星只是往下掉，越掉越快。' }
}

export const MILKY = 4.3e6, M87 = 6.5e9
export function heavyWords(suns: number): Words {
  if (Math.abs(Math.log10(suns / MILKY)) < 0.04) return { title: '银河系中心这颗，撕得动', text: '它有约 430 万个太阳重。太阳要是掉过去，会在黑洞外面碎掉，亮上好几个月。' }
  if (Math.abs(Math.log10(suns / M87)) < 0.04) return { title: 'M87 中心这颗，一口吞下', text: '它有约 65 亿个太阳重。太阳完完整整掉进去，外面几乎看不出动静。' }
  if (suns < 1.6e6) return { title: '小个子，撕得最狠', text: '撕裂线远在黑洞外面。太阳还没到洞口，早就散了。' }
  if (suns < EVEN) return { title: '黑洞越大，越温柔', text: '黑洞变大，比撕裂线变远快得多。洞越大，洞口的拉扯反而越轻。' }
  return { title: '撕裂线掉进洞里了', text: '太阳还没碎，就先过了回不来的那条线。整颗吞下，外面什么也看不见。' }
}

export type Note = { title: string; text: string; source: string; url: string }
export const notes: Note[] = [
  { title: '真的看到过吗？', text: '看到过，已经有几十次。最仔细的一次是 2019 年的 AT2019qiz，离我们约 2.15 亿光年。一颗和太阳差不多重的星，被约一百万个太阳重的黑洞撕开。它用了约 30 天亮到最亮，相当于 94 亿个太阳一起发光，然后几个月里暗了下去。', source: 'Nicholl 等，《皇家天文学会月报》，2020', url: 'https://doi.org/10.1093/mnras/staa2824' },
  { title: '为什么是一半一半？', text: '撕开的那一刻，碎片几乎一样快。离黑洞近的那半，能量少一点点，飞不出去，会沿着很长的圈绕回来。远的那半多一点点，刚好够逃走。对一百万个太阳重的黑洞，最早的一批大约 41 天后回来。', source: 'Rees，《自然》，1988', url: 'https://doi.org/10.1038/333523a0' },
  { title: '为什么越大越温柔？', text: '撕碎一颗星，靠的不是拉力大，是两头拉力差得多。黑洞越大，洞口离中心越远，一颗星的宽度就越不算什么。不转的黑洞，到约 1 亿个太阳重就撕不动太阳了。转得很快的，能撑到约 7 亿。', source: 'Kesden，《物理评论 D》，2012', url: 'https://doi.org/10.1103/PhysRevD.85.024037' },
]
