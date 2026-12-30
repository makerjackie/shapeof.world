import { clamp, ease, mix, PERIOD } from './complex-mapping-model'
import { blendPoint, folding, type Paper, type Point, type Stop } from './print-state'

export type Action = 'arrive' | 'lens' | 'cut' | 'open' | 'fold' | 'angle' | 'twist' | 'map' | 'compare'
export type Motion = {
  start: number
  duration: number
  from: Paper
  to: Paper
  action: Action
}

// Only the copper rim moves between the two desk layouts. The hand holds it
// in paper coordinates. Off the page its handle always points away from the text.
export function parked(tall: boolean): Point {
  return tall ? { re: .44, im: -1.635 } : { re: -1.523, im: -.673 }
}

export type Frame = Paper & { lift?: number }
export function interpolate(stop: Stop, transition: Motion, raw: number, tall: boolean): Frame {
  const { from: a, to: b, action } = transition
  if (raw >= 1) return b
  const t = ease(raw)
  if (action === 'fold') return { ...b, ...folding(stop, mix(a.flat, b.flat, t)) }
  if (action === 'angle') return { ...b, turns: mix(a.turns, b.turns, t) }
  if (action === 'compare') return { ...b, island: blendPoint(a.island, b.island, t) }
  if (action === 'map') return { ...b, peel: mix(a.peel, b.peel, t) }
  if (a.globe !== b.globe) {
    // Exchange two solid objects on the same desk. In particular the flat map
    // stays flat when it slides off the signed print.
    const sheet = b.globe ? a : b, atlas = b.globe ? b : a
    return {
      ...sheet, globe: mix(a.globe, b.globe, t), peel: atlas.peel, focus: atlas.focus, island: atlas.island,
      signature: mix(a.signature, b.signature, ease((raw - .36) / .64)),
    }
  }
  if (action === 'open' || action === 'cut') {
    const split = action === 'open' ? t : ease((raw - .73) / .27)
    return {
      ...b, cut: mix(a.cut, b.cut, ease(raw / .77)),
      scissors: mix(a.scissors, b.scissors, split), mount: mix(a.mount, 0, split),
    }
  }
  // Keep the cut open while the offset is not a whole repeat.
  const change = (action === 'arrive' || action === 'twist') && !a.globe && !b.globe &&
    (b.turns !== a.turns || b.flat !== a.flat || b.mount !== a.mount)
  const start = change ? .2 * a.mount : 0, end = change ? 1 - .2 * b.mount : 1
  const u = ease((raw - start) / (end - start))
  let mount = mix(a.mount, b.mount, u)
  if (change) {
    mount = 0
    if (raw < start) mount = a.mount * (1 - ease(raw / start))
    if (raw > end) mount = b.mount * ease((raw - end) / (1 - end))
    // Start or finish at a closed, straight print while the shears enter.
    if (b.scissors && !a.turns && !a.flat && !a.cut) mount = mix(a.mount, b.mount, t)
  }
  if (a.cut === 1 && !b.turns && !b.mount) mount = 0
  const tool = a.lens || b.lens
  const lens = tool ? blendPoint(a.lens ?? parked(tall), b.lens ?? parked(tall), t) : undefined
  const lift = mix('lift' in a ? Number(a.lift) : Number(!!a.lens), Number(!!b.lens), t)
  const seeing = action === 'lens' && stop === 'inset'
  // Approach the very same lantern one period deeper on the demonstration.
  const z = seeing ? mix(a.zoom, b.zoom + PERIOD, ease((raw - .18) / .82)) : mix(a.zoom, b.zoom, u)
  return {
    lens, lift: clamp(lift), zoom: z, mount,
    stamp: undefined, flat: mix(a.flat, b.flat, u), turns: mix(a.turns, b.turns, u),
    rotate: mix(a.rotate, b.rotate, u), cut: mix(a.cut, b.cut, t),
    scissors: mix(a.scissors, b.scissors, t), register: mix(a.register, b.register, t),
    globe: mix(a.globe, b.globe, t), peel: mix(a.peel, b.peel, t), focus: mix(a.focus, b.focus, t), island: blendPoint(a.island, b.island, t),
    signature: mix(a.signature, b.signature, ease((raw - .42) / .58)),
  }
}
