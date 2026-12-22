/**
 * The shelves on the home page, in reading order. The first world of a shelf
 * gets the big picture, so put the best-looking one there. The complete list
 * lives at /worlds; `categoryId` is where "see all" lands.
 */
export type HomeField = {
  id: string
  categoryId: string
  title: { zh: string; en: string }
  worldIds: readonly string[]
}

export const homeFields: readonly HomeField[] = [
  {
    id: 'space', categoryId: 'cosmos', title: { zh: '宇宙', en: 'Space' },
    worldIds: ['black-hole-flyby', 'solar-system', 'galaxy-collision', 'moon-voyage', 'three-body'],
  },
  {
    id: 'earth', categoryId: 'earth-climate', title: { zh: '地球', en: 'Earth' },
    worldIds: ['frontscope', 'earth-and-nature', 'vegetation-atlas', 'aurora', 'earth-spin-orbit'],
  },
  {
    id: 'life', categoryId: 'life-body', title: { zh: '生命', en: 'Life' },
    worldIds: ['flybody', 'human-atlas', 'boids-flocking', 'cow-anatomy', 'neural-playground'],
  },
  {
    id: 'matter', categoryId: 'chem-materials', title: { zh: '机器与物质', en: 'Machines & matter' },
    worldIds: ['watch-movement', 'campfire', 'periodic-table', 'ukulele', 'photon'],
  },
  {
    id: 'math', categoryId: 'math-signals', title: { zh: '数学', en: 'Mathematics' },
    worldIds: ['mandelbrot-zoom', 'equation-wormhole', 'butterfly-effect', 'complex-mapping', 'fluid-sim'],
  },
  {
    id: 'art', categoryId: 'works', title: { zh: '名画', en: 'Paintings' },
    worldIds: ['starry-night', 'ink-landscape', 'cafe-terrace'],
  },
]
