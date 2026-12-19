/** Node id → visual factory for the spike graph. */
import type { ScaleGraph } from '../engine/scale-graph'
import { cloudVisual } from './cosmos'
import type { RingsFlag } from './body'
import { humanGroundVisual } from './human/field'
import { humanHandVisual } from './human/hand'
import { humanPersonVisual } from './human/person'
import { earthVisualFactory, heliosphereVisual, moonVisual, starVisual, sunVisual } from './solar'
import { tissueVisuals } from './tissue'
import { c12Visual } from './inward/c12-visual'
import { carbonVisual } from './inward/carbon'
import { chromatinVisual } from './inward/chromatin'
import type { VisualFactory } from './visual-types'

export function spikeRegistry(_graph: ScaleGraph, shared: { invU: { value: number }; rings: RingsFlag; bigmesh: { value: number } }): Record<string, VisualFactory> {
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
    ground: humanGroundVisual(shared.rings),
    person: humanPersonVisual(),
    hand: humanHandVisual(shared.invU),
    skin: tissue.skin,
    corneocytes: tissue.corneocytes,
    'living-layer': tissue.livingLayer,
    'living-cell': tissue.livingCell,
    nucleus: tissue.nucleus,
    chromatin: chromatinVisual,
    atoms: carbonVisual,
    c12: c12Visual,
  }
}
