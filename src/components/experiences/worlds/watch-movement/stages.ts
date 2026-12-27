/**
 * Where every part is, at every stop of the tour: on the wrist, in the hand,
 * taken apart, and in each chapter of how it works. Millimetres in the
 * movement's own frame: x to the crown, y to six o'clock, z to the case back.
 */
import type { PieceId } from './content'

export type Stage = 'worn' | 'held' | 'apart' | 'spring' | 'train' | 'escape' | 'balance' | 'seconds' | 'minutes' | 'hours' | 'hands' | 'part'
export type Place = { x: number; y: number; z: number; fade: number; dim: number; glow: number }

/** How far each part travels when the watch is fully open, and which piece it belongs to. */
const OUT: Record<string, { piece: PieceId; z: number; x?: number; y?: number }> = {
  crystal: { piece: 'crystal', z: -62 }, bezel: { piece: 'case', z: -53 },
  minuteHand: { piece: 'hands', z: -47 }, hourHand: { piece: 'hands', z: -43.5 }, secondHand: { piece: 'hands', z: -40 },
  markers: { piece: 'dial', z: -36.5 }, dial: { piece: 'dial', z: -32 },
  hourWheel: { piece: 'motion', z: -26.5 }, minuteWheel: { piece: 'motion', z: -23.5 }, cannon: { piece: 'motion', z: -21 },
  plate: { piece: 'plate', z: -16 },
  third: { piece: 'train', z: -6.5 }, escape: { piece: 'escape', z: -5 }, barrel: { piece: 'barrel', z: -8.5 }, fork: { piece: 'fork', z: -.5 },
  center: { piece: 'train', z: -2 }, mainspring: { piece: 'mainspring', z: -2.5 }, fourth: { piece: 'train', z: 1.5 }, arbor: { piece: 'barrel', z: 3 }, barrelLid: { piece: 'barrel', z: 6.5 },
  palletCock: { piece: 'bridges', z: 9 }, escapeCock: { piece: 'bridges', z: 12 }, trainBridge: { piece: 'bridges', z: 15.5 }, barrelBridge: { piece: 'bridges', z: 15.5 },
  balance: { piece: 'balance', z: 18.5 }, collet: { piece: 'hairspring', z: 24.5 }, hairspring: { piece: 'hairspring', z: 24.5 }, balanceCock: { piece: 'bridges', z: 30.5 }, regulator: { piece: 'regulator', z: 33.5 },
  ratchet: { piece: 'winding', z: 24 }, crownWheel: { piece: 'winding', z: 24 }, click: { piece: 'winding', z: 24 }, screws: { piece: 'bridges', z: 35 }, screwsTrain: { piece: 'bridges', z: 35 },
  caseBody: { piece: 'case', z: 49 }, strapSix: { piece: 'strap', z: 49, y: 34 }, strapTwelve: { piece: 'strap', z: 49, y: -34 }, caseBack: { piece: 'back', z: 63 },
  crown: { piece: 'crown', z: -10, x: 15 },
}
export const PARTS = Object.keys(OUT)
export const pieceOf = (part: string): PieceId | undefined => OUT[part]?.piece
/** Every piece that can be picked up, from the dial to the back. */
export const SHELF: PieceId[] = ['crystal', 'hands', 'dial', 'motion', 'plate', 'barrel', 'mainspring', 'train', 'escape', 'fork', 'balance', 'hairspring', 'regulator', 'bridges', 'winding', 'crown', 'case', 'back']
/** Pieces that are looked at from the dial side. */
export const FACING = new Set<PieceId>(['crystal', 'hands', 'dial', 'motion', 'case'])
export const partsOf = (piece: PieceId) => PARTS.filter(name => OUT[name].piece === piece)
const FAR = 63
const ease = (t: number) => { const x = Math.max(0, Math.min(1, t)); return x * x * (3 - 2 * x) }

/** The outermost layers leave first and stay ahead, so nothing passes through anything else. `reach` packs them closer on a narrow screen. */
export function opened(part: string, open: number, reach = 1): Place {
  const out = OUT[part]
  if (!out) return { x: 0, y: 0, z: 0, fade: 1, dim: 0, glow: 0 }
  // The crown and its stem have to be pulled before the case can slide off.
  if (part === 'crown') return { x: out.x! * (reach < 1 ? .5 : 1) * ease(open / .2), y: 0, z: out.z * reach * ease((open - .4) / .6), fade: 0, dim: 0, glow: 0 }
  const wait = .1 + .4 * (1 - Math.abs(out.z) / FAR), t = ease((open - wait) / (1 - wait)), strap = out.piece === 'strap'
  return { x: 0, y: strap ? out.y! * ease(open / .3) : 0, z: out.z * reach * t, fade: strap ? ease((open - .02) / .2) : 0, dim: 0, glow: 0 }
}

/** On an upright screen the layers stand on top of each other and have less room. */
export const TALL_REACH = .64

/** How far the parts of one piece stand apart when it is picked up. */
const T_AIR = 1.6

type Cast = { parts: string[]; lift?: Record<string, number>; dim?: Record<string, number>; glow?: string[] }
const TRAIN = ['barrel', 'mainspring', 'arbor', 'center', 'third', 'fourth', 'escape']
/** Who is on stage in each chapter. Everyone else dissolves on the way out. */
const CASTS: Record<Exclude<Stage, 'worn' | 'held' | 'apart' | 'part'>, Cast> = {
  spring: {
    parts: ['plate', 'barrel', 'mainspring', 'arbor', 'ratchet', 'crownWheel', 'click', 'crown'],
    lift: { ratchet: 8.5, crownWheel: 8.5, click: 8.5, crown: 8.5 },
    dim: { plate: .5 }, glow: ['mainspring'],
  },
  train: { parts: ['plate', ...TRAIN, 'fork', 'balance'], dim: { plate: .5, balance: .4 } },
  escape: { parts: ['plate', 'barrel', 'mainspring', 'arbor', 'barrelLid', 'escape', 'fork', 'balance', 'barrelBridge', 'ratchet', 'crownWheel', 'click', 'crown', 'screws'], dim: { barrel: .3, plate: .25 } },
  balance: { parts: ['plate', 'escape', 'fork', 'balance', 'hairspring', 'collet', 'regulator'], dim: { plate: .5, escape: .3, fork: .2 }, lift: { regulator: 1.2 } },
  // The hands one at a time, each with only the wheels that carry it.
  seconds: { parts: ['secondHand', 'fourth', 'escape', 'fork'], dim: { fourth: .4 }, glow: ['secondHand'] },
  minutes: { parts: ['secondHand', 'fourth', 'third', 'center', 'cannon', 'minuteHand'], dim: { fourth: .22 } },
  hours: { parts: ['center', 'cannon', 'minuteWheel', 'hourWheel', 'minuteHand', 'hourHand'], dim: { center: .25 } },
  hands: { parts: ['plate', 'dial', 'markers', 'cannon', 'minuteWheel', 'hourWheel', 'hourHand', 'minuteHand', 'secondHand', 'balance', 'bezel', 'caseBody', 'crown'] },
}
export function placeOf(stage: Stage, part: string, open: number, loose: boolean, reach = 1, piece: PieceId | null = null): Place {
  if (stage === 'worn' || stage === 'held') return { x: 0, y: 0, z: 0, fade: 0, dim: 0, glow: 0 }
  if (stage === 'apart') return opened(part, open, reach)
  if (stage === 'part') {
    if (pieceOf(part) !== piece || !piece) return { ...opened(part, 1, reach), fade: 1 }
    // On its own a piece sits at the centre; what belongs together moves close, with just enough air to tell it apart.
    const all = partsOf(piece).map(name => OUT[name].z), middle = (Math.min(...all) + Math.max(...all)) / 2
    return { x: 0, y: 0, z: T_AIR * Math.max(-1, Math.min(1, (OUT[part].z - middle) / 12)), fade: 0, dim: 0, glow: 0 }
  }
  const cast = CASTS[stage], gone = !cast.parts.includes(part) || (loose && (part === 'fork' || part === 'balance'))
  if (gone) { const far = opened(part, 1); return { x: far.x * .5, y: 0, z: far.z * .42 + (loose && part === 'fork' ? 9 : 0), fade: 1, dim: 0, glow: 0 } }
  return { x: 0, y: 0, z: cast.lift?.[part] ?? 0, fade: 0, dim: cast.dim?.[part] ?? 0, glow: cast.glow?.includes(part) ? 1 : 0 }
}

/** Opening the back on the bench is different from the exploded view.
 * Keep the pivots and every mesh in place. Each layer clears the one below
 * before it starts to lift. The case and dial are cut away in situ. */
const LIFTS: Record<string, [start: number, end: number, distance: number]> = {
  caseBack: [0, .3, 14],
  screws: [.17, .47, 10], screwsTrain: [.17, .47, 10],
  ratchet: [.31, .61, 9], crownWheel: [.31, .61, 9], click: [.31, .61, 9],
  regulator: [.31, .61, 9], balanceCock: [.39, .69, 8],
  barrelBridge: [.47, .77, 7], trainBridge: [.47, .77, 7],
  escapeCock: [.47, .77, 7], palletCock: [.47, .77, 7],
  barrelLid: [.7, 1, 5],
}
export function repairPlace(part: string, open: number): Place {
  const lift = LIFTS[part], cast = CASTS.train
  if (lift) {
    const [start, end, distance] = lift
    const t = ease((open - start) / (end - start))
    return { x: 0, y: 0, z: distance * t, fade: ease((t - .18) / .82), dim: 0, glow: 0 }
  }
  // Leave the stud, spring and collet connected to the balance as we cut
  // away its support. The restoring spring stays visible through restart.
  const retained = cast.parts.includes(part) || part === 'hairspring' || part === 'collet'
  return {
    x: 0, y: 0, z: 0, fade: retained ? 0 : ease(open / .31),
    dim: retained ? (cast.dim?.[part] ?? 0) * ease(open) : 0, glow: 0,
  }
}

/** Dial-side proof after repair. Follow the hand's arbor to the escape wheel,
 * the ruby in the fork and the oscillator without changing any pivot or lift. */
export function proofPlace(part: string): Place {
  if (part === 'balance' || part === 'collet' || part === 'hairspring') {
    return { x: 0, y: 0, z: 0, fade: 0, dim: 0, glow: 0 }
  }
  // Dissolve the plate where it stands. Sliding it towards the dial during
  // the turn would pass it through the small hand.
  const to = placeOf('seconds', part, 0, false)
  return to.fade ? { x: 0, y: 0, z: 0, fade: 1, dim: 0, glow: 0 } : to
}
