/** How the cube or hypercube is held while it is pushed through, and what each cut is called. */
import { chain, count, swing, turnIn, unturned, type Face, type Turn } from './space'

export const POSES = ['corner', 'edge', 'flat', 'tumble'] as const
export type Pose = (typeof POSES)[number]
const first = (n: number, used: number): Turn => swing(Array.from({ length: n }, (_, k) => (k < used ? 1 / Math.sqrt(used) : 0)), Array.from({ length: n }, (_, k) => (k === n - 1 ? 1 : 0)))
/** The same three ways for both: a corner first, an edge first, a whole side first. `tumble` keeps turning as it goes. */
export function held(n: 3 | 4, pose: Pose, seconds: number): Turn {
  if (pose === 'flat') return n === 4 ? chain(unturned(4), turnIn(4, 0, 2, 0.5)) : chain(unturned(3), turnIn(3, 0, 1, 0.25))
  if (pose === 'corner') return first(n, n)
  if (pose === 'edge') return first(n, n - 1)
  const t = seconds; return n === 4 ? chain(first(4, 4), turnIn(4, 0, 3, t * 0.21), turnIn(4, 1, 2, t * 0.13), turnIn(4, 1, 3, t * 0.16)) : chain(first(3, 3), turnIn(3, 0, 2, t * 0.31), turnIn(3, 1, 2, t * 0.23))
}
export type Cut = 'none' | 'triangle' | 'square' | 'pentagon' | 'hexagon' | 'tetrahedron' | 'trimmed' | 'octahedron' | 'cube' | 'box' | 'wedge' | 'column' | 'many'
export function nameOf(n: 3 | 4, faces: Face[], half: number, pose: Pose): { name: Cut; sides: number; corners: number } {
  if (!faces.length) return { name: 'none', sides: 0, corners: 0 }
  const c = count(faces, half * 0.02), key = c.sides.join('')
  if (n === 3) return { name: (({ 3: 'triangle', 4: 'square', 5: 'pentagon', 6: 'hexagon' }) as Record<number, Cut>)[faces.length] ?? 'many', sides: faces.length, corners: faces.length }
  const name = (({ 3333: 'tetrahedron', 33336666: 'trimmed', 33333333: 'octahedron', 444444: pose === 'flat' ? 'cube' : 'box', 33444: 'wedge', 44444466: 'column' }) as Record<string, Cut>)[key] ?? 'many'
  return { name, sides: c.faces, corners: c.corners }
}
