/** Node id → visual factory for the spike graph. */
import type { ScaleGraph } from '../engine/scale-graph'
import { convertPoint } from '../engine/relative'
import { cloudVisual } from './cosmos'
import { groundVisualFactory, personVisualFactory, type RingsFlag } from './body'
import { earthVisualFactory, heliosphereVisual, moonVisual, starVisual, sunVisual } from './solar'
import { tissueVisuals } from './tissue'
import { c12Visual } from './inward/c12-visual'
import { carbonVisual } from './inward/carbon'
import { chromatinVisual } from './inward/chromatin'
import type { VisualFactory } from './visual-types'

export function spikeRegistry(graph: ScaleGraph, shared: { invU: { value: number }; rings: RingsFlag; bigmesh: { value: number } }): Record<string, VisualFactory> {
  // Wrist of the reaching arm: the hand frame's (−9.5 cm, 0, 0) expressed in person units.
  const wrist = convertPoint(graph, [-0.95, 0, 0], 'hand', 'person')
  const tissue = tissueVisuals(shared.invU)
  return {
    'observable-universe': cloudVisual,
    'milky-way': cloudVisual,
    andromeda: cloudVisual,
    'solar-neighbourhood': cloudVisual,
    'alpha-centauri-a': starVisual,
    heliosphere: heliosphereVisual,
    sun: sunVisual,
    earth: earthVisualFactory(shared.bigmesh),
    moon: moonVisual,
    ground: groundVisualFactory(shared.rings),
    person: personVisualFactory({ wrist: [wrist[0], wrist[1], wrist[2]] }),
    hand: tissue.hand,
    skin: tissue.skin,
    corneocytes: tissue.corneocytes,
    'living-layer': tissue.livingLayer,
    'living-cell': tissue.livingCell,
    nucleus: tissue.nucleus,
    chromatin: chromatinVisual,
    carbon: carbonVisual,
    c12: c12Visual,
  }
}
