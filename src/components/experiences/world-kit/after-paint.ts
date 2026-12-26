/**
 * For pictures that take a moment to change scene (the graphics card has to prepare new materials the first
 * time). Handed the new scene at once, the browser finishes that work before it draws anything, and a press
 * seems to do nothing for a second. This gives the picture its new scene one frame later than the words, so
 * the title and the bar answer straight away.
 */
import { useEffect, useRef, useState } from 'react'

/** `value`, except that when `scene` changes the old one is kept until the page has been drawn once. */
export function useAfterPaint<T>(value: T, scene: string): T {
  const [drawn, setDrawn] = useState(scene), kept = useRef(value)
  if (drawn === scene) kept.current = value
  useEffect(() => {
    if (drawn === scene) return
    let timer = 0
    const go = () => { cancelAnimationFrame(frame); window.clearTimeout(late); window.clearTimeout(timer); setDrawn(scene) }
    const frame = requestAnimationFrame(() => { timer = window.setTimeout(go) })
    // A page in the background draws no frames.
    const late = window.setTimeout(go, 200)
    return () => { cancelAnimationFrame(frame); window.clearTimeout(late); window.clearTimeout(timer) }
  }, [drawn, scene])
  return kept.current
}
