import type { SceneProps } from '../contract'
import { add, clamp, movingBlock, mul, project, type Assembly, type Carry, type Frame } from './space'

/** Screen-space trace of the actual physical chip. Used only during a change of chapter. */
export interface Flight {
  x: number
  y: number
  size: number
  elapsed: number
}
function anchor(model: Assembly) {
  return model.blocks.find(b => b.carry && b.mark)
}
export function depart(frame: Frame, model: Assembly, old: SceneProps, next: SceneProps): Flight | undefined {
  if (next.reduced || old.reset !== next.reset) return
  if (old.stage === next.stage && (old.stage !== 'vision' || old.imageStep === next.imageStep)) return
  // If a candidate has just been appended, its own bar becomes the new input.
  const chosen = next.tokens[next.selected]?.id
  const appended = old.stage === 'sample' && next.stage === 'tokens' && next.tokens.length > old.tokens.length
  const part = (appended && model.blocks.find(b => b.mark && b.pick?.[0] === 'candidate' && b.pick[1] === chosen)) || anchor(model)
  if (!part) return
  const b = movingBlock(frame, part)
  const [x, y] = project(frame, b.at)
  return { x: clamp(x / frame.width, 0, 1), y: clamp(y / frame.height, 0, 1), size: b.size[0] * frame.scale, elapsed: 0 }
}

export function arrive(frame: Frame, model: Assembly, flight: Flight): Carry | undefined {
  const b = anchor(model)
  const t = Math.min(1, flight.elapsed / .58)
  if (t === 1 || !b) return
  const eased = t * t * (3 - 2 * t)
  const bump = 4 * t * (1 - t)
  const [toX, toY] = project(frame, b.at)
  const dx = (flight.x * frame.width - toX) * (1 - eased)
  const dy = (toY - flight.y * frame.height) * (1 - eased) + .088 * frame.height * bump
  const shift = add(add(mul(frame.right, dx / frame.scale), mul(frame.up, dy / frame.scale)), mul(frame.near, 4.35 * (1 - eased)))
  const ratio = clamp(flight.size / (frame.scale * b.size[0]), .44, 2.74)
  return { pivot: b.at, shift, magnification: 1 + (ratio - 1) * (1 - eased) + .19 * bump, amount: eased }
}
