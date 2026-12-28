import { useEffect, type RefObject } from 'react'

/** Tells the style sheet where the words at the top end, as --words, so that nothing below ever runs into them. */
export function useWordsEnd(root: RefObject<HTMLElement | null>, step: string) {
  useEffect(() => {
    const host = root.current, title = host?.querySelector<HTMLElement>('.wk-title')
    if (!host || !title) return
    const measure = () => host.style.setProperty('--words', title.offsetTop + title.offsetHeight + 'px')
    measure()
    const size = new ResizeObserver(measure)
    size.observe(title); size.observe(host)
    return () => size.disconnect()
  }, [root, step])
}
