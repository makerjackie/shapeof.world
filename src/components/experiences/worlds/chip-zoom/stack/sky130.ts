/** SKY130 vertical stack, in micrometres above the silicon surface of SkyWater's cross-section.
 *
 * Metals, vias and li1: SkyWater `docs/_static/metal_stack.svg` (the figure says "not to
 * scale" but labels these values; its 0.0 is the top of the diffusion). The same numbers
 * appear in open_pdks `sky130/magic/sky130-extract.tech` (`height` lines, non-ReRAM branch).
 *
 * The front end is drawn after the extraction model instead: active area, poly and the
 * contacts on them start at the field-oxide top 0.3262 µm (`height alldiffcont 0.3262 0.61`,
 * `height pc 0.5062 0.43`), with active area as an inlay flush with it. So in the 3D close-up a
 * contact on active area is 0.61 µm tall where the cross-section (and the height ruler) has
 * 0.9361 µm from the silicon surface; the screen says which is which (see SOURCES.md).
 */
export type LayerId =
  | 'nwell' | 'diff' | 'tap' | 'poly' | 'licon' | 'li1' | 'mcon'
  | 'met1' | 'via1' | 'met2' | 'via2' | 'met3' | 'via3' | 'met4' | 'via4' | 'met5' | 'pad'

/** What a layer is made of, as far as the sources say. Contacts and vias are metal-filled
 * holes ("etch and fill" in SkyWater's process criteria); the fill metal is not named in the
 * PDK documentation, so it is only called a plug. */
export type Material = 'well' | 'active' | 'poly' | 'tin' | 'plug' | 'aluminium' | 'pad'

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
  licon: { id: 'licon', z0: 0.3262, z1: 0.9361, material: 'plug', label: '接触孔' },
  li1: { id: 'li1', z0: 0.9361, z1: 1.0361, material: 'tin', label: '局部互连', feed: 'licon' },
  mcon: { id: 'mcon', z0: 1.0361, z1: 1.3761, material: 'plug', label: '接触孔' },
  met1: { id: 'met1', z0: 1.3761, z1: 1.7361, material: 'aluminium', label: '第一层金属', feed: 'mcon' },
  via1: { id: 'via1', z0: 1.7361, z1: 2.0061, material: 'plug', label: '第一层通孔' },
  met2: { id: 'met2', z0: 2.0061, z1: 2.3661, material: 'aluminium', label: '第二层金属', feed: 'via1' },
  via2: { id: 'via2', z0: 2.3661, z1: 2.7861, material: 'plug', label: '第二层通孔' },
  met3: { id: 'met3', z0: 2.7861, z1: 3.6311, material: 'aluminium', label: '第三层金属', feed: 'via2' },
  via3: { id: 'via3', z0: 3.6311, z1: 4.0211, material: 'plug', label: '第三层通孔' },
  met4: { id: 'met4', z0: 4.0211, z1: 4.8661, material: 'aluminium', label: '第四层金属', feed: 'via3' },
  via4: { id: 'via4', z0: 4.8661, z1: 5.3711, material: 'plug', label: '第四层通孔' },
  met5: { id: 'met5', z0: 5.3711, z1: 6.6311, material: 'aluminium', label: '第五层金属', feed: 'via4' },
  // Pad openings (glass cut) expose met5; drawn as a bare plate on top of it.
  pad: { id: 'pad', z0: 6.6311, z1: 6.6331, material: 'pad', label: '焊盘' },
}

/** Contacts on poly start at the poly top (open_pdks `pc` 0.5062 + 0.43). */
export const LICON_ON_POLY_Z0 = 0.5062

/** A contact on active area in SkyWater's cross-section: from the silicon surface (0.0) to li1. */
export const LICON_ON_ACTIVE_SECTION = STACK.li1.z0

/** Top of the passivation above metal 5 (polyimide over nitride and oxide): metal_stack.svg,
 * 11.8834 µm, that is 5.2523 µm above the top of metal 5. Not drawn; the ruler names it. */
export const PASSIVATION_TOP = 11.8834

/** Photoresist thickness, µm: SkyWater process criteria, Physical Criteria table, PRTHICKN. */
export const RESIST_THICKNESS = 1.14

/** The order in which the wiring is built, bottom to top. Each step patterns one
 * conductor on top of the contacts or vias that were finished before it. */
export const BUILD_ORDER = ['li1', 'met1', 'met2', 'met3', 'met4', 'met5'] as const
export type BuildLayer = typeof BUILD_ORDER[number]

/** SkyWater's size table names licon "Local Intr Cont.1", mcon "Contact" and via1–via4 "Via". */
export const FEED_KIND: Record<BuildLayer, 'contact' | 'via'> = {
  li1: 'contact', met1: 'contact', met2: 'via', met3: 'via', met4: 'via', met5: 'via',
}
/** GDS names of the holes under each conductor (pcon is licon landing on poly). */
export const FEED_NAMES: Record<BuildLayer, string> = {
  li1: 'licon', met1: 'mcon', met2: 'via1', met3: 'via2', met4: 'via3', met5: 'via4',
}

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
