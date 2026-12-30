type Copy = { zh: string; en: string }

/**
 * The opening screen. The words sit on `tint`, a shade taken from the picture
 * itself, so a blue sky stays blue instead of fading to black.
 */
export type HeroPick = {
  id: string
  name: Copy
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
    id: 'moon-voyage', name: { zh: '去月球', en: 'Moon' }, tint: '#0b3463', tallY: '25%',
    line: { zh: '起飞时将近三千吨，最后回来的不到五吨。', en: 'Nearly 3,000 tonnes left the pad. Less than five came back.' },
  },
  {
    id: 'black-hole-flyby', name: { zh: '黑洞', en: 'Black hole' }, tint: '#050608',
    line: { zh: '头顶那道光，其实来自黑洞背后。', en: 'That arch of light on top is really coming from behind.' },
    credit: {
      zh: '银河 ESO/S. Brunier、ESO/S. Guisard，CC BY 4.0，有改动',
      en: 'ESO/S. Brunier, ESO/S. Guisard, CC BY 4.0, modified',
    },
  },
  {
    id: 'typhoon-eye', name: { zh: '台风眼', en: 'Typhoon' }, tint: '#0c1c36', veil: .94, tallY: '47%',
    line: { zh: '穿过最狂的风，抬头却是蓝天。', en: 'Cross the wildest wind, look up, and the sky is blue.' },
  },
  {
    id: 'bianzhong', name: { zh: '编钟', en: 'Bells' }, tint: '#180c08', shift: '5%', tallY: '62%',
    line: { zh: '敲正中，再往旁边挪一挪。', en: 'Strike the centre, then try the side.' },
  },
  {
    id: 'watch-movement', name: { zh: '机芯', en: 'Watch' }, tint: '#141f33', shift: '7%', tallY: '57%',
    line: { zh: '没有电池，也没有芯片，它靠什么走？', en: 'No battery, no chip. So what keeps it going?' },
  },
]

export function availableHeroIds(isReady: (id: string) => boolean) {
  return heroPicks.map(({ id }) => id).filter(isReady)
}
