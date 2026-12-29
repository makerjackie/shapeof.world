import { BEFORE, tearRadius } from './orbit'
import { MILKY, M87, SPILL } from './words'
import type { Phase } from './theatre'

export const CUES = ['intro', 'safe', 'spill', 'edge', 'stretch', 'ring', 'peak', 'fade', 'pass', 'small', 'milky', 'even', 'm87'] as const
export type Cue = (typeof CUES)[number]
export type Chapter = 'tide' | 'light' | 'pass' | 'mass'

export const RIM = tearRadius(MILKY)
export const DISTANCES = { safe: 431, spill: 238, edge: 166 }
export const DAYS = { peak: -BEFORE, fade: 73 }
export const WEIGHTS = { small: 1e4, milky: MILKY, even: 1.15e8, m87: M87 }
export const TITLES: Record<Cue, string> = {
  intro: '黑洞怎么撕碎一颗星？',
  safe: '离得远，星还是圆的',
  spill: '两头的气体被拉走了',
  edge: '再靠近一点，会发生什么？',
  stretch: '一颗星，拉成两条长带',
  ring: '碎片绕成一圈',
  peak: '气体亮起来了',
  fade: '两个月后，还剩多亮？',
  pass: '只是路过，也会被撕碎吗？',
  small: '一万个太阳重',
  milky: '银河系中心',
  even: '两条线一样长了',
  m87: 'M87 的中心黑洞',
}

export function chapterFor(cue: Cue): Chapter {
  if (cue === 'pass') return 'pass'
  if (cue in WEIGHTS) return 'mass'
  return cue === 'ring' || cue in DAYS ? 'light' : 'tide'
}

export function orbitCue(distance: number): Cue {
  if (distance > SPILL) return 'safe'
  if (distance <= RIM * 1.08) return 'edge'
  return 'spill'
}

export function massCue(suns: number): keyof typeof WEIGHTS {
  const ids = Object.keys(WEIGHTS) as (keyof typeof WEIGHTS)[]
  return ids.reduce((best, id) => Math.abs(Math.log(WEIGHTS[id] / suns)) < Math.abs(Math.log(WEIGHTS[best] / suns)) ? id : best)
}

/** On unassisted playback the navigation follows the stellar core and then the observed time. */
export function follow(phase: Phase, day: number): Cue | undefined {
  switch (phase) {
    case 'tear': return 'stretch'
    case 'ring': return 'ring'
    case 'glow': return day < 25 ? 'peak' : 'fade'
  }
}
