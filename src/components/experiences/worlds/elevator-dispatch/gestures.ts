import { useEffect, useRef, useState, type FocusEvent, type KeyboardEvent, type PointerEvent } from 'react'

type ButtonPointer = PointerEvent<HTMLButtonElement>
type Controls = {
  enabled: boolean
  allowed?: readonly number[]
  onFloor: (floor: number) => void
  onCar: (id: number) => void
}

const DISPATCH_CAR = 1
const building = (button: HTMLElement) => button.closest<HTMLElement>('[data-lift-building]')

/** Pointer capture keeps a finger on the car. Treat the full width of the
 * building as a drop target, including a vertical drag along the shaft. */
function floorUnder(event: ButtonPointer) {
  const root = building(event.currentTarget)
  if (!root) return null
  const { left, right } = root.getBoundingClientRect()
  if (event.clientX < left || event.clientX > right) return null
  for (const button of root.querySelectorAll<HTMLElement>('[data-floor]')) {
    const { top, bottom } = button.getBoundingClientRect()
    if (event.clientY >= top && event.clientY < bottom) return Number(button.dataset.floor)
  }
  return null
}

export function useDispatchGestures({ enabled, allowed, onFloor, onCar }: Controls) {
  const [hoverFloor, setHover] = useState<number | null>(null)
  const [dragging, setDragging] = useState(false)
  const press = useRef<{ pointer: number, x: number, y: number, moved: boolean } | null>(null)
  const suppressClick = useRef(false)

  function cancel() {
    if (press.current) suppressClick.current = true
    press.current = null
    setDragging(false)
    setHover(null)
  }
  useEffect(() => {
    if (!enabled) { cancel(); return }
    // Some browsers do not move focus to a button on pointer down.
    const escape = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape' && press.current) cancel()
    }
    window.addEventListener('keydown', escape)
    window.addEventListener('blur', cancel)
    document.addEventListener('visibilitychange', cancel)
    return () => {
      window.removeEventListener('keydown', escape)
      window.removeEventListener('blur', cancel)
      document.removeEventListener('visibilitychange', cancel)
    }
  }, [enabled])

  const valid = (floor: number) => !allowed || allowed.includes(floor)
  function move(event: ButtonPointer) {
    const start = press.current
    if (!start || start.pointer !== event.pointerId) return
    if (!start.moved && Math.hypot(event.clientX - start.x, event.clientY - start.y) < 6) return
    start.moved = true
    const floor = floorUnder(event)
    setDragging(true)
    setHover(floor !== null && valid(floor) ? floor : null)
  }
  function drop(event: ButtonPointer) {
    const start = press.current
    if (!start || start.pointer !== event.pointerId) return
    move(event)
    press.current = null
    if (!start.moved) return // Native click will inspect this car.
    suppressClick.current = true
    setDragging(false)
    setHover(null)
    const floor = floorUnder(event)
    if (enabled && floor !== null) onFloor(floor)
  }

  // Leave left/right to StepBar and Space/Enter to native button activation.
  function key(event: KeyboardEvent<HTMLButtonElement>) {
    if (!enabled) return
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
    const direction = event.key === 'ArrowUp' ? 1 : event.key === 'ArrowDown' ? -1 : 0
    const root = building(event.currentTarget)
    if (!direction || !root) return
    event.preventDefault()
    const from = Number(event.currentTarget.dataset.floor ?? (direction === 1 ? -Infinity : Infinity))
    const targets = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-floor]:enabled'))
      .filter(el => valid(Number(el.dataset.floor)) && direction * (Number(el.dataset.floor) - from) > 0)
      .sort((a, b) => direction * (Number(a.dataset.floor) - Number(b.dataset.floor)))
    targets[0]?.focus({ preventScroll: true })
  }

  const floorProps = (floor: number) => ({
    type: 'button' as const,
    'data-floor': floor,
    onClick: () => onFloor(floor),
    onFocus: (event: FocusEvent<HTMLButtonElement>) => {
      if (enabled && valid(floor) && event.currentTarget.matches(':focus-visible')) setHover(floor)
    },
    onBlur: () => { if (!press.current) setHover(null) },
    onKeyDown: key,
    onPointerEnter: () => { if (enabled && valid(floor) && !press.current) setHover(floor) },
    onPointerLeave: () => { if (!press.current) setHover(null) },
  })
  const carProps = (id: number) => ({
    type: 'button' as const,
    'data-car': id,
    onKeyDown: key,
    onPointerDown: (event: ButtonPointer) => {
      if (!event.isPrimary || event.button !== 0 || press.current) return
      suppressClick.current = false
      if (!enabled || id !== DISPATCH_CAR) return
      event.currentTarget.setPointerCapture(event.pointerId)
      press.current = { pointer: event.pointerId, x: event.clientX, y: event.clientY, moved: false }
    },
    onPointerMove: move,
    onPointerUp: drop,
    onLostPointerCapture: (event: ButtonPointer) => {
      if (press.current?.pointer === event.pointerId) cancel()
    },
    onPointerCancel: cancel,
    onClick: (event: { detail: number }) => {
      if (event.detail === 0 || !suppressClick.current) onCar(id)
      suppressClick.current = false
    },
  })
  return { floorProps, carProps, hoverFloor, dragging }
}
