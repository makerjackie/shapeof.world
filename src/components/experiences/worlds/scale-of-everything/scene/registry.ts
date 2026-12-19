/** Node id → visual factory for the spike graph. */
import type { ScaleGraph } from '../engine/scale-graph'
import type { RingsFlag } from './body'
import { galaxyVisual } from './cosmic/galaxy'
import { starsVisual } from './cosmic/stars'
import { universeVisual } from './cosmic/universe'
import { andromedaVisual } from './cosmic/andromeda'
import { humanGroundVisual } from './human/field'
import { humanHandVisual } from './human/hand'
import { humanPersonVisual } from './human/person'
import { starVisual, sunVisual } from './solar'
import { solarSystemVisual } from './cosmic/solar-system'
import { earthVisual, moonVisual } from './cosmic/earth'
import { tissueVisuals } from './tissue'
import { c12Visual } from './inward/c12-visual'
import { carbonVisual } from './inward/carbon'
import { chromatinVisual } from './inward/chromatin'
import type { VisualFactory } from './visual-types'

export function spikeRegistry(_graph: ScaleGraph, shared: { invU: { value: number }; rings: RingsFlag; bigmesh: { value: number } }): Record<string, VisualFactory> {
  const tissue = tissueVisuals(shared.invU)
  return {
    'observable-universe': universeVisual,
    'milky-way': galaxyVisual,
    andromeda: andromedaVisual,
    'solar-neighbourhood': starsVisual,
    'alpha-centauri-a': starVisual,
    heliosphere: solarSystemVisual,
    sun: sunVisual,
    earth: earthVisual(shared.bigmesh),
    moon: moonVisual,
    ground: humanGroundVisual(shared.rings, shared.invU),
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
