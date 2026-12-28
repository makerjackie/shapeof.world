import { heroPicks } from '~/data/home-curation'
import { worldArtifactManifest } from '~/data/world-artifacts'
import { safeSessionStorage } from '~/lib/storage'

// A same-origin language redirect can replace the router's state on the
// static mirror. The browser's entry key survives that replacement.
export function homeEntry(routerKey?: string): string | undefined {
  const browser = window as Window & { navigation?: { currentEntry?: { key?: string } } }
  return browser.navigation?.currentEntry?.key ?? routerKey ?? window.history.state?.__TSR_key
}

// Back should find the last card, while a fresh visit to the very same URL
// should start at the top. Keep one bounded record per page in this tab.
export function saveHomePosition(key: string, view = '') {
  const entry = homeEntry()
  if (entry) safeSessionStorage.set(key, `${entry}:${view}:${window.scrollY}`)
}

export function restoreHomePosition(key: string, view = '') {
  const entry = homeEntry()
  const saved = safeSessionStorage.get(key)
  const scope = `${entry}:${view}:`
  if (!entry || !saved?.startsWith(scope)) return
  const top = Number(saved.slice(scope.length))
  if (!Number.isFinite(top)) return
  const frame = requestAnimationFrame(() => {
    if (homeEntry() !== entry || safeSessionStorage.get(key) !== saved) return
    safeSessionStorage.remove(key)
    window.scrollTo({ top, behavior: 'instant' })
  })
  return () => cancelAnimationFrame(frame)
}

/** The route and the hero must preload and display the same cover. */
export const HERO_WORLD_IDS: readonly string[] = worldArtifactManifest.heroWorldIds
export const heroWorlds = heroPicks.filter((pick) => HERO_WORLD_IDS.includes(pick.id))

/** Phones and tablets held upright get the tall poster, everything else the wide one. */
export const HERO_TALL_MEDIA = '(max-width: 1024px) and (orientation: portrait)'
export const HERO_WIDE_MEDIA = '(min-width: 1025px), (orientation: landscape)'
/** Further down the page a tablet still has a wide picture. */
export const SPREAD_TALL_MEDIA = '(max-width: 720px) and (orientation: portrait)'

export function heroPoster(id: string | undefined, tall = false): string | undefined {
  if (!id) return undefined
  return tall ? `/assets/posters/mobile/${id}.webp` : `/assets/posters/${id}.webp`
}

/** The smaller pictures further down the page, see `homePicks`. */
export function pickPoster(id: string): string {
  return `/assets/posters/card/${id}.webp`
}
