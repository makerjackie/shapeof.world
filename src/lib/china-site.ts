import { useSyncExternalStore } from 'react'

/**
 * The same site on servers inside mainland China, for visitors whose line to
 * shapeof.world is slow. Its pages are finished copies made at each release;
 * everything else is passed on to shapeof.world. Overview: WORLDS.md.
 */
export const CHINA_SITE_HOST = 'world.01mvp.cn'

/** Registration of 01mvp.cn, which a site served from mainland China has to show. */
export const CHINA_SITE_ICP = '粤ICP备2026039922号-2'

export function isChinaSite(hostname: string): boolean {
  return hostname === CHINA_SITE_HOST
}

const never = () => () => undefined

/** False while the page starts, so that a copy opens exactly like the page it was made from. */
export function useChinaSite(): boolean {
  return useSyncExternalStore(never, () => isChinaSite(window.location.hostname), () => false)
}
