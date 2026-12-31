/**
 * How late a frame really was, for worlds that draw less when frames come late.
 *
 * Some pages are slow on purpose. A phone that saves power shows 30 pictures a second however little there is to draw,
 * and the app draws fewer while nobody touches the screen. A world that took this for a weak phone would blur its
 * picture for nothing, and keep it blurred. So a world passes the time of a frame through `strain` before it judges it:
 *
 *   this.slow = mix(this.slow, strain(delta), 0.05)
 */
const FULL = 1000 / 60, HALF = 1000 / 30
/** Two screens a second apart in speed are told apart here, in milliseconds. */
const BETWEEN = 25

let given: (() => number) | undefined
let own = FULL, brisk = 0

/** The app knows its own rhythm. `gap`: milliseconds from one frame to the next, just now. */
export function setRhythm(gap: (() => number) | undefined) { given = gap }

/** Milliseconds from one frame to the next when nothing is late. */
export const rhythm = () => Math.max(FULL, given ? given() : own)
/** Frames come slowly on purpose just now. */
export const unhurried = () => rhythm() > BETWEEN

/** The time of a frame, in whatever unit, as a page would have measured it that shows 60 of them a second. */
export function strain(time: number, milliseconds = time > 1) {
  if (!given && own > BETWEEN) {
    // The phone has been plugged in: its frames come faster than a saving phone could show them.
    brisk = (milliseconds ? time : time * 1000) < BETWEEN - 3 ? brisk + 1 : 0
    if (brisk > 5) own = FULL
  }
  return time * FULL / rhythm()
}

/** The shortest of these frames but one: a page that is busy can only make them longer. */
export function rhythmOf(frames: number[]) {
  const [, second = FULL] = [...frames].sort((a, b) => a - b)
  return second > BETWEEN && second < 40 ? HALF : FULL
}

/** Measures the screen while a world is still being fetched. */
export function learnRhythm(count = 16) {
  if (given || typeof requestAnimationFrame === 'undefined') return () => {}
  const frames: number[] = []
  let last = 0, handle = requestAnimationFrame(function tick(now) {
    if (last) frames.push(now - last)
    last = now
    if (document.hidden) return
    if (frames.length < count) handle = requestAnimationFrame(tick)
    else { own = rhythmOf(frames); brisk = 0 }
  })
  return () => cancelAnimationFrame(handle)
}
