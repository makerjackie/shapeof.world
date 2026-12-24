import './styles/GhostHint.css'

import { useEffect, useRef, useState } from 'react'
import { CursorClick } from '@phosphor-icons/react'
import { useExperienceI18n } from '~/i18n/experience'

export type GhostGesture =
  | { type: 'drag'; target: string; dx?: number; dy?: number; label: string }
  | { type: 'scrub'; target: string; label: string }
  | { type: 'tap'; target: string; label: string }

function storageKey(worldId: string) {
  return `oneworld.ghost.${worldId}.v1`
}

function readSeen(worldId: string) {
  try {
    return window.localStorage.getItem(storageKey(worldId)) === 'done'
  } catch {
    return true
  }
}

function writeSeen(worldId: string) {
  try {
    window.localStorage.setItem(storageKey(worldId), 'done')
  } catch {
    /* ignore */
  }
}

/** 通过原生 setter + input 事件驱动 React 受控滑块（幽灵拨动） */
function nudgeRangeInput(input: HTMLInputElement, ratio: number) {
  const min = Number(input.min || 0)
  const max = Number(input.max || 100)
  const current = Number(input.value)
  const span = max - min
  let next = current + span * ratio
  if (next > max) next = current - span * ratio
  if (next < min) next = current + span * ratio
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
  setter?.call(input, String(next))
  input.dispatchEvent(new Event('input', { bubbles: true }))
}

type Point = { x: number; y: number }
type Box = { left: number; top: number; right: number; bottom: number }
type Size = { width: number; height: number }

const EDGE = 12
const HAND = 40
const clamp = (value: number, min: number, max: number) => Math.min(Math.max(min, max), Math.max(min, value))
const around = (x: number, y: number, width: number, height: number): Box => ({ left: x - width / 2, right: x + width / 2, top: y - height / 2, bottom: y + height / 2 })
const overlap = (a: Box, b: Box) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top))

/** Everything on screen that someone may want to read or press while the hint is up. */
function readAndPress(): Box[] {
  const boxes: Box[] = []
  const add = (element: Element | null, rect: DOMRect) => {
    if (!element || rect.width < 3 || rect.height < 3 || rect.right < 0 || rect.bottom < 0 || rect.left > innerWidth || rect.top > innerHeight) return
    if (rect.width * rect.height > innerWidth * innerHeight * 0.4 || element.closest('.ghost-hint')) return
    if (element.checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) === false) return
    boxes.push(rect)
  }
  document.querySelectorAll('button, a, input, select, output, [role="button"], [role="slider"]').forEach((element) => add(element, element.getBoundingClientRect()))
  const words = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  const range = document.createRange()
  while (words.nextNode()) {
    if (!words.currentNode.textContent?.trim()) continue
    range.selectNodeContents(words.currentNode)
    add(words.currentNode.parentElement, range.getBoundingClientRect())
  }
  return boxes
}

/** The first of the closest places that hides the least. `far` is how unwelcome a place is, in pixels. */
function clearest<T extends { boxes: Box[]; far: number }>(places: T[], busy: Box[]): T {
  const cost = (place: T) => place.far + busy.reduce((sum, box) => sum + place.boxes.reduce((all, part) => all + overlap(part, box), 0), 0) * 2
  return places.reduce((best, place) => (cost(place) < cost(best) ? place : best))
}

/** A button or slider: ring it where it is and put the words beside it. */
function besideControl(target: DOMRect, label: Size, busy: Box[]) {
  const x = clamp((target.left + target.right) / 2, EDGE + label.width / 2, innerWidth - EDGE - label.width / 2)
  const nearBottom = target.bottom > innerHeight - 140
  const places = Array.from({ length: 20 }, (_, i) => i * 11).flatMap((gap) => [
    { y: target.top - 14 - gap - label.height / 2, far: gap + (nearBottom ? 0 : 6) },
    { y: target.bottom + 14 + gap + label.height / 2, far: gap + (nearBottom ? 6 : 0) },
  ]).filter(({ y }) => y - label.height / 2 > EDGE && y + label.height / 2 < innerHeight - EDGE)
    .map(({ y, far }) => ({ label: { x, y }, far, boxes: [around(x, y, label.width + 8, label.height + 8)] }))
  return places.length ? clearest(places, busy).label : { x, y: innerHeight / 2 }
}

/** The picture itself: a stretch of it with no words or buttons, for the hand and the label. */
function onPicture(target: DOMRect, move: Point, label: Size, busy: Box[]) {
  const stay = (point: Point): Point => ({ x: clamp(point.x, 28, innerWidth - 28), y: clamp(point.y, 28, innerHeight - 28) })
  const places = [0.5, 0.4, 0.6, 0.3, 0.7].flatMap((across) => [0.5, 0.44, 0.56, 0.38, 0.62, 0.32, 0.68, 0.26].flatMap((down) => {
    const start = stay({ x: target.left + target.width * across, y: target.top + target.height * down })
    const end = stay({ x: start.x + move.x, y: start.y + move.y })
    const path = { left: Math.min(start.x, end.x) - HAND / 2, right: Math.max(start.x, end.x) + HAND / 2, top: Math.min(start.y, end.y) - HAND / 2, bottom: Math.max(start.y, end.y) + HAND / 2 }
    const x = clamp((start.x + end.x) / 2, EDGE + label.width / 2, innerWidth - EDGE - label.width / 2)
    return [path.bottom + 10 + label.height / 2, path.top - 10 - label.height / 2].map((y, above) => ({
      start, end, label: { x, y },
      far: Math.abs(across - 0.5) * 160 + Math.abs(down - 0.5) * 240 + above * 8 + (y < EDGE + 60 || y > innerHeight - 40 ? 4000 : 0),
      boxes: [path, around(x, y, label.width + 8, label.height + 8)],
    }))
  }))
  return clearest(places, busy)
}

/**
 * 幽灵手势提示：替访客把本世界的核心手势做一遍，循环两轮后淡出；用户一旦亲自操作立即永久消失。
 * 画面上的手势有一只半透明的手；按钮和滑块只亮一圈光，手不压在上面。
 * 文字自己找空处放，不盖住标题、读数和按钮，也不出屏。
 */
export function GhostHint({ worldId, gesture, delay = 1400 }: { worldId: string; gesture: GhostGesture; delay?: number }) {
  const tx = useExperienceI18n()
  const [pos, setPos] = useState<Point | null>(null)
  const [ring, setRing] = useState<(Box & { radius: number }) | null>(null)
  const [labelPos, setLabelPos] = useState<Point | null>(null)
  const [phase, setPhase] = useState<'hidden' | 'enter' | 'press' | 'move' | 'leave' | 'done'>('hidden')
  const [labelVisible, setLabelVisible] = useState(false)
  const labelRef = useRef<HTMLSpanElement>(null)
  const timers = useRef<Array<number>>([])
  const loops = useRef(0)

  useEffect(() => {
    if (readSeen(worldId)) return

    // 深链/海报模式：?ghost=0 时完全不演示（避免 scrub 手势改动深链指定的状态）
    if (new URLSearchParams(window.location.search).get('ghost') === '0') return
    let cancelled = false
    let targetAttempts = 0
    loops.current = 0

    const clearGhostState = () => {
      if (document.documentElement.getAttribute('data-oneworld-ghost-active') === worldId) {
        document.documentElement.removeAttribute('data-oneworld-ghost-active')
      }
    }

    const later = (fn: () => void, ms: number) => {
      const id = window.setTimeout(() => {
        if (!cancelled) fn()
      }, ms)
      timers.current.push(id)
    }

    let dismissFromUser: () => void
    const removeDismissListeners = () => {
      window.removeEventListener('pointerdown', dismissFromUser, true)
      window.removeEventListener('keydown', dismissFromUser, true)
      window.removeEventListener('wheel', dismissFromUser, true)
    }

    const dismiss = (remember = true) => {
      if (cancelled) return
      cancelled = true
      timers.current.forEach((id) => window.clearTimeout(id))
      clearGhostState()
      setPhase('done')
      if (remember) writeSeen(worldId)
      removeDismissListeners()
    }

    dismissFromUser = () => dismiss(true)
    window.addEventListener('pointerdown', dismissFromUser, true)
    window.addEventListener('keydown', dismissFromUser, true)
    window.addEventListener('wheel', dismissFromUser, true)

    const playOnce = () => {
      if (cancelled) return
      const el = document.querySelector(gesture.target)
      const rect = el?.getBoundingClientRect()
      if (!el || !rect || rect.width <= 0 || rect.height <= 0) {
        targetAttempts += 1
        if (targetAttempts < 24) later(playOnce, 250)
        else dismiss(false)
        return
      }
      targetAttempts = 0
      document.documentElement.setAttribute('data-oneworld-ghost-active', worldId)
      const label = { width: labelRef.current?.offsetWidth || 160, height: labelRef.current?.offsetHeight || 32 }
      const busy = readAndPress()
      setLabelVisible(false)
      setPhase('enter')

      const isControl = gesture.type === 'scrub' || (gesture.type === 'tap' && rect.width < window.innerWidth * 0.6 && rect.height < window.innerHeight * 0.35)
      if (isControl) {
        const pad = gesture.type === 'scrub' ? 9 : 4
        setPos(null)
        setRing({ left: rect.left - pad, right: rect.right + pad, top: rect.top - pad, bottom: rect.bottom + pad, radius: gesture.type === 'scrub' ? 99 : (parseFloat(getComputedStyle(el).borderTopLeftRadius) || 8) + pad })
        setLabelPos(besideControl(rect, label, busy))
        later(() => {
          setPhase('press')
          setLabelVisible(true)
        }, 300)
        if (gesture.type === 'scrub') {
          const input = el as HTMLInputElement
          later(() => nudgeRangeInput(input, 0.14), 1050)
          later(() => nudgeRangeInput(input, -0.22), 1570)
          later(() => nudgeRangeInput(input, 0.08), 2090)
        }
      } else {
        const move = gesture.type === 'drag' ? { x: gesture.dx ?? 130, y: gesture.dy ?? -46 } : { x: 0, y: 0 }
        const place = onPicture(rect, move, label, busy)
        setRing(null)
        setLabelPos(place.label)
        setPos({ x: clamp(place.start.x + 110, 28, window.innerWidth - 28), y: clamp(place.start.y + 90, 28, window.innerHeight - 28) })
        later(() => setPos(place.start), 60)
        later(() => {
          setPhase('press')
          setLabelVisible(true)
        }, 760)
        later(() => {
          setPhase('move')
          setPos(place.end)
        }, 1050)
      }
      later(() => {
        setPhase('leave')
        setLabelVisible(false)
      }, 2300)
      later(() => {
        loops.current += 1
        if (loops.current >= 2) dismiss(true)
        else playOnce()
      }, 2900)
    }

    const startId = window.setTimeout(playOnce, delay)
    timers.current.push(startId)

    return () => {
      cancelled = true
      timers.current.forEach((id) => window.clearTimeout(id))
      clearGhostState()
      window.removeEventListener('pointerdown', dismissFromUser, true)
      window.removeEventListener('keydown', dismissFromUser, true)
      window.removeEventListener('wheel', dismissFromUser, true)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [worldId])

  if (phase === 'done') return null

  return (
    <div className={`ghost-hint is-${phase}`} data-experience-overlay="true" aria-hidden="true">
      {phase !== 'hidden' && ring && (
        <span className="ghost-ring" style={{ left: ring.left, top: ring.top, width: ring.right - ring.left, height: ring.bottom - ring.top, borderRadius: ring.radius }} />
      )}
      {phase !== 'hidden' && pos && (
        <span className="ghost-hand" style={{ left: pos.x, top: pos.y }}>
          <span className="ghost-cursor"><CursorClick weight="fill" /></span>
          {gesture.type === 'tap' && phase === 'press' && <span className="ghost-ripple" />}
        </span>
      )}
      <span ref={labelRef} className={labelVisible ? 'ghost-label is-shown' : 'ghost-label'} style={labelPos ? { left: labelPos.x, top: labelPos.y } : undefined}>{tx(gesture.label)}</span>
    </div>
  )
}
