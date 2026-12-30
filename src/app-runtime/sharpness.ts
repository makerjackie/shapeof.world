/**
 * How sharp a picture a phone may draw. Every world asks the page for `devicePixelRatio` and picks its own size from
 * it, so one ceiling here holds for all of them. The app knows how strong the phone is and names a tier; a world
 * that still runs slowly gets a lower ceiling, now and the next time it is opened.
 */
import { safeLocalStorage } from '~/lib/storage'

export type Tier = 'low' | 'mid' | 'high'
export const CEILING: Record<Tier, number> = { low: 1.25, mid: 1.75, high: 3 }
export const LOWEST = 1
const key = (worldId: string) => `sow.app.sharpness.${worldId}`

let native: (() => number) | undefined
let ceiling: number = CEILING.high

export function installSharpness(tier: Tier = 'high', worldId?: string) {
  if (!native) {
    const own = Object.getOwnPropertyDescriptor(window, 'devicePixelRatio')
    const real = own?.get?.bind(window) ?? (() => own?.value as number ?? 1)
    native = real
    Object.defineProperty(window, 'devicePixelRatio', { configurable: true, get: () => Math.min(real(), ceiling) })
  }
  const kept = worldId ? Number(safeLocalStorage.get(key(worldId))) : 0
  ceiling = Math.min(CEILING[tier] ?? CEILING.high, kept >= LOWEST ? kept : Infinity)
}

/** The middle frame of a second decides: a single long one is something being loaded, not a slow phone. */
export function tooSlow(frames: number[]) {
  const sorted = [...frames].sort((a, b) => a - b)
  return sorted[sorted.length >> 1] > 31
}

const FRAMES = 60, SETTLE = 45, PATIENCE = 2, STEPS = 3

export function watchFrames(worldId: string, stage: HTMLElement) {
  let handle = 0, last = 0, skip = SETTLE, slow = 0, steps = 0
  const frames: number[] = []
  const tick = (now: number) => {
    const spent = now - last
    last = now
    if (spent > 250) { frames.length = 0; skip = SETTLE } // the page was away, or a scene is being built
    else if (skip > 0) skip--
    else if (frames.push(spent) === FRAMES) {
      slow = tooSlow(frames) ? slow + 1 : 0
      frames.length = 0
      const next = Math.max(LOWEST, Math.min(ceiling, native?.() ?? 1) * 0.78)
      if (slow >= PATIENCE && steps < STEPS && next < ceiling) {
        steps++; slow = 0; skip = SETTLE * 2; ceiling = next
        safeLocalStorage.set(key(worldId), next.toFixed(2))
        // Worlds measure their stage again when its size changes, some of them only then.
        stage.style.height = 'calc(100% - 1px)'
        window.dispatchEvent(new Event('resize'))
        requestAnimationFrame(() => requestAnimationFrame(() => { stage.style.height = ''; window.dispatchEvent(new Event('resize')) }))
      }
    }
    handle = requestAnimationFrame(tick)
  }
  handle = requestAnimationFrame(tick)
  return () => cancelAnimationFrame(handle)
}
