import { heroPicks } from '~/data/home-curation'
import { worldArtifactManifest } from '~/data/world-artifacts'
import { safeSessionStorage } from '~/lib/storage'

export const HOME_RETURN_KEY = 'oneworld.home.return.v1'

// A same-origin language redirect can replace the router's state on the
// static mirror. The browser's entry key survives that replacement.
function homeEntry(): string | undefined {
  const browser = window as Window & { navigation?: { currentEntry?: { key?: string } } }
  return browser.navigation?.currentEntry?.key ?? window.history.state?.__TSR_key
}

// Back should find the last card, while a fresh visit to the very same URL
// should start at the top. Keep one bounded record per page in this tab.
export function saveHomePosition(key: string, view = '', target?: HTMLElement) {
  const entry = homeEntry()
  if (!entry) return
  const rail = document.getElementById('home-arrivals')
  // A keyboard return should continue at the same link. A pointer return should
  // not create a focus ring or a preview. Scope repeated worlds to their shelf.
  const section = target?.matches(':focus-visible') ? target.closest('section[id]') : null
  const item = section ? Array.from(section.querySelectorAll('a, button')).findIndex((el) => el === target) : -1
  const cover = document.getElementById('home-cover')?.dataset.world
  safeSessionStorage.set(key, `${entry}:${view}:${[window.scrollY, rail?.scrollLeft, section?.id, item, cover].join(',')}`)
}

function readPosition(key: string, view: string) {
  const entry = homeEntry()
  const saved = safeSessionStorage.get(key)
  const scope = `${entry}:${view}:`
  if (!entry || !saved?.startsWith(scope)) return
  const [y, x, section, item, cover] = saved.slice(scope.length).split(',')
  return { entry, saved, y, x, section, item, cover }
}

// A fresh load can reuse a history key. Restore the cover only together with
// an unconsumed return position, before the next frame restores the scroll.
export function returningCoverId() {
  return readPosition(HOME_RETURN_KEY, '')?.cover
}

export function restoreHomePosition(key: string, view = '') {
  const position = readPosition(key, view)
  if (!position) return
  const { entry, saved, y, x, section, item } = position
  const top = Number(y)
  if (!Number.isFinite(top)) return
  const frame = requestAnimationFrame(() => {
    if (homeEntry() !== entry || safeSessionStorage.get(key) !== saved) return
    safeSessionStorage.remove(key)
    const rail = document.getElementById('home-arrivals')
    if (rail && x) rail.scrollLeft = Number(x)
    window.scrollTo({ top, behavior: 'instant' })
    if (section && document.activeElement === document.body) {
      document.getElementById(section)?.querySelectorAll<HTMLElement>('a, button')[Number(item)]?.focus({ preventScroll: true })
    }
  })
  return () => cancelAnimationFrame(frame)
}

/** The route and the hero must preload and display the same cover. */
export const HERO_WORLD_IDS: readonly string[] = worldArtifactManifest.heroWorldIds
export const heroWorlds = heroPicks.filter((pick) => HERO_WORLD_IDS.includes(pick.id))

/** Phones and tablets held upright get the tall poster, everything else the wide one. */
export const HERO_TALL_MEDIA = '(max-width: 1024px) and (orientation: portrait)'
export const HERO_WIDE_MEDIA = '(min-width: 1025px), (orientation: landscape)'
export function heroPoster(id: string | undefined, tall = false): string | undefined {
  if (!id) return undefined
  return tall ? `/assets/posters/mobile/${id}.webp` : `/assets/posters/${id}.webp`
}

/** The 1080px picture for the lead on a shelf. */
export function shelfPoster(id: string): string {
  return `/assets/posters/card/${id}.webp`
}
