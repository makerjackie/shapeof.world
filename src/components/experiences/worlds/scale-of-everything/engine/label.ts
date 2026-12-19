/**
 * Which object the HUD names: what dominates the frame, not a rule on s alone.
 *
 * Candidates are the nodes that are actually there (drawn this frame in any form, or a
 * `frame` node such as the Local Group, which only groups drawn things) whose bounding
 * sphere covers the frame centre and whose projected radius is at least LABEL_MIN_FRACTION
 * of the screen height (or which surround the eye). The deepest candidate wins: the
 * smallest thing that is still big on screen. Tissue below the focus-sink split
 * (living cells, nucleus) only counts once the layer above has thinned out.
 */
import { nodeTransform, type View } from './relative'
import type { NodeId, ScaleGraph } from './scale-graph'
import { projectedRadiusPx, type Viewport } from './visibility'

/** Projected radius ≥ 10% of the screen height (≈ the object spans a fifth of the frame). */
export const LABEL_MIN_FRACTION = 0.1

/** Nodes hidden under the dead-cell layer until the focus sink has thinned it. */
export const BELOW_SINK: readonly NodeId[] = ['living-layer', 'living-cell', 'nucleus']

export interface LabelInput {
  view: View
  /** Ids drawn this frame (any representation, sky included). */
  drawn: ReadonlySet<NodeId>
  /** True while the focus sink's upper layer still hides what is below (alpha ≥ 0.5). */
  upperOpaque: boolean
}

/** Does the ray from the eye along −z hit the sphere (centre t, radius r)? */
function centreRayHits(t: readonly number[], r: number): boolean {
  const d2 = t[0] * t[0] + t[1] * t[1] + t[2] * t[2]
  if (d2 <= r * r) return true
  // Closest approach of the ray (0,0,−λ), λ > 0, to the centre.
  const lambda = -t[2]
  if (lambda <= 0) return false
  return t[0] * t[0] + t[1] * t[1] <= r * r
}

export function frameLabel(graph: ScaleGraph, vp: Viewport, input: LabelInput): NodeId {
  let best: { id: NodeId; depth: number } | null = null
  for (const node of graph.nodes.values()) {
    // A plain backdrop is never named; a luminous sky node (the Milky Way volume) is a real object.
    if (node.renderer === 'sky' && !node.luminous) continue
    if (node.renderer !== 'frame' && !input.drawn.has(node.id)) continue
    if (input.upperOpaque && BELOW_SINK.includes(node.id)) continue
    const tr = nodeTransform(graph, input.view, node.id)
    if (!centreRayHits(tr.t, tr.radiusU)) continue
    const px = projectedRadiusPx(tr.radiusU, tr.dist, vp)
    if (px < LABEL_MIN_FRACTION * vp.height) continue
    if (!best || node.depth > best.depth) best = { id: node.id, depth: node.depth }
  }
  return best?.id ?? graph.root
}
