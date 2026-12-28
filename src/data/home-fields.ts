/**
 * Editorial defaults and the number of places on each shelf. A pictured lead
 * and its category stay available between releases. The compiler can bring
 * new works into these places without changing the complete /worlds list.
 */
export type HomeField = {
  id: string
  categoryId: string
  alsoFrom?: readonly string[]
  title: { zh: string; en: string }
  worldIds: readonly string[]
}

export const homeFields: readonly HomeField[] = [
  {
    id: 'space', categoryId: 'cosmos', title: { zh: '宇宙', en: 'Space' },
    worldIds: ['black-hole-flyby', 'tidal-disruption', 'scale-of-everything', 'solar-system', 'galaxy-collision'],
  },
  {
    id: 'physics', categoryId: 'physics', title: { zh: '物理', en: 'Physics' },
    worldIds: ['snowflake', 'light-speed', 'photon', 'radio-spectrum', 'rainbow'],
  },
  {
    id: 'earth', categoryId: 'earth-climate', title: { zh: '地球', en: 'Earth' },
    worldIds: ['deep-time', 'aurora', 'eclipses', 'no-tibet', 'earth-spin-orbit'],
  },
  {
    id: 'life', categoryId: 'life-body', title: { zh: '生命', en: 'Life' },
    worldIds: ['pond-drop', 'dna-to-protein', 'immune-battle', 'human-atlas', 'cell-machines'],
  },
  {
    id: 'ai', categoryId: 'ai-ml', title: { zh: '人工智能', en: 'Artificial intelligence' },
    worldIds: ['llm-inside', 'neural-playground', 'cnn-vision'],
  },
  {
    id: 'matter', categoryId: 'chem-materials', alsoFrom: ['computing-engineering'], title: { zh: '机器与物质', en: 'Machines & matter' },
    worldIds: ['watch-movement', 'euv-lithography', 'ev-battery', 'power-grid', 'phone-elements'],
  },
  {
    id: 'math', categoryId: 'math-signals', title: { zh: '数学', en: 'Mathematics' },
    worldIds: ['fourier', 'fourth-dimension', 'mandelbrot-zoom', 'equation-wormhole', 'formula-bloom'],
  },
  {
    id: 'art', categoryId: 'works', title: { zh: '名画', en: 'Paintings' },
    worldIds: ['qingming-scroll', 'starry-night', 'ink-landscape'],
  },
]
