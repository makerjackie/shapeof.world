/** Node id → visual factory for the spike graph. */
import type { ScaleGraph } from '../engine/scale-graph'
import { convertPoint } from '../engine/relative'
import { galaxyVisual } from './cosmic/galaxy'
import { starsVisual } from './cosmic/stars'
import { universeVisual } from './cosmic/universe'
import { andromedaVisual } from './cosmic/andromeda'
import { groundVisualFactory, personVisualFactory, type RingsFlag } from './body'
import { starVisual, sunVisual } from './solar'
import { solarSystemVisual } from './cosmic/solar-system'
import { earthVisual, moonVisual } from './cosmic/earth'
import { tissueVisuals } from './tissue'
import type { VisualFactory } from './visual-types'

export function spikeRegistry(graph: ScaleGraph, shared: { invU: { value: number }; rings: RingsFlag; bigmesh: { value: number } }): Record<string, VisualFactory> {
  // Wrist of the reaching arm: the hand frame's (−9.5 cm, 0, 0) expressed in person units.
  const wrist = convertPoint(graph, [-0.95, 0, 0], 'hand', 'person')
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
    ground: groundVisualFactory(shared.rings),
    person: personVisualFactory({ wrist: [wrist[0], wrist[1], wrist[2]] }),
    hand: tissue.hand,
    skin: tissue.skin,
    corneocytes: tissue.corneocytes,
    'living-layer': tissue.livingLayer,
    'living-cell': tissue.livingCell,
    nucleus: tissue.nucleus,
  }
}
