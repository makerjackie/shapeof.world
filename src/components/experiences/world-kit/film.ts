/**
 * Films of a world are recorded with their own camera moves: the recorder defines `window.__film` before the page
 * starts, and a world hands it whatever a camera script may want to move, once a frame, just before drawing.
 * Nothing defines it for visitors.
 */
export function film(now: object) {
  (globalThis as unknown as { __film?: (now: object) => void }).__film?.(now)
}
