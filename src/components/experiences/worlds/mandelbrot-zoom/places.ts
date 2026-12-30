import { readBoolean, readNumber, readOption, readPattern, type ShareState } from '~/lib/share-state'
import { DEEPEST, dive, type Camera, type Chapter, type Point } from './mandelbrot-model'
import { coordinate, real, site } from './precision'

export const places = [
  { name: '海马谷', camera: dive(3.81), named: true },
  { name: '象鼻谷', camera: dive(7.22), named: true },
  { name: '闪电岬', camera: dive(13.94), named: false },
  { name: '星芒礁', camera: dive(24.08), named: false },
  { name: '月晕湾', camera: dive(28.65), named: false },
  { name: '晨光岛', camera: dive(DEEPEST), named: false },
]

export type Arrival = {
  chapter: Chapter
  camera?: Camera
  seed?: Point
  marked?: boolean
}

const decimal = /^-?[0-2]\.\d{1,60}$/
const inView = (x: number, y: number) => Math.abs(x+.5) <= 2.4 && Math.abs(y) <= 1.9
const start: Arrival = { chapter: 'coast' }

/** The old gallery used a different zoom convention. Only a current,
 * successfully decoded address is allowed to skip the opening. */
export function readCoast(source: Record<string,string>): Arrival {
  if (readOption(source, 'v', ['shore', ''], '') !== 'shore') return start
  const chapter = readOption<Chapter>(source, 'at', ['coast','bead','scatter','dive','islet','free'], 'coast')
  if (chapter === 'bead') {
    const x = readNumber(source, 'x', NaN), y = readNumber(source, 'y', NaN)
    return Math.abs(x) <= 6 && Math.abs(y) <= 6 ? { chapter, seed: { x, y } } : { chapter }
  }
  if (chapter === 'scatter' || chapter === 'islet') return { chapter, marked: readBoolean(source, 'see', false) }
  const depth = readNumber(source, 'd', NaN, { min: 0, max: DEEPEST })
  if (!Number.isFinite(depth)) return start
  if (chapter === 'dive') return { chapter, camera: dive(depth) }
  if (chapter !== 'free') return start
  const re = readPattern(source, 'x', decimal, ''), im = readPattern(source, 'y', decimal, '')
  if (!re || !im) return start
  const center = site(re, im)
  if (!inView(real(center.re), real(center.im))) return start
  return { chapter, camera: { center, depth, flat: 0 } }
}

export function shareCoast({ chapter, camera, seed, marked }: Arrival): ShareState {
  const v = 'shore'
  if (chapter === 'bead') return seed
    ? { v, at: chapter, x: String(seed.x), y: String(seed.y) }
    : { v, at: chapter }
  if (chapter === 'islet' || chapter === 'scatter') return { v, at: chapter, see: !!marked }
  if (!camera) return {}
  const d = String(camera.depth)
  if (chapter === 'dive') return { v, at: chapter, d }
  return { v, at: 'free', d, x: coordinate(camera.center.re, 60), y: coordinate(camera.center.im, 60) }
}

export function address(camera: Camera, digits = Math.max(7, Math.ceil(camera.depth)+6)): [string, string] {
  const re = coordinate(camera.center.re, digits), im = coordinate(camera.center.im, digits)
  return [re, im]
}

export function preferred(camera: Camera) {
  return places.findIndex(({ camera: c }) => c.depth === camera.depth &&
    coordinate(c.center.re, 60) === coordinate(camera.center.re, 60) &&
    coordinate(c.center.im, 60) === coordinate(camera.center.im, 60))
}
