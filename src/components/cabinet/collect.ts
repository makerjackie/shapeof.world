import { useEffect, useState } from 'react'
import { haptic } from '~/lib/app-bridge'
import { localDay, type Piece } from '~/lib/cabinet'
import { keep, sendToShelf } from '~/lib/cabinet-storage'
import { safeSessionStorage } from '~/lib/storage'
import { worldPrefersReducedMotion } from '~/lib/world-motion'
import { placeNote } from './clearance'
import './collect.css'

type Snow = { sky: string; thickness: ArrayLike<number>; wide: number }
type Gift =
  | { id: Exclude<Piece, 'snowflake' | 'lock'> }
  | { id: 'snowflake'; crystal: Snow }
  | { id: 'lock'; onKey: () => boolean }

function showNote(id: Piece, signal: AbortSignal) {
  const key = 'sow.cabinet.told'
  if (signal.aborted || safeSessionStorage.get(key)) return
  const zh = document.documentElement.lang.startsWith('zh')
  const link = document.createElement('a')
  link.href = zh ? '/zh/cabinet' : '/cabinet'
  link.className = 'cabinet-note'
  if (id === 'qingming-scroll') link.dataset.paper = ''
  link.textContent = zh ? '收进柜子了' : 'Saved in your cabinet'
  link.addEventListener('click', () => sendToShelf(id))
  const remove = () => {
    window.clearTimeout(timer)
    link.remove()
    signal.removeEventListener('abort', remove)
    window.removeEventListener('pagehide', remove)
  }
  const timer = window.setTimeout(remove, 3800)
  signal.addEventListener('abort', remove, { once: true })
  window.addEventListener('pagehide', remove, { once: true })
  document.body.appendChild(link)
  placeNote(link)
  safeSessionStorage.set(key, '1')
}

function guided() {
  return document.documentElement.matches('[data-oneworld-ghost-active],[data-oneworld-guide-action-active]')
}

/** StepBar's timed advance and its human button call the same functions.
 * Authorise the action only while a native gesture is actually being
 * dispatched. An async landing must carry its own proof from that action. */
export class Collector {
  private input?: Event
  private controller?: AbortController
  private saved = false
  listen = () => {
    const controller = (this.controller = new AbortController())
    const record = (e: Event) => {
      this.input = e
    }
    for (const type of [
      'click',
      'pointerdown',
      'pointermove',
      'pointerup',
      'keydown',
      'keyup',
      'wheel',
      'input',
      'change',
    ])
      window.addEventListener(type, record, { capture: true, passive: true, signal: controller.signal })
    return () => {
      controller.abort()
      this.input = undefined
    }
  }
  get manual() {
    return this.input?.isTrusted === true && this.input.eventPhase !== Event.NONE && !guided()
  }
  async give(gift: Gift) {
    const signal = this.controller?.signal
    if (!signal || signal.aborted || guided() || (this.saved && gift.id !== 'snowflake')) return
    const day = localDay(new Date())
    const item = gift.id === 'snowflake' ? { id: gift.id, day, sky: gift.crystal.sky } : { id: gift.id, day }
    if (!(await keep(item))) return
    this.saved = true
    if (signal.aborted) return
    haptic('tap', 0.6)
    if (gift.id === 'lock') {
      if (!gift.onKey()) return
      const timer = window.setTimeout(() => showNote(gift.id, signal), worldPrefersReducedMotion() ? 720 : 1740)
      signal.addEventListener('abort', () => window.clearTimeout(timer), { once: true })
      return
    }
    const began = performance.now()
    try {
      const { flight } = await import('./flight')
      if (signal.aborted) return
      await flight(item, signal, began, gift.id === 'snowflake' ? gift.crystal : undefined)
    } catch {
      // A lost graphics context cannot undo the actual save.
    }
    showNote(gift.id, signal)
  }
}

export function useCollector() {
  const [collector] = useState(() => new Collector())
  useEffect(collector.listen, [collector])
  return collector
}
