/** The home page opens on the first world, full width. The others are the small doors under the title. */
export const HERO_WORLD_IDS = ['tiangong', 'black-hole-flyby', 'frontscope', 'flybody'] as const

/** Phones held upright get the tall poster, everything else the wide one. */
export const HERO_TALL_MEDIA = '(max-width: 720px) and (orientation: portrait)'
export const HERO_WIDE_MEDIA = '(min-width: 721px), (orientation: landscape)'

export function heroPoster(id: string, tall = false): string {
  return tall ? `/assets/posters/mobile/${id}.webp` : `/assets/posters/${id}.webp`
}
