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
    worldIds: ['black-hole-flyby', 'galaxy-collision', 'moon-voyage', 'moon-pixel', 'solar-system'],
  },
  {
    id: 'physics', categoryId: 'physics', title: { zh: '物理', en: 'Physics' },
    worldIds: ['light-speed', 'three-body', 'photon', 'butterfly-effect', 'rainbow'],
  },
  {
    id: 'earth', categoryId: 'earth-climate', title: { zh: '地球', en: 'Earth' },
    worldIds: ['typhoon-eye', 'aurora', 'last-day', 'no-tibet', 'earth-spin-orbit'],
  },
  {
    id: 'life', categoryId: 'life-body', title: { zh: '生命', en: 'Life' },
    worldIds: ['eye', 'pond-drop', 'immune-battle', 'heartbeat', 'human-atlas'],
  },
  {
    id: 'matter', categoryId: 'chem-materials', title: { zh: '机器与物质', en: 'Machines & matter' },
    worldIds: ['euv-lithography', 'watch-movement', 'neural-playground', 'campfire', 'periodic-table'],
  },
  {
    id: 'math', categoryId: 'math-signals', title: { zh: '数学', en: 'Mathematics' },
    worldIds: ['fourth-dimension', 'mandelbrot-zoom', 'fourier', 'equation-wormhole', 'formula-bloom'],
  },
  {
    id: 'art', categoryId: 'works', title: { zh: '名画', en: 'Paintings' },
    worldIds: ['qingming-scroll', 'starry-night', 'ink-landscape'],
  },
]
