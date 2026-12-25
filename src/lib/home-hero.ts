/** The worlds the home page opens on. The first is the one a visitor sees; the rest are one click away. */
export const HERO_WORLD_IDS = ['tiangong', 'scale-of-everything', 'typhoon-eye', 'black-hole-flyby', 'qingming-scroll'] as const

/** Phones held upright get the tall poster, everything else the wide one. */
export const HERO_TALL_MEDIA = '(max-width: 720px) and (orientation: portrait)'
export const HERO_WIDE_MEDIA = '(min-width: 721px), (orientation: landscape)'

export function heroPoster(id: string, tall = false): string {
  return tall ? `/assets/posters/mobile/${id}.webp` : `/assets/posters/${id}.webp`
}

/** The big picture of a shelf: 1080 pixels wide, a quarter of the weight of the full poster. */
export function shelfPoster(id: string): string {
  return `/assets/posters/card/${id}.webp`
}

/** Short names for the opening screen, where a full question would crowd the picture. */
export const heroNames: Readonly<Record<(typeof HERO_WORLD_IDS)[number], { zh: string; en: string }>> = {
  tiangong: { zh: '中国空间站', en: 'Tiangong Space Station' },
  'black-hole-flyby': { zh: '看清一个黑洞', en: 'A black hole, in focus' },
  'typhoon-eye': { zh: '飞进台风眼', en: 'Into a typhoon’s eye' },
  'scale-of-everything': { zh: '从原子到宇宙', en: 'From atom to universe' },
  'qingming-scroll': { zh: '走进清明上河图', en: 'Inside the Qingming Scroll' },
}
