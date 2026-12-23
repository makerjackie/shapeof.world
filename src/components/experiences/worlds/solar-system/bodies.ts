/**
 * Every body in this world: its size, how it stands, which pictures it wears and
 * what is said about it. Sizes are equatorial radii from the JPL and NASA fact
 * sheets listed in SOURCES.md.
 */
import type { OrbitalElements } from './orbital-model'

export const PLANET_IDS = ['mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune'] as const
export type PlanetId = (typeof PLANET_IDS)[number]
export const MOON_IDS = ['moon', 'io', 'europa', 'ganymede', 'callisto', 'enceladus', 'titan', 'triton'] as const
export type MoonId = (typeof MOON_IDS)[number]
export type BodyId = 'sun' | PlanetId | 'pluto' | MoonId
export const BODY_IDS: readonly BodyId[] = ['sun', ...PLANET_IDS, 'pluto', ...MOON_IDS]
/** The stops of the tour, from the Sun outwards. */
export const STOPS = ['sun', ...PLANET_IDS, 'pluto'] as const
export type StopId = (typeof STOPS)[number]

/** Drawn from noise where no camera has a usable map of the whole globe. */
export type Skin = 'map' | 'earth' | 'venus' | 'uranus' | 'neptune' | 'titan' | 'sun'

export type Body = {
  id: BodyId
  name: string
  /** Equatorial radius. */
  km: number
  /** How much shorter the axis is than the equator. */
  flat: number
  /** Axial tilt in degrees. More than 90 turns the other way. */
  tilt: number
  /** Hours for one turn against the stars. */
  hours: number
  skin: Skin
  /** Widths of the published maps, in thousands of pixels; empty when the skin is drawn. */
  maps: readonly number[]
  /** Slopes from a laser altimeter, for shadows along the day-night line. */
  relief?: boolean
  /** Shown until the map has arrived. */
  tone: string
  /** Colour, thickness and strength of the glow at the edge. */
  air?: readonly [string, number, number]
  parent?: PlanetId
  /** Mean distance from the parent, km. */
  away?: number
  /** Which side faces the camera on arrival, as a share of a turn. */
  face?: number
}

export const BODIES: Record<BodyId, Body> = {
  sun: { id: 'sun', name: '太阳', km: 695700, flat: 0, tilt: 7.25, hours: 609, skin: 'sun', maps: [], tone: '#ffb347' },
  mercury: { id: 'mercury', name: '水星', km: 2440.5, flat: 0, tilt: 0.03, hours: 1407.6, skin: 'map', maps: [1, 2, 3], tone: '#857a70', face: 0.55 },
  venus: { id: 'venus', name: '金星', km: 6051.8, flat: 0, tilt: 177.4, hours: 5832.5, skin: 'venus', maps: [], tone: '#e6cfa0', air: ['#f6dfae', 0.02, 0.75] },
  earth: { id: 'earth', name: '地球', km: 6378.1, flat: 0.00335, tilt: 23.44, hours: 23.934, skin: 'earth', maps: [], tone: '#24466b', air: ['#5aa2ff', 0.018, 1.15], face: 0.61 },
  mars: { id: 'mars', name: '火星', km: 3396.2, flat: 0.00589, tilt: 25.19, hours: 24.623, skin: 'map', maps: [1, 2, 3], relief: true, tone: '#b06a43', air: ['#e8b38c', 0.014, 0.4], face: 0.08 },
  jupiter: { id: 'jupiter', name: '木星', km: 71492, flat: 0.06487, tilt: 3.13, hours: 9.925, skin: 'map', maps: [1, 2, 3], tone: '#bfa583', air: ['#e2c9a6', 0.007, 0.35], face: 0.88 },
  saturn: { id: 'saturn', name: '土星', km: 60268, flat: 0.09796, tilt: 26.73, hours: 10.656, skin: 'map', maps: [1, 2], tone: '#d8c08d', air: ['#f0dba8', 0.009, 0.35] },
  uranus: { id: 'uranus', name: '天王星', km: 25559, flat: 0.02293, tilt: 97.77, hours: 17.24, skin: 'uranus', maps: [], tone: '#b7dcdf', air: ['#c5f0f2', 0.012, 0.5] },
  neptune: { id: 'neptune', name: '海王星', km: 24764, flat: 0.01708, tilt: 28.32, hours: 16.11, skin: 'neptune', maps: [], tone: '#9cc6de', air: ['#a9dcf7', 0.012, 0.6] },
  pluto: { id: 'pluto', name: '冥王星', km: 1188.3, flat: 0, tilt: 119.6, hours: 153.29, skin: 'map', maps: [2], tone: '#9b7d68', air: ['#7fb2ee', 0.03, 0.45], face: 0.79 },
  moon: { id: 'moon', name: '月球', km: 1737.4, flat: 0, tilt: 1.54, hours: 655.7, skin: 'map', maps: [1, 2, 3], relief: true, tone: '#8d877e', parent: 'earth', away: 384400, face: 0.75 },
  io: { id: 'io', name: '木卫一', km: 1821.5, flat: 0, tilt: 0, hours: 42.46, skin: 'map', maps: [2], tone: '#c9b45a', parent: 'jupiter', away: 421800, face: 0.5 },
  europa: { id: 'europa', name: '木卫二', km: 1560.8, flat: 0, tilt: 0, hours: 85.23, skin: 'map', maps: [2], tone: '#cbbda6', parent: 'jupiter', away: 671100, face: 0.8 },
  ganymede: { id: 'ganymede', name: '木卫三', km: 2631.2, flat: 0, tilt: 0, hours: 171.7, skin: 'map', maps: [2], tone: '#93877b', parent: 'jupiter', away: 1070400, face: 0.95 },
  callisto: { id: 'callisto', name: '木卫四', km: 2410.3, flat: 0, tilt: 0, hours: 400.5, skin: 'map', maps: [2], tone: '#6d6255', parent: 'jupiter', away: 1882700, face: 0.65 },
  enceladus: { id: 'enceladus', name: '土卫二', km: 252.1, flat: 0, tilt: 0, hours: 32.89, skin: 'map', maps: [2], tone: '#dfe4e8', parent: 'saturn', away: 238042, face: 0.9 },
  titan: { id: 'titan', name: '土卫六', km: 2574.7, flat: 0, tilt: 0, hours: 382.7, skin: 'titan', maps: [], tone: '#d59b45', air: ['#c8a4e0', 0.05, 0.7], parent: 'saturn', away: 1221865 },
  triton: { id: 'triton', name: '海卫一', km: 1353.4, flat: 0, tilt: 0, hours: 141.04, skin: 'map', maps: [2], tone: '#b9b0a6', air: ['#a9c9ee', 0.02, 0.2], parent: 'neptune', away: 354759, face: 0.78 },
}
export const moonsOf = (id: BodyId) => MOON_IDS.filter(m => BODIES[m].parent === id)
/** The tab a body belongs to: moons sit under their planet. */
export const stopOf = (id: BodyId): StopId => (BODIES[id].parent ?? id) as StopId

/** Mean orbits for the year 2000, from JPL's table of approximate positions. */
export const ORBITS: Record<PlanetId, OrbitalElements> = {
  mercury: { a: 0.387099, e: 0.205636, i: 7.004979, L: 252.250324, lp: 77.457796, node: 48.330766 },
  venus: { a: 0.723336, e: 0.006777, i: 3.394676, L: 181.9791, lp: 131.602467, node: 76.679843 },
  earth: { a: 1.000003, e: 0.016711, i: -0.000015, L: 100.464572, lp: 102.937682, node: 0 },
  mars: { a: 1.52371, e: 0.093394, i: 1.849691, L: -4.553432, lp: -23.94363, node: 49.559539 },
  jupiter: { a: 5.202887, e: 0.048386, i: 1.304397, L: 34.396441, lp: 14.72848, node: 100.473909 },
  saturn: { a: 9.536676, e: 0.053862, i: 2.485992, L: 49.954244, lp: 92.598878, node: 113.662424 },
  uranus: { a: 19.189165, e: 0.047257, i: 0.772638, L: 313.238105, lp: 170.954276, node: 74.016925 },
  neptune: { a: 30.069923, e: 0.00859, i: 1.770043, L: -55.12003, lp: 44.964762, node: 131.784226 },
}
/** Mean distance from the Sun in AU, for bodies the tour visits. */
export const SUN_AU: Record<Exclude<StopId, 'sun'>, number> = { mercury: 0.387, venus: 0.723, earth: 1, mars: 1.524, jupiter: 5.203, saturn: 9.537, uranus: 19.19, neptune: 30.07, pluto: 39.48 }

export type Story = {
  text: string
  /** A second look: under the clouds, the night side, the rings with the Sun behind them. */
  more?: { act: string; back: string; text: string }
}
export const STORIES: Record<BodyId, Story> = {
  sun: { text: '太阳系 99.8% 的质量都在这里。行星、卫星、小行星全加起来，只是零头。' },
  mercury: { text: '离太阳最近，却不是最热的行星。它几乎没有大气保温，夜里能降到零下 180 度。' },
  venus: {
    text: '最热的行星。厚厚的云和二氧化碳把热量捂在里面，地面约 465 度，能熔化铅。',
    more: { act: '拨开云层', back: '把云放回去', text: '云下面是火山和熔岩平原。没有相机能从太空直接看到这里，这是麦哲伦号用雷达扫出来的，颜色是后加的。' },
  },
  earth: {
    text: '目前知道的唯一有生命的地方。白天从太空几乎看不出人的痕迹，转到夜里就不一样了。',
    more: { act: '看夜面', back: '回到白天', text: '人就住在这些光点里。灯光画出了海岸线、河流和铁路。' },
  },
  moon: { text: '它比多数人想的远得多。地球和月球之间，能排下其余七颗行星。' },
  mars: { text: '红色来自铁锈。画面中间偏左那座奥林帕斯山，大约有三座珠穆朗玛峰那么高。' },
  jupiter: { text: '其他行星全加起来，还不到它的一半重。大红斑是一场风暴，比整个地球还宽。' },
  io: { text: '太阳系里火山最活跃的地方。那些黑点大多是火山口，黄色来自硫。' },
  europa: { text: '冰壳下面很可能有一片海，水量大约是地球所有海洋的两倍。' },
  ganymede: { text: '太阳系最大的卫星，个头比水星还大。' },
  callisto: { text: '全身都是撞击坑，太阳系里数它最密。几十亿年来，几乎没有东西把旧伤抹平。' },
  saturn: {
    text: '光环从一头到另一头超过 27 万公里，厚度通常却只有 10 米左右。它由无数冰块组成。',
    more: { act: '绕到背光面', back: '回到向阳面', text: '太阳在背后时，光从冰块之间漏过来：最厚的地方反而最暗。这一面的样子也来自卡西尼号的照片。' },
  },
  enceladus: { text: '宽度只有 500 公里，南极的裂缝却一直往太空喷水。喷出的冰粒铺成了土星又宽又淡的 E 环。' },
  titan: { text: '除了地球，只有这里的地面上有湖和海。里面装的不是水，是液态甲烷和乙烷。' },
  uranus: { text: '它躺着转。冬天来的时候，半个星球要连着黑 21 年。' },
  neptune: { text: '常见照片里的深蓝色是处理出来的。重新校准以后，它和天王星颜色差不多，只稍微蓝一点。' },
  triton: { text: '它绕海王星倒着转，多半是被抓来的。上面那片没有细节的地方，还没有探测器拍到过。' },
  pluto: { text: '2006 年起不再算行星。它比月球还小，却有冰山、薄雾和一片心形的氮冰平原。下面那片空白还没拍到过。' },
}
