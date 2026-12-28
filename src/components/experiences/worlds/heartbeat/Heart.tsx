import { useLoader } from '@react-three/fiber'
import * as T from 'three'
import { assetUrl } from '~/lib/asset-host'
import { beat } from './beat'
import { HeartLoader, type Heart as HeartData } from './load'

export const HEART_URL = '/assets/heartbeat/v2/heart.bin'
/** What the clock and the visitor decide, read by the scene in every frame. */
export type View = {
  /** Milliseconds since the sinus node fired, and beats a minute. */
  ms: number; rate: number
  /** Milliseconds that went by in the heart during this frame. */
  step: number
  /** 0 whole … 1 cut open to the middle. */
  open: number; cut: CutName
  wave: boolean
  /** Keep the outside whole while the inside downloads. Only the tour follows the moving cell. */
  ready: boolean; tracking: boolean
  /** 0 empty … 1 filled with blood. */
  blood: number
  /** A reading light on the existing left-sided leaflets, never an extra mesh. */
  focus: 'mitral' | 'aortic' | 'both' | null
}
export const useHeart = () => useLoader(HeartLoader, assetUrl(HEART_URL)) as HeartData

/** Two ways to cut: `rooms` runs through all four chambers and is seen from above; `outlet` is seen from the front and runs through the way out of the left ventricle. */
export type CutName = 'rooms' | 'outlet'
export const CUTS: Record<CutName, { n: T.Vector3; open: number; closed: number }> = {
  rooms: { n: new T.Vector3(.15, .87, .47).normalize(), open: -15, closed: 96 },
  outlet: { n: new T.Vector3(.06, .4, .915).normalize(), open: 3, closed: 96 },
}
/** Turns and moves the shared cut towards where it should be. */
export function moveCut(n: T.Vector3, w: number, delta: number, speed = 5) {
  const c = beat.cut.value, f = 1 - Math.exp(-speed * delta), k = c.w > 60 ? 1 : f
  const x = c.x + (n.x - c.x) * k, y = c.y + (n.y - c.y) * k, z = c.z + (n.z - c.z) * k, l = Math.hypot(x, y, z); c.set(x / l, y / l, z / l, c.w + (w - c.w) * f)
}

/** A red cell at rest, after the profile measured by Evans and Fung (1972). Drawn a thousand times too large. */
export function cellShape(radius: number): T.BufferGeometry {
  const line: T.Vector2[] = []; for (let i = 0; i <= 28; i++) { const a = i / 28 * Math.PI, r = Math.sin(a), side = Math.sign(Math.cos(a)), y = Math.sqrt(Math.max(0, 1 - r * r)) * (.207 + 2.003 * r * r - 1.123 * r ** 4) * .5; line.push(new T.Vector2(r * radius, y * side * radius)) }
  const g = new T.LatheGeometry(line, 40); g.computeVertexNormals(); return g
}
