import { readNumber, readOption } from '~/lib/share-state'
import { CLASSIC, DIALS, KNOBS, type Rules } from './model'
import { scales, SHAPES, standard, type Shape } from './collection'
import { BOTTOM, TOP } from './section'

export const VIEWS = ['opening', 'one', 'dust', 'slice', 'dial', 'drawers', 'own', 'night'] as const
export type View = typeof VIEWS[number]
export const personal = (v: View) => v === 'own' || v === 'night'

export type Visit = {
  view: View
  shape: Shape
  rules: Rules
  open: boolean
  z: number
  zoom: number
}

// No room key was written by the old coloured-line viewer. Its shapes,
// camera, and parameter names must never be interpreted as the new controls.
export function start(link: Record<string, string> = {}): Visit {
  const view = link.room === '1' ? readOption(link, 'scene', VIEWS, 'opening') : 'opening'
  const shape = personal(view) || view === 'drawers' ? readOption(link, 'shape', SHAPES, 'lorenz') : 'lorenz'
  const rules = { ...(personal(view) || view === 'drawers' ? standard(shape) : CLASSIC) }
  if (personal(view) || view === 'dial') {
    const stops = view === 'dial' ? DIALS : scales[shape]
    for (const key of KNOBS) {
      const n = readNumber(link, key, rules[key])
      rules[key] = stops[key].find(v => Math.abs(v - n) < .00001) ?? rules[key]
    }
  }
  const z = view === 'slice' ? readNumber(link, 'z', BOTTOM, { min: BOTTOM, max: TOP }) : BOTTOM
  const zoom = view === 'slice' ? readNumber(link, 'zoom', 0, { min: 0, max: 2 }) : 0
  return { view, shape, rules, z, zoom, open: view === 'drawers' && readOption(link, 'shape', ['', ...SHAPES], '') === shape }
}

export function packed({ view, shape, rules, open, z, zoom }: Visit) {
  // A shared creation always arrives in the light, even if the visitor
  // copied the link after the shutter closed.
  return {
    room: 1, scene: view === 'night' ? 'own' : view,
    ...(personal(view) || (view === 'drawers' && open) ? { shape } : {}),
    ...(personal(view) || view === 'dial' ? rules : {}),
    ...(view === 'slice' ? { z, zoom } : {}),
  }
}
