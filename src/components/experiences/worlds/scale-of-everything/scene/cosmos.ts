/**
 * A luminous node seen from so far that it is under 1.5 px: one star-like sprite at its origin.
 * (The spike's placeholder point clouds that lived here were replaced in C1 by scene/cosmic/.)
 */
import { BufferAttribute, BufferGeometry, Points } from 'three'
import { pointMaterial } from './shaders'
import type { VisualContext, VisualInstance } from './visual-types'
import { DIM_FULL_U, luminousGain } from './weights'

/** A single star-like sprite at the node origin (luminous nodes below 1.5 px). */
export function pointSprite(ctx: VisualContext, rgb: [number, number, number], size: number, id?: string): VisualInstance {
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array([0, 0, 0]), 3))
  g.setAttribute('aColor', new BufferAttribute(new Float32Array(rgb), 3))
  g.setAttribute('aSize', new BufferAttribute(new Float32Array([size]), 1))
  const m = pointMaterial(ctx.pxScale, 1, (id && DIM_FULL_U[id]) || 0)
  const p = new Points(g, m)
  return {
    object: p,
    update: id ? (_d, fc) => void (m.uniforms.uGain.value = luminousGain(id, fc)) : undefined,
    dispose: () => (g.dispose(), m.dispose()),
  }
}
