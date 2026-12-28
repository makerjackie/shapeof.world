import { useEffect, useRef } from 'react'

export function usePanel(panel: string | null) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!panel) return
    const origin = document.activeElement
    const box = ref.current?.querySelector<HTMLElement>('.wk-card')
    const body = box?.querySelector<HTMLElement>('.wk-card-body')
    body?.scrollTo(0, 0)
    const close = box?.querySelector<HTMLButtonElement>('.wk-card-head button')
    if (origin instanceof HTMLElement && origin.matches(':focus-visible')) close?.focus({ preventScroll:true })
    // Overlay scrollbars disappear on touch screens. Indicate the position
    // even before the user discovers that the card can be scrolled.
    const signal = () => {
      if (!body || !box) return
      const { clientHeight: h, scrollHeight: all, scrollTop: top } = body
      const active = all > h + 1 && body.clientWidth === body.offsetWidth
      box.toggleAttribute('data-scroll', active)
      if (!active) return
      const length = Math.max(14, h * h / all)
      const y = Math.min(1, Math.max(0, top / (all - h))) * (h - length)
      box.style.setProperty('--bl-offset', body.offsetTop + y + 'px')
      box.style.setProperty('--bl-grip', length + 'px')
    }
    const observer = new ResizeObserver(signal)
    if (body) {
      observer.observe(body)
      body.addEventListener('scroll', signal, { passive:true })
      body.addEventListener('toggle', signal, true)
      signal()
    }
    return () => {
      observer.disconnect()
      body?.removeEventListener('scroll', signal)
      body?.removeEventListener('toggle', signal, true)
      if (origin instanceof HTMLElement && origin.isConnected && box?.contains(document.activeElement)) origin.focus({ preventScroll:true })
    }
  }, [panel])
  return ref
}
