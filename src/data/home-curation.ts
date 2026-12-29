type Copy = { zh: string; en: string }

/**
 * The opening screen. The words sit on `tint`, a shade taken from the picture
 * itself, so a blue sky stays blue instead of fading to black.
 */
export type HeroPick = {
  id: string
  line: Copy
  tint: string
  /** How strongly the tint covers the picture behind the words. Bright clouds need more of it. */
  veil?: number
  /** Moves the wide picture aside when its subject would sit under the title. */
  shift?: string
  /** The part of the tall picture a short phone keeps. */
  tallY?: string
  /** A credit the licence asks for, shown where a small screen crops or covers the one printed in the picture. */
  credit?: Copy
}

export const heroPicks: readonly HeroPick[] = [
  {
    id: 'moon-voyage', tint: '#0b3463', tallY: '0%',
    line: { zh: '起飞时将近三千吨，最后回来的不到五吨。', en: 'Nearly 3,000 tonnes left the pad. Less than five came back.' },
  },
  {
    id: 'black-hole-flyby', tint: '#050608',
    line: { zh: '头顶那道光，其实来自黑洞背后。', en: 'That arch of light on top is really coming from behind.' },
    credit: {
      zh: '银河 ESO/S. Brunier、ESO/S. Guisard，CC BY 4.0，有改动',
      en: 'ESO/S. Brunier, ESO/S. Guisard, CC BY 4.0, modified',
    },
  },
  {
    id: 'typhoon-eye', tint: '#0c1c36', veil: .94,
    line: { zh: '穿过最狂的风，抬头却是蓝天。', en: 'Cross the wildest wind, look up, and the sky is blue.' },
  },
  {
    id: 'heartbeat', tint: '#000', shift: '15%',
    line: { zh: '每一跳，电都比肌肉先到一步。', en: 'In every beat, the spark gets there before the squeeze.' },
  },
  {
    id: 'watch-movement', tint: '#141f33', shift: '7%',
    line: { zh: '没有电池，也没有芯片，它靠什么走？', en: 'No battery, no chip. So what keeps it going?' },
  },
]

/**
 * The editor's picks, in reading order. `shape` chooses the picture: `full` is
 * the big poster itself. The others are cut from it, or from the phone poster
 * for `tall`, by `ONEWORLD_POSTER_KIND=card pnpm posters:thumb`.
 */
export type HomePick = {
  id: string
  shape: 'full' | 'wide' | 'square' | 'tall'
  /** Replaces the catalogue's introduction when that one is too long or too flat here. */
  line?: Copy
}

export type HomeSpread = {
  kind: 'full' | 'pair' | 'strip'
  /** Printed on paper instead of night. */
  paper?: true
  /** Where a full picture leaves room for the words. The bottom, unless its subject is there. */
  words?: 'top'
  tint?: string
  tallY?: string
  picks: readonly HomePick[]
}

export const homeSpreads: readonly HomeSpread[] = [
  { kind: 'full', tint: '#160807', tallY: '92%', picks: [{ id: 'eye', shape: 'full' }] },
  { kind: 'pair', picks: [{ id: 'phone-elements', shape: 'square' }, { id: 'sewing-machine', shape: 'wide' }] },
  { kind: 'full', tint: '#04151d', picks: [{ id: 'deep-dive', shape: 'full' }] },
  { kind: 'pair', picks: [{ id: 'bianzhong', shape: 'square' }, { id: 'webb-telescope', shape: 'wide' }] },
  { kind: 'full', tint: '#06231a', picks: [{ id: 'scale-of-everything', shape: 'full' }] },
  { kind: 'full', paper: true, words: 'top', picks: [{ id: 'qingming-scroll', shape: 'full' }] },
  {
    kind: 'pair', paper: true, picks: [
      {
        id: 'fourier', shape: 'wide',
        line: {
          zh: '200 个黄铜轮子接在一起转，就画出了《瑞鹤图》里的一只鹤。',
          en: 'Two hundred brass wheels, pinned edge to edge, draw a crane from a 900-year-old painting.',
        },
      },
      {
        id: 'periodic-table', shape: 'tall',
        line: {
          zh: '铋的表面有一道彩虹，氖一通电就发红光。118 种，随便点开一个。',
          en: 'Bismuth wears a rainbow. Neon glows red when you switch it on. Open any of the 118.',
        },
      },
    ],
  },
  { kind: 'full', tint: '#030407', picks: [{ id: 'night-sky', shape: 'full' }] },
  {
    kind: 'strip', picks: [
      {
        id: 'eclipses', shape: 'tall',
        line: { zh: '大白天，几秒钟就黑了。跟着影子跑一趟。', en: 'Broad day turns dark in seconds. Chase the shadow.' },
      },
      { id: 'volcano', shape: 'tall' },
      { id: 'dougong', shape: 'tall' },
      { id: 'llm-inside', shape: 'tall' },
    ],
  },
]

export const homePicks: readonly HomePick[] = homeSpreads.flatMap((spread) => spread.picks)

/** Both lists are chosen by hand. A work that leaves the site, or loses its posters, leaves this page too. */
export function curateHome(isReady: (id: string) => boolean) {
  const ready = (picks: readonly { id: string }[]) => picks.map(({ id }) => id).filter(isReady)
  return { hero: ready(heroPicks), picks: ready(homePicks) }
}
