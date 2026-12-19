/** SKY130 vertical stack, in micrometres above the substrate reference.
 *
 * Metals, vias, li1 and poly: SkyWater `docs/_static/metal_stack.svg` (the figure says
 * "not to scale" but labels these values). The same numbers appear in open_pdks
 * `sky130/magic/sky130-extract.tech` (`height` lines, non-ReRAM branch), which also
 * gives the contact heights. The silicon surface is drawn at the field-poly height
 * 0.3262 µm, with active area as an inlay flush with it (see SOURCES.md).
 */
export type LayerId =
  | 'nwell' | 'diff' | 'tap' | 'poly' | 'licon' | 'li1' | 'mcon'
  | 'met1' | 'via1' | 'met2' | 'via2' | 'met3' | 'via3' | 'met4' | 'via4' | 'met5' | 'pad'

export type Material = 'well' | 'active' | 'poly' | 'tin' | 'tungsten' | 'aluminium' | 'pad'

export type StackLayer = {
  id: LayerId
  /** Bottom and top, µm, true scale. */
  z0: number
  z1: number
  material: Material
  /** Name in the UI. */
  label: string
  /** For conductors: the contact or via that rises into it from below. */
  feed?: LayerId
}

export const SURFACE = 0.3262
export const STACK: Record<LayerId, StackLayer> = {
  nwell: { id: 'nwell', z0: SURFACE - 0.004, z1: SURFACE - 0.0015, material: 'well', label: 'N 阱' },
  diff: { id: 'diff', z0: SURFACE - 0.12, z1: SURFACE + 0.0012, material: 'active', label: '有源区' },
  tap: { id: 'tap', z0: SURFACE - 0.12, z1: SURFACE + 0.0012, material: 'active', label: '衬底接触' },
  poly: { id: 'poly', z0: 0.3262, z1: 0.5062, material: 'poly', label: '多晶硅' },
  licon: { id: 'licon', z0: 0.3262, z1: 0.9361, material: 'tungsten', label: '接触孔' },
  li1: { id: 'li1', z0: 0.9361, z1: 1.0361, material: 'tin', label: '局部互连', feed: 'licon' },
  mcon: { id: 'mcon', z0: 1.0361, z1: 1.3761, material: 'tungsten', label: 'mcon 通孔' },
  met1: { id: 'met1', z0: 1.3761, z1: 1.7361, material: 'aluminium', label: '第一层金属', feed: 'mcon' },
  via1: { id: 'via1', z0: 1.7361, z1: 2.0061, material: 'tungsten', label: '第一层通孔' },
  met2: { id: 'met2', z0: 2.0061, z1: 2.3661, material: 'aluminium', label: '第二层金属', feed: 'via1' },
  via2: { id: 'via2', z0: 2.3661, z1: 2.7861, material: 'tungsten', label: '第二层通孔' },
  met3: { id: 'met3', z0: 2.7861, z1: 3.6311, material: 'aluminium', label: '第三层金属', feed: 'via2' },
  via3: { id: 'via3', z0: 3.6311, z1: 4.0211, material: 'tungsten', label: '第三层通孔' },
  met4: { id: 'met4', z0: 4.0211, z1: 4.8661, material: 'aluminium', label: '第四层金属', feed: 'via3' },
  via4: { id: 'via4', z0: 4.8661, z1: 5.3711, material: 'tungsten', label: '第四层通孔' },
  met5: { id: 'met5', z0: 5.3711, z1: 6.6311, material: 'aluminium', label: '第五层金属', feed: 'via4' },
  // Pad openings (glass cut) expose met5; drawn as a satin plate on top of it.
  pad: { id: 'pad', z0: 6.6311, z1: 6.6331, material: 'pad', label: '焊盘' },
}

/** Contacts on poly start at the poly top (open_pdks `pc` 0.5062 + 0.43). */
export const LICON_ON_POLY_Z0 = 0.5062

/** The order in which the wiring is built, bottom to top. Each step grows one
 * conductor together with the contacts or vias that land on it from below. */
export const BUILD_ORDER = ['li1', 'met1', 'met2', 'met3', 'met4', 'met5'] as const
export type BuildLayer = typeof BUILD_ORDER[number]

export const CONDUCTOR_LABEL_EN: Record<BuildLayer, string> = {
  li1: 'Local interconnect', met1: 'Metal 1', met2: 'Metal 2', met3: 'Metal 3', met4: 'Metal 4', met5: 'Metal 5',
}

export function thickness(id: LayerId) {
  return STACK[id].z1 - STACK[id].z0
}

/** Layers that exist once `building` is being made: everything below it, plus it. */
export function builtBelow(id: LayerId, building: BuildLayer | null) {
  if (!building) return true
  const top = STACK[building].z0
  return STACK[id].z0 < top - 1e-6 || id === building || id === STACK[building].feed
}

/** The stack never has a gap: each via spans exactly from one conductor's top to the next one's bottom. */
export function stackGaps() {
  const pairs: [LayerId, LayerId, LayerId][] = [
    ['li1', 'mcon', 'met1'], ['met1', 'via1', 'met2'], ['met2', 'via2', 'met3'], ['met3', 'via3', 'met4'], ['met4', 'via4', 'met5'],
  ]
  return pairs.map(([below, via, above]) => ({ via, gapBelow: STACK[via].z0 - STACK[below].z1, gapAbove: STACK[above].z0 - STACK[via].z1 }))
}
