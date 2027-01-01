import { Vector2 } from 'three'
import type { Piece } from '~/lib/cabinet'
import type { Hand } from './Hand'

type Actions = {
  hand: () => Hand | undefined
  wake: () => void
  take: (id: Piece) => void
  put: () => void
  action: (open?: boolean) => void
  change: (dir: number) => void
  paint: () => void
}

export function handle(surface: HTMLDivElement, actions: Actions, signal: AbortSignal) {
  const fingers = new Map<number, Vector2>()
  let gap = 0,
    dragged = false,
    outside = false,
    lastTap = 0,
    pickup = 0,
    hold = 0
  let swiping: { point: Vector2; pointer: number; blocked: boolean } | undefined
  let grip: ReturnType<Hand['matchGrip']>
  const endGrip = (cancel: boolean) => {
    const open = grip?.finish(cancel)
    grip = undefined
    if (open !== undefined && actions.hand()?.id === 'campfire') actions.action(open)
  }
  let suppress = false
  const at = (e: PointerEvent) => new Vector2(e.clientX, e.clientY)
  const spacing = () => {
    const [a, b] = fingers.values()
    return a.distanceTo(b)
  }
  const zoom = (hand: Hand, k: number, x: number, y: number, dx = 0, dy = 0) => {
    hand.magnify(k, x, y, surface.clientWidth, surface.clientHeight, dx, dy)
    actions.paint()
  }
  const opts = { signal }
  const cancelHold = () => {
    window.clearTimeout(hold)
    hold = 0
  }
  signal.addEventListener('abort', cancelHold, { once: true })
  // On touch, lifting a piece puts the close-up buttons under the same
  // finger. The compatibility click can hit “Go back there” instead of
  // the original drawer. Consume only taps already handled by pointerup.
  surface.addEventListener(
    'touchend',
    (e) => {
      if (e.cancelable && (e.target as HTMLElement).closest('[data-piece]')) e.preventDefault()
    },
    { passive: false, signal },
  )
  surface.addEventListener(
    'click',
    (e) => {
      if (suppress && e.detail) {
        e.preventDefault()
        e.stopPropagation()
      }
    },
    { capture: true, signal },
  )
  surface.addEventListener(
    'pointerdown',
    (e) => {
      if (e.button !== 0) return
      actions.wake()
      const hand = actions.hand()
      if (!hand) {
        suppress = false
        grip = undefined
        if (
          e.isPrimary &&
          e.pointerType !== 'mouse' &&
          !(e.target as HTMLElement).closest('[data-front], [data-new-ice]')
        ) {
          swiping = { point: at(e), pointer: e.pointerId, blocked: false }
        }
        const id = (e.target as HTMLElement).dataset.piece as Piece | undefined
        if (!id || !e.isPrimary) return
        fingers.clear()
        lastTap = 0
        pickup = performance.now()
        const take = () => {
          if (signal.aborted || !surface.hasPointerCapture(e.pointerId)) return
          actions.take(id)
          dragged = outside = false
          fingers.set(e.pointerId, at(e))
          hold = 0
        }
        surface.setPointerCapture(e.pointerId)
        if (e.pointerType === 'mouse') take()
        else hold = window.setTimeout(take, 260)
        return
      }
      if (hand.returning) return
      surface.setPointerCapture(e.pointerId)
      const p = at(e)
      fingers.set(e.pointerId, p)
      if (fingers.size === 1) {
        dragged = false
        outside = !hand.contains(p, surface.clientWidth, surface.clientHeight)
        grip = outside || e.shiftKey ? undefined : hand.matchGrip(p, surface.clientWidth, surface.clientHeight)
      } else if (fingers.size === 2) {
        endGrip(false)
        pickup = 0
        gap = spacing()
        dragged = true
        outside = false
      }
    },
    opts,
  )
  surface.addEventListener(
    'pointermove',
    (e) => {
      if (swiping?.pointer === e.pointerId && !actions.hand() && Math.abs(e.clientX - swiping.point.x) > 8) {
        cancelHold()
        swiping.blocked = true
      }
      const hand = actions.hand(),
        prev = fingers.get(e.pointerId)
      if (!hand || !prev || hand.returning) return
      const p = at(e),
        delta = p.clone().sub(prev)
      if (!dragged && delta.length() < 3) return
      dragged = true
      fingers.set(e.pointerId, p)
      if (fingers.size === 2) {
        const next = spacing()
        const [a, b] = fingers.values()
        if (gap > 0 && next > 0) zoom(hand, next / gap, (a.x + b.x) / 2, (a.y + b.y) / 2, delta.x * 0.5, delta.y * 0.5)
        gap = next
      } else if (fingers.size === 1 && grip?.drag(p)) {
        actions.paint()
      } else if (fingers.size === 1 && e.shiftKey && hand.zoom > 1) {
        zoom(hand, 1, p.x, p.y, delta.x, delta.y)
      } else if (fingers.size === 1) {
        grip = undefined
        const factor = Math.PI / Math.min(343, surface.clientWidth * 0.61)
        hand.rotate(delta.x * factor, delta.y * factor)
        actions.paint()
      }
    },
    opts,
  )
  const up = (e: PointerEvent) => {
    const held = hold
    cancelHold()
    if (swiping?.pointer === e.pointerId) {
      const { point, blocked } = swiping
      swiping = undefined
      if (blocked && !actions.hand()) {
        pickup = 0
        suppress = true
        const dx = e.clientX - point.x
        if (
          e.type === 'pointerup' &&
          Math.abs(dx) > Math.min(81, 0.128 * surface.clientWidth) &&
          Math.abs(dx) > Math.abs(e.clientY - point.y) * 1.31
        )
          actions.change(-Math.sign(dx))
        return
      }
    }
    if (pickup && e.isPrimary) {
      fingers.delete(e.pointerId)
      if (held && e.type === 'pointerup') {
        const id = (document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null)?.dataset.piece
        if (id) actions.take(id as Piece)
      } else if (actions.hand() && (e.type === 'pointercancel' || performance.now() - pickup > 480)) actions.put()
      pickup = 0
      return
    }
    if (!fingers.delete(e.pointerId)) return
    if (grip) endGrip(e.type === 'pointercancel')
    if (e.type !== 'pointerup' || dragged || fingers.size) return
    const hand = actions.hand()
    if (!hand) return
    if (outside) {
      actions.put()
      return
    }
    const t = performance.now()
    if (t - lastTap < 350) zoom(hand, hand.zoom > 1 ? 1 / hand.zoom : 1.87, e.clientX, e.clientY)
    else actions.action()
    lastTap = t
  }
  surface.addEventListener('pointerup', up, opts)
  surface.addEventListener('pointercancel', up, opts)
  surface.addEventListener(
    'wheel',
    (e) => {
      const hand = actions.hand()
      if (!hand || hand.returning) return
      e.preventDefault()
      zoom(hand, Math.exp(-e.deltaY * (e.deltaMode === 0 ? 0.00179 : 0.032)), e.clientX, e.clientY)
    },
    { ...opts, passive: false },
  )
  window.addEventListener(
    'keydown',
    (e) => {
      const hand = actions.hand()
      if (e.ctrlKey || e.altKey || e.metaKey) return
      if (!hand) {
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') actions.change(e.key === 'ArrowRight' ? 1 : -1)
        return
      }
      switch (e.key) {
        case ' ':
          if ((e.target as Element)?.closest?.('a,button')) return
          actions.action()
          break
        case 'Escape':
          actions.put()
          break
        case 'ArrowRight':
          hand.rotate(0.2, 0)
          break
        case 'ArrowLeft':
          hand.rotate(-0.2, 0)
          break
        case 'ArrowUp':
          hand.rotate(0, -0.2)
          break
        case 'ArrowDown':
          hand.rotate(0, 0.2)
          break
        case '+':
        case '=':
        case '-':
          zoom(hand, e.key === '-' ? 0.8 : 1.25, surface.clientWidth / 2, surface.clientHeight * 0.42)
          break
        case '0':
          hand.resetView()
          break
        default:
          return
      }
      e.preventDefault()
      actions.paint()
    },
    opts,
  )
}
