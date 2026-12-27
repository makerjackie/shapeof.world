/** The guide, camera picker and deep links all use the same flight state. */
import { readBoolean, readNumber, readOption, type ShareState } from '~/lib/share-state'
import type { Source } from './trace'
import { even, unit, type Turn, type V3 } from './turns'

const modes = ['photo', 'ring', 'sky', 'ship'] as const
const spots = ['near', 'far'] as const
const legs = ['hover', 'drift', 'pass'] as const
const looks = ['front', 'cabin', 'round', 'free'] as const
export type Look = (typeof looks)[number]
export type Wish = {
  mode: (typeof modes)[number]
  spot: (typeof spots)[number]
  tint: boolean
  source?: Source
  leg: (typeof legs)[number]
  hover: number
  playing: boolean
  pace: number
  look: Look
  colourShift: boolean
  warmth: number
  gone: boolean
  opening: boolean
}

export const HOVER = { min: 1.1, max: 40 } as const
/** The cabin is already as wide as the window maps allow. */
export function zoomRange(wish: Wish): [number, number] {
  if (wish.opening) return [.68, 1.63]
  if (wish.mode !== 'ship') return [.2, 5]
  if (wish.look === 'free') return [HOVER.min / wish.hover, HOVER.max / wish.hover]
  return [wish.look === 'cabin' ? 1 : .55, 2.6]
}

export const FIRST_STOP = 13
export const stops = ['see', 'near', 'cabin', 'drift', 'pass', 'arch', 'faces', 'sky', 'photo', 'free'] as const
export type Stop = (typeof stops)[number]
export type Chapter = 'ship' | 'ring' | 'sky' | 'photo' | 'free'

export function stopFor(wish: Wish): Stop {
  if (wish.opening) return 'see'
  if (wish.mode === 'ring') return wish.spot === 'far' ? 'faces' : 'arch'
  if (wish.mode !== 'ship') return wish.mode
  if (wish.look === 'free') return 'free'
  if (wish.leg !== 'hover') return wish.leg
  return wish.look === 'cabin' ? 'cabin' : 'near'
}

export function nextLook(look: Look): Look {
  return look === 'front' ? 'cabin' : look === 'cabin' ? 'round' : 'front'
}

/** Progress through the telescope sequence, lensing strength, progress along the flyby. */
export type Dials = { at: number; bend: number; along: number }
export type Framing = { az: number; el: number; zoom: number; yaw: number; pitch: number }
export type StarView = { eye: Turn; hole: V3; r: number }
export type Position = Framing & { age: number; round: number; sky?: StarView }
export const centred = (): Position => ({ az: 0, el: 0, zoom: 1, yaw: 0, pitch: 0, age: 0, round: 0 })

/** Every stop can be entered from any other stop, including in reverse. */
export function scene(stop: Stop, calm: boolean) {
  const wish: Wish = {
    mode: 'ship', leg: 'hover', look: 'front', opening: stop === 'see',
    hover: FIRST_STOP, playing: false, pace: 1, colourShift: true, warmth: 1,
    gone: false, spot: 'near', tint: false,
  }
  switch (stop) {
    case 'cabin':
    case 'free':
      wish.look = stop
      break
    case 'drift':
    case 'pass':
      wish.leg = stop
      wish.look = stop === 'drift' ? 'round' : 'front'
      if (stop === 'pass') wish.pace = 1.4
      wish.playing = !calm
      break
    case 'arch':
    case 'faces':
      wish.mode = 'ring'
      wish.spot = stop === 'faces' ? 'far' : 'near'
      wish.tint = stop === 'faces'
      break
    case 'photo':
    case 'sky':
      wish.mode = stop
  }
  return { wish, dials: { at: 0, bend: 1, along: 0 }, position: centred() }
}

export function readJourney(source: Record<string, string>, calm: boolean) {
  const { wish, dials, position } = scene('see', calm)
  const known = readOption(source, 'mode', ['none', ...modes], 'none')
  const number = (key: string, fallback: number, min: number, max: number) => readNumber(source, key, fallback, { min, max })
  const direction = (key: string) => number(key, 0, -1, 1)
  wish.opening = known === 'none'
  if (!wish.opening) {
    if (known === 'photo') {
      wish.mode = known
      dials.at = number('at', 0, 0, 1)
    } else if (known === 'sky') {
      wish.mode = known
      wish.gone = readBoolean(source, 'gone', false)
      const eye: Turn = [direction('qx'), direction('qy'), direction('qz'), direction('qw')]
      const hole: V3 = [direction('hx'), direction('hy'), direction('hz')]
      if (Math.hypot(...eye) > .1 && Math.hypot(...hole) > .1) {
        position.sky = { eye: even(eye), hole: unit(hole), r: number('r', 30, 12, 68) }
      }
    } else if (known === 'ring') {
      wish.mode = known
      wish.spot = readOption(source, 'spot', spots, 'near')
      wish.tint = readBoolean(source, 'tint', false)
      dials.bend = number('bend', 1, 0, 1)
      const r = readNumber(source, 'srcR', NaN), phi = readNumber(source, 'srcA', NaN)
      if (r > 3 && r < 13 && Math.abs(phi) <= Math.PI + .00001) {
        wish.source = { r, phi, upper: !readBoolean(source, 'under', false) }
      }
    } else {
      // Early links hid the ship with ship:0 before the free camera had a name.
      wish.look = readBoolean(source, 'ship', true) ? readOption(source, 'look', looks, 'front') : 'free'
      wish.leg = wish.look === 'free' ? 'hover' : readOption(source, 'leg', legs, 'hover')
      wish.hover = readNumber(source, 'r', FIRST_STOP, HOVER)
      wish.pace = number('pace', 1, .25, 3)
      wish.colourShift = readBoolean(source, 'shift', true)
      wish.warmth = number('warmth', 1, .8, 2.4)
      dials.along = number('along', 0, 0, 1)
      if (wish.leg === 'drift') position.age = number('age', 0, 0, 3600)
      if (wish.look === 'round') position.round = number('round', 0, 0, 60)
      wish.playing = !calm && wish.leg === 'drift' && readBoolean(source, 'play', true)
    }
  }
  if (known !== 'sky') {
    position.az = number('az', 0, -360, 360)
    position.el = number('el', 0, -170, 170)
    position.zoom = number('zoom', 1, ...zoomRange(wish))
    position.yaw = number('yaw', 0, -360, 360)
    position.pitch = number('pitch', 0, -80, 80)
  }
  return { wish, dials, position }
}

export function shareJourney(wish: Wish, dials: Dials, pos: Position): ShareState {
  const { mode, leg, look } = wish
  if (mode === 'sky') {
    const state: ShareState = { mode, gone: wish.gone }
    if (!pos.sky) return state
    const { r, hole: [hx, hy, hz], eye: [qx, qy, qz, qw] } = pos.sky
    return { ...state, r, hx, hy, hz, qx, qy, qz, qw }
  }

  const view: ShareState = {}
  if (pos.az) view.az = pos.az % 360
  if (pos.el) view.el = pos.el
  if (pos.yaw) view.yaw = pos.yaw % 360
  if (pos.pitch) view.pitch = pos.pitch
  if (pos.zoom !== 1) view.zoom = pos.zoom
  if (wish.opening) return view
  if (mode === 'photo') return { ...view, mode, at: dials.at }
  if (mode === 'ring') {
    // The share protocol rounds to five decimals. Keep a near-edge hit just
    // inside the model's open interval even after that rounding.
    const selected = wish.source
    return { ...view, mode, spot: wish.spot, bend: dials.bend, tint: wish.tint,
      ...(selected ? { srcR: Math.max(3.00001, Math.min(12.99999, selected.r)), srcA: selected.phi, under: !selected.upper } : {}) }
  }
  return {
    ...view, mode, leg, look, shift: wish.colourShift, warmth: wish.warmth,
    ...(look === 'round' ? { round: pos.round % (2 * Math.PI / .11) } : {}),
    ...(leg === 'hover' ? { r: wish.hover } : { pace: wish.pace }),
    ...(leg === 'pass' ? { along: dials.along } : {}),
    ...(leg === 'drift' ? { age: pos.age, play: wish.playing } : {}),
  }
}
