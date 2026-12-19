/**
 * Ground tiles (the ground node's quadtree): geometry only. The field, track, campus and the
 * far field are shaded by human/field.ts; the person and the hand are human/person.ts and
 * human/hand.ts (the spike's capsule figure and slab hand are gone).
 *
 * Every tile has its own origin (the engine's sub-frame) and is drawn from a grid in tile-local
 * node units; the shader works in metres relative to the person (doubles on the CPU), so fine
 * detail only ever sees small numbers near the person.
 */
import { BufferAttribute, BufferGeometry, PlaneGeometry } from 'three'
import { sphereDrop } from '../engine/visibility'

const TILE_SEGMENTS = 24

/**
 * One tile on the sphere of radius Rn (node units) tangent at the node origin: vertices on the
 * exact sphere, computed in doubles and stored relative to the tile origin (its centre on the
 * sphere), with radial normals.
 */
export function sphereTileGeometry(cx: number, cy: number, cz: number, half: number, Rn: number): BufferGeometry {
  const n = TILE_SEGMENTS + 1
  const pos = new Float32Array(n * n * 3)
  const nor = new Float32Array(n * n * 3)
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x = cx - half + (2 * half * i) / TILE_SEGMENTS
      const y = cy - half + (2 * half * j) / TILE_SEGMENTS
      const z = sphereDrop(Rn, x * x + y * y)
      const k = (j * n + i) * 3
      pos[k] = x - cx
      pos[k + 1] = y - cy
      pos[k + 2] = z - cz
      const zc = z + Rn
      const l = Math.hypot(x, y, zc)
      nor[k] = x / l
      nor[k + 1] = y / l
      nor[k + 2] = zc / l
    }
  }
  const idx: number[] = []
  for (let j = 0; j < TILE_SEGMENTS; j++) {
    for (let i = 0; i < TILE_SEGMENTS; i++) {
      const a = j * n + i
      idx.push(a, a + 1, a + n + 1, a, a + n + 1, a + n)
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(pos, 3))
  g.setAttribute('normal', new BufferAttribute(nor, 3))
  g.setIndex(idx)
  return g
}

const flatTiles = new Map<number, PlaneGeometry>()
export function flatTile(half: number): PlaneGeometry {
  let g = flatTiles.get(half)
  if (!g) flatTiles.set(half, (g = new PlaneGeometry(2 * half, 2 * half, TILE_SEGMENTS, TILE_SEGMENTS)))
  return g
}

export interface RingsFlag {
  value: number
}
