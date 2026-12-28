import type { SceneProps, Stage } from '../contract'
import { add, clamp, movingBlock, mul, project, type Assembly, type Carry, type Frame, type V } from './space'

/** Screen-space trace of the actual physical chip. Used only during a change of chapter. */
export interface Flight {
  x: number
  y: number
  size: number
  elapsed: number
  opening?: [number,number]
  returning?: { parent: Stage; child: Stage; layer: number }
}
const duration = .58

/** A cutaway, an activation panorama and a single layer have distinct saved
 * orbits even when they belong to the same narrative step. */
export function viewKey(p: SceneProps) {
  if (p.stage==='machine' && p.explore?.signal) return 'depthSignal'
  if (p.stage==='machine' && p.explore?.depth?.comparison) return 'gap'
  if (p.stage==='machine' && p.explore?.depth) return 'depth'+p.explore.depth.view
  return p.stage==='tokens' && p.explore?.entrance && p.explore.net && p.explore.flow
    ? 'neuralOpening' : p.stage
}

function expands(parent: Stage, child: Stage) {
  if (parent === 'tokens') return child === 'machine' || child === 'board' || child === 'neurons'
  if (parent === 'machine') return child === 'board'
  return (parent === 'board' || parent === 'flow') && child === 'neurons'
}

function entrance(m: Assembly, parent: Stage, child: Stage, layer: number): V | undefined {
  if (parent !== 'tokens') return m.lookAt
  const mark = child === 'neurons'
    ? m.blocks.find(b => b.pick?.[0] === 'node' && b.hot)
    : m.blocks.find(b => b.pick?.[0] === 'layer' && b.pick[1] === layer)
  return mark?.at ?? m.lookAt
}
function anchor(model: Assembly) {
  return model.blocks.find(b => b.carry && b.mark)
}
export function depart(frame: Frame, model: Assembly, old: SceneProps, next: SceneProps, tap?: [number,number]): Flight | undefined {
  if (next.reduced || old.reset !== next.reset) return
  if (viewKey(old) === viewKey(next) && (old.stage !== 'vision' || old.imageStep === next.imageStep)) return
  // If a candidate has just been appended, its own bar becomes the new input.
  const chosen = next.tokens[next.selected]?.id
  const appended = old.stage === 'sample' && next.stage === 'tokens' && next.tokens.length > old.tokens.length
  const part = (appended && model.blocks.find(b => b.mark && b.pick?.[0] === 'candidate' && b.pick[1] === chosen)) || anchor(model)
  if (!part) return
  const b = movingBlock(frame, part)
  const [x, y] = project(frame, b.at)
  const flight: Flight = {
    x: clamp(x / frame.width, 0, 1), y: clamp(y / frame.height, 0, 1),
    size: b.size[0] * frame.scale, elapsed: 0,
  }
  if (old.stage==='machine' && next.stage==='machine') {
    const source=old.explore?.signal ? 2.5 : old.explore?.depth?.view ?? 0
    const destination=next.explore?.signal ? 2.5 : next.explore?.depth?.view ?? 0
    if (destination>source) {
      const [u,v]=project(frame,model.lookAt ?? part.at)
      flight.opening=tap ?? [u/frame.width,v/frame.height]
    } else flight.returning={parent:'machine',child:'machine',layer:old.layer}
  } else if (old.stage==='tokens' && next.stage==='tokens') {
    if (viewKey(old)==='neuralOpening') flight.opening=[flight.x,flight.y]
    else flight.returning={parent:'tokens',child:'tokens',layer:old.layer}
  } else if (expands(old.stage,next.stage)) {
    const at = entrance(model,old.stage,next.stage,next.layer)
    const [u,v] = project(frame,at ?? b.at)
    flight.opening = tap ?? [u / frame.width,v / frame.height]
  } else if (expands(next.stage,old.stage)) {
    flight.returning = { parent:next.stage, child:old.stage, layer:old.layer }
  }
  return flight
}

/** Unfold from the chosen part, or pull back to the saved overview. The
 * transient transform is applied before the token trace and all ray tests.
 * It never overwrites an orbit or a user's pinch/pan settings. */
export function unfold(frame: Frame, model: Assembly, flight: Flight): Frame {
  const remain = (1 - clamp(flight.elapsed / duration, 0, 1)) ** 3
  if (!remain) return frame
  if (flight.opening) {
    const [u,v] = flight.opening
    const scale = frame.scale * (1 - .63 * remain)
    return {
      ...frame, scale,
      x: frame.x - (clamp(u,.16,.84) - .5) * frame.width * remain / scale,
      y: frame.y + (clamp(v,.16,.84) - .5) * frame.height * remain / scale,
    }
  }
  if (flight.returning) {
    const { parent, child, layer } = flight.returning
    const at = entrance(model,parent,child,layer)
    if (!at) return frame
    const [u,v] = project(frame,at)
    return {
      ...frame, scale:frame.scale * (1 + .73 * remain),
      x: frame.x + (u - .5 * frame.width) * .82 * remain / frame.scale,
      y: frame.y - (v - .5 * frame.height) * .82 * remain / frame.scale,
    }
  }
  return frame
}

export function arrive(frame: Frame, model: Assembly, flight: Flight): Carry | undefined {
  const b = anchor(model)
  const t = Math.min(1, flight.elapsed / duration)
  if (t === 1 || !b) return
  const eased = t * t * (3 - 2 * t)
  const bump = 4 * t * (1 - t)
  const [toX, toY] = project(frame, b.at)
  const dx = (flight.x * frame.width - toX) * (1 - eased)
  const dy = (toY - flight.y * frame.height) * (1 - eased) + .088 * frame.height * bump
  const shift = add(add(mul(frame.right, dx / frame.scale), mul(frame.up, dy / frame.scale)), mul(frame.near, 4.35 * (1 - eased)))
  const ratio = clamp(flight.size / (frame.scale * b.size[0]), .28, flight.opening ? 11 : 2.74)
  return { pivot: b.at, shift, magnification: 1 + (ratio - 1) * (1 - eased) + .19 * bump, amount: eased }
}
