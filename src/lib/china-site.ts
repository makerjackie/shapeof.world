import { useSyncExternalStore } from 'react'

/**
 * The same site on servers inside mainland China, for visitors whose line to
 * shapeof.world is slow. Its pages are finished copies made at each release;
 * everything else is passed on to shapeof.world. The host that serves the files
 * (`sow-assets`) shows the same pages. Overview: WORLDS.md.
 */
export const CHINA_SITE_HOST = 'world.01mvp.cn'

/** Registration of 01mvp.cn, which a site served from mainland China has to show. */
export const CHINA_SITE_ICP = '粤ICP备2026039922号-2'

export function isChinaSite(hostname: string): boolean {
  return hostname.endsWith('.01mvp.cn')
}

type Navigating = {
  navigate: (options: any) => Promise<void>
  buildLocation: (options: any) => { publicHref: string }
}

/**
 * Every page of the copy is a finished file, but the data a page fetches when it
 * is opened from another one still lives abroad. So links open the file; only a
 * change within the same page (a filter, a search) stays in the running app.
 */
export function openPagesAsFiles(router: Navigating, currentPath: () => string) {
  const navigate = router.navigate
  router.navigate = (options) => {
    const path = router.buildLocation(options).publicHref.split(/[?#]/)[0]
    return navigate(path === currentPath() ? options : { ...options, reloadDocument: true })
  }
}

const never = () => () => undefined

/** False while the page starts, so that a copy opens exactly like the page it was made from. */
export function useChinaSite(): boolean {
  return useSyncExternalStore(never, () => isChinaSite(window.location.hostname), () => false)
}
