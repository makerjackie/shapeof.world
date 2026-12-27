import { classicPicks } from '~/data/home-curation'
import { worldArtifactManifest } from '~/data/world-artifacts'
import { worldThumbnail } from '~/lib/posters'

/** The route and the hero must preload and display the same cover. */
export const HERO_WORLD_IDS: readonly string[] = worldArtifactManifest.heroWorldIds ?? classicPicks

/** Phones held upright get the tall poster, everything else the wide one. */
export const HERO_TALL_MEDIA = '(max-width: 720px) and (orientation: portrait)'
export const HERO_WIDE_MEDIA = '(min-width: 721px), (orientation: landscape)'

export function heroPoster(id: string | undefined, tall = false): string | undefined {
  if (!id) return undefined
  if (id === HERO_WORLD_IDS[0] && worldArtifactManifest.heroFallback) {
    return worldArtifactManifest.heroFallback === 'thumbnail' ? worldThumbnail({ id }) : undefined
  }
  return tall ? `/assets/posters/mobile/${id}.webp` : `/assets/posters/${id}.webp`
}

/** The big picture of a shelf: 1080 pixels wide, a quarter of the weight of the full poster. */
export function shelfPoster(id: string): string {
  return `/assets/posters/card/${id}.webp`
}

/** Short names for the opening screen, where a full question would crowd the picture. */
export const heroNames: Readonly<Record<string, { zh: string; en: string }>> = {
  'city-cutaway': { zh: '雨水口清了，为什么还积水？', en: 'The drain is clear. Why is the street still flooded?' },
  supermarket: { zh: '货架上的牛奶，够卖到晚上吗？', en: 'Will the milk last until closing?' },
  tiangong: { zh: '中国空间站', en: 'Tiangong Space Station' },
  'black-hole-flyby': { zh: '看清一个黑洞', en: 'A black hole, in focus' },
  eclipses: { zh: '站进月亮的影子里', en: 'Inside the Moon’s shadow' },
  'scale-of-everything': { zh: '从原子到宇宙', en: 'From atom to universe' },
  'watch-movement': { zh: '拆开一块机械表', en: 'Inside a mechanical watch' },
}
