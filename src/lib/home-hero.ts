/** The worlds the home page opens on. The first is the one a visitor sees; the rest are one click away. */
export const HERO_WORLD_IDS = ['tiangong', 'black-hole-flyby', 'watch-movement', 'frontscope', 'starry-night'] as const

/** Phones held upright get the tall poster, everything else the wide one. */
export const HERO_TALL_MEDIA = '(max-width: 720px) and (orientation: portrait)'
export const HERO_WIDE_MEDIA = '(min-width: 721px), (orientation: landscape)'

export function heroPoster(id: string, tall = false): string {
  return tall ? `/assets/posters/mobile/${id}.webp` : `/assets/posters/${id}.webp`
}

/** Short names for the opening screen, where a full question would crowd the picture. */
export const heroNames: Readonly<Record<(typeof HERO_WORLD_IDS)[number], { zh: string; en: string }>> = {
  tiangong: { zh: '中国空间站', en: 'Tiangong Space Station' },
  'black-hole-flyby': { zh: '掠过黑洞', en: 'Past a black hole' },
  'watch-movement': { zh: '时间的机芯', en: 'The machinery of time' },
  frontscope: { zh: '云从哪里来', en: 'Where weather begins' },
  'starry-night': { zh: '走进《星月夜》', en: 'Into The Starry Night' },
}
