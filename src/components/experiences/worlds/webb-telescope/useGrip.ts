import { useEffect, useRef, type KeyboardEvent, type PointerEvent } from 'react'
import { angleChange, focusLayout, inDial, snapTurns } from './focus'
import { comparison } from './framing'
import { clamp } from './model'
import { COUNT, firstLock, nudgeWings, type StepId } from './story'
import type { Instrument } from './useWebb'

type Pointer = PointerEvent<HTMLElement>
type Grip = {
  id: number
  step: StepId
  w: number
  h: number
  x: number
  y: number
  start: number
  direction: number
  angle: number | null
  moved: boolean
  turns: number
}
const local = (e: Pointer) => {
  const { x, y, width, height } = e.currentTarget.closest('.wk')!.getBoundingClientRect()
  return { x: e.clientX - x, y: e.clientY - y, w: width, h: height }
}

export function useGrip(view: Instrument) {
  const hand = useRef<Grip | null>(null)
  const wanted = useRef<number | null>(null)
  const { step, t } = view.moment
  useEffect(() => {
    hand.current = null
    wanted.current = null
  }, [step])
  const onPointerDown = (e: Pointer) => {
    if (!e.isPrimary || e.button !== 0 || step === 'deep') return
    if (view.adjusting.current) view.seekEnd()
    wanted.current = null
    if (step === 'focus' || step === 'wings' || step === 'pack') view.arm()
    if (step !== 'unfold' && view.entering.current) view.seekEnd()
    if (!view.entering.current) view.stop()
    const { x, y, w, h } = local(e)
    const start = view.live.current.t
    const { dial } = focusLayout(w, h)
    const angle = step === 'focus' && inDial(x, y, dial) ? Math.atan2(y - dial.y, x - dial.x) : null
    hand.current = { id: e.pointerId, step, x, y, w, h, start, moved: false, direction: 0, turns: start * COUNT, angle }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const onPointerMove = (e: Pointer) => {
    const g = hand.current
    if (!g || g.id !== e.pointerId || g.step !== step) return
    const { x, y } = local(e),
      { w, h } = g
    if (view.entering.current) {
      // A resting finger must not skip fairing separation.
      g.x = x
      g.y = y
      return
    }
    const dx = x - g.x,
      dy = y - g.y
    if (!g.moved && Math.hypot(dx, dy) < 1.6) return
    g.moved = true
    let value = g.start
    if (step === 'focus') {
      if (g.angle !== null) {
        const { dial } = focusLayout(w, h)
        const a = Math.atan2(y - dial.y, x - dial.x)
        g.turns = clamp(g.turns + angleChange(g.angle, a), 0, COUNT)
        g.angle = a
      } else {
        // A straight sweep across the plate turns the same ring. This
        // also works when the knob is smaller than the visitor's thumb.
        const travel = Math.min(38, Math.max(18, Math.round(w * 0.036)))
        g.turns = clamp(g.turns + (dx - dy) / travel, 0, COUNT)
        g.x = x
        g.y = y
      }
      value = g.turns / COUNT
    } else if (step === 'infrared') {
      value -= dx / comparison(w, h, g.start).travel
    } else if (step === 'heat') {
      value -= dy / Math.round(Math.min(w * 0.52, h * 0.338))
    } else if (step === 'unfold') {
      value += dx / Math.min(810, Math.round(w * 0.76))
    } else {
      if (!g.direction) {
        if (!dx) return
        // The two fairing halves and mirror wings can be gripped from
        // either side. Keep the same sense of rotation until release.
        g.direction = g.start <= 0.001 ? Math.sign(dx) : g.start >= 0.999 ? -Math.sign(dx) : g.x < w * 0.59 ? 1 : -1
      }
      value +=
        (g.direction * dx) / (step === 'pack' ? Math.min(248, Math.round(w * 0.32)) : Math.min(438, Math.round(w * 0.54)))
    }
    const limited = clamp(value)
    if (limited !== value) {
      g.start = limited
      g.x = x
      g.y = y
    }
    view.seek(limited)
  }
  const end = (e: Pointer) => {
    const g = hand.current
    if (!g || g.id !== e.pointerId || g.step !== step) return
    hand.current = null
    if (view.entering.current) return
    const { t } = view.live.current
    if (step === 'focus') {
      const next =
        !g.moved && e.type === 'pointerup'
          ? g.start === 1
            ? COUNT - 1
            : Math.min(COUNT, Math.floor(g.start * COUNT) + 1)
          : snapTurns(g.start * COUNT, g.turns)
      view.move(next / COUNT, !g.moved ? 264 : 141)
    } else if (step === 'infrared' && (t > 0.917 || t < 0.07)) {
      view.move(Math.round(t), 137)
    } else if (step === 'heat' || step === 'wings') {
      const stops = step === 'heat' ? [0, 0.2, 0.4, 0.6, 0.8, 1] : [0, firstLock, 1]
      const close = stops.reduce((a, b) => (Math.abs(a - t) < Math.abs(b - t) ? a : b))
      if (Math.abs(close - t) < 0.079) view.move(close, 172)
    } else if (step === 'pack' && t > 0.915) view.move(1, 210)
    else if (step === 'unfold' && (t > 0.996 || t < 0.004)) view.seek(Math.round(t))
  }
  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (step === 'deep' || e.metaKey || e.ctrlKey || e.altKey) return
    // The infrared share grows towards the left, unlike a time slider.
    const horizontal = step === 'infrared' ? -1 : 1
    const sign =
      e.key === 'ArrowUp'
        ? 1
        : e.key === 'ArrowRight'
          ? horizontal
          : e.key === 'ArrowDown'
            ? -1
            : e.key === 'ArrowLeft'
              ? -horizontal
              : 0
    if (!sign && ![' ', 'Enter', 'Home', 'End'].includes(e.key)) return
    e.preventDefault()
    if (view.entering.current) view.seekEnd()
    if (step === 'focus' || step === 'pack' || step === 'wings') view.arm()
    if (e.key === 'Home' || e.key === 'End') {
      wanted.current = null
      return view.seek(e.key === 'Home' ? 0 : 1)
    }
    if (!sign && step !== 'focus') return view.play(t >= 1 ? 0 : 1)
    if (step === 'focus') {
      const prior = wanted.current
      const pending = prior !== null && view.adjusting.current
      const n = clamp((pending ? prior : Math.round(t * COUNT)) + (sign || 1), 0, COUNT)
      wanted.current = n
      return view.move(n / COUNT, e.repeat ? 0 : 156)
    }
    if (step === 'wings') return view.seek(nudgeWings(t, sign))
    const delta = step === 'heat' ? 0.2 : step === 'unfold' ? 0.01 : 0.05
    view.seek(clamp(Math.round((t + sign * delta) * 1000) / 1000))
  }
  return { onPointerDown, onPointerMove, onPointerUp: end, onLostPointerCapture: end, onPointerCancel: end, onKeyDown }
}
