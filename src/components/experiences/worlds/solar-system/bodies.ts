/**
 * Every body in this world: its size, how it stands, which pictures it wears and
 * what is said about it. Sizes are equatorial radii from the JPL and NASA fact
 * sheets listed in SOURCES.md.
 */
import type { OrbitalElements } from './orbital-model'
import { elementsAt } from './elements'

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
  neptune: { id: 'neptune', name: '海王星', km: 24764, flat: 0.01708, tilt: 28.32, hours: 16.11, skin: 'neptune', face: .038, maps: [], tone: '#9cc6de', air: ['#a9dcf7', 0.012, 0.6] },
  pluto: { id: 'pluto', name: '冥王星', km: 1188.3, flat: 0, tilt: 119.6, hours: 153.29, skin: 'map', maps: [2], tone: '#9b7d68', air: ['#7fb2ee', 0.03, 0.45], face: 0.79 },
  moon: { id: 'moon', name: '月球', km: 1737.4, flat: 0, tilt: 1.54, hours: 655.7, skin: 'map', maps: [1, 2, 3], relief: true, tone: '#8d877e', parent: 'earth', away: 384400, face: 0.75 },
  io: { id: 'io', name: '木卫一', km: 1821.5, flat: 0, tilt: 0, hours: 42.46, skin: 'map', maps: [2], tone: '#c9b45a', parent: 'jupiter', away: 421800, face: 0.5 },
  europa: { id: 'europa', name: '木卫二', km: 1560.8, flat: 0, tilt: 0, hours: 85.23, skin: 'map', maps: [2], tone: '#cbbda6', parent: 'jupiter', away: 671100, face: 0.8 },
  ganymede: { id: 'ganymede', name: '木卫三', km: 2631.2, flat: 0, tilt: 0, hours: 171.7, skin: 'map', maps: [2], tone: '#93877b', parent: 'jupiter', away: 1070400, face: 0.95 },
  callisto: { id: 'callisto', name: '木卫四', km: 2410.3, flat: 0, tilt: 0, hours: 400.5, skin: 'map', maps: [2], tone: '#6d6255', parent: 'jupiter', away: 1882700, face: 0.65 },
  enceladus: { id: 'enceladus', name: '土卫二', km: 252.1, flat: 0, tilt: 0, hours: 32.89, skin: 'map', maps: [2], tone: '#dfe4e8', parent: 'saturn', away: 238400, face: 0.9 },
  titan: { id: 'titan', name: '土卫六', km: 2574.7, flat: 0, tilt: 0, hours: 382.7, skin: 'titan', maps: [], tone: '#d59b45', air: ['#9dbaf8', 0.045, 0.85], parent: 'saturn', away: 1221900 },
  triton: { id: 'triton', name: '海卫一', km: 1353.4, flat: 0, tilt: 0, hours: 141.04, skin: 'map', maps: [2], tone: '#b9b0a6', air: ['#a9c9ee', 0.02, 0.2], parent: 'neptune', away: 354800, face: 0.78 },
}
export const moonsOf = (id: BodyId) => MOON_IDS.filter(m => BODIES[m].parent === id)
/** The tab a body belongs to: moons sit under their planet. */
export const stopOf = (id: BodyId): StopId => (BODIES[id].parent ?? id) as StopId

/** Mean orbits for the year 2000, from JPL's table of approximate positions. */
export const ORBITS = Object.fromEntries(PLANET_IDS.map(id => [id, elementsAt(id, 0)])) as Record<PlanetId, OrbitalElements>
/** Mean distance from the Sun in AU, for bodies the tour visits. */
export const SUN_AU: Record<Exclude<StopId, 'sun'>, number> = { mercury: 0.387, venus: 0.723, earth: 1, mars: 1.524, jupiter: 5.203, saturn: 9.537, uranus: 19.19, neptune: 30.07, pluto: 39.48 }

export type Story = {
  text: string
  /** A second look: under the clouds, the night side, the rings with the Sun behind them. */
  more?: { act: string; back: string; text: string }
}
export const STORIES: Record<BodyId, Story> = {
  sun: { text: '太阳占太阳系总质量的 99.8%。表面像沸水一样翻动，暗斑比周围更冷。',
    more: { act: '和地球比大小', back: '收起地球', text: '旁边的蓝点是地球。把它排成一行，大约 109 颗才抵得上太阳的直径。' } },
  mercury: { text: '水星离太阳最近，大气却稀薄得留不住热。夜间温度能降到 −180 °C。',
    more: { act: '看晨昏线', back: '看全貌', text: '光线贴着地面照过来，亮面与暗面交界处叫晨昏线。陨石撞出来的坑遍布水星。' } },
  venus: { text: '金星的浓密大气以二氧化碳为主。地表约 465 °C，足以熔化铅。',
    more: { act: '拨开云层', back: '合上云层', text: '麦哲伦号用雷达穿透云层，测出下方的火山和平原。地表颜色为后期着色。' } },
  earth: { text: '白天，云层盖过城市。绕到背光的一侧，看看人类怎样照亮海岸和河谷。',
    more: { act: '转到夜面', back: '回到白天', text: '灯火勾出城市的轮廓。夜光来自 2016 年卫星观测，云层取自历史合成图。' } },
  moon: { text: '月球几乎没有空气。阳光斜照时，坑壁的阴影把地形勾了出来。',
    more: { act: '探看环形山', back: '看全貌', text: '激光测高给出了坡度。这里把坡度放大到 2.2 倍，让坑沿的明暗更容易看清。' } },
  mars: { text: '铁矿物氧化，让火星呈现锈红色。找找圆形的奥林帕斯山，山顶有一圈凹陷。',
    more: { act: '靠近火山', back: '看全貌', text: '几次塌陷留下了山顶的破火山口。起伏来自 MOLA 激光测高，坡度放大到 2.2 倍。' } },
  jupiter: { text: '云带顺着纬线奔流。大红斑是一场比地球还宽的风暴，黑色小圆点又是什么？',
    more: { act: '追踪黑点', back: '看全貌', text: '木卫一挡住阳光，把影子投在木星云顶。这里按平均轨道演示凌影，时间加快 400 倍。' } },
  io: { text: '黄褐色的地表富含硫。木星和其他卫星的引力反复挤压木卫一，让内部发热，火山不断喷发。' },
  europa: { text: '褐色裂纹交织在冰面上。冰壳下很可能有一片咸水海洋，水量约为地球海洋的两倍。' },
  ganymede: { text: '太阳系最大的卫星比水星还大。明亮的沟槽区和古老的深色地形交错在一起。' },
  callisto: { text: '一个坑叠着另一个坑。这里很少有新的地质活动，古老的撞击痕迹一直留在表面。' },
  saturn: { text: '光环横跨 27 万多公里，主环厚度通常只有约 10 米。留意环在云层上投下的影子。',
    more: { act: '绕到背光面', back: '回到向阳面', text: '阳光从冰粒间穿过。密集的 B 环变暗，稀疏的环带亮起来。明暗取自卡西尼号影像。' } },
  enceladus: { text: '直径只有约 500 公里。南极的长裂缝通向地下海洋，冰粒和水汽从那里喷向太空。',
    more: { act: '看冰喷泉', back: '看南极', text: '细小的冰粒从南极喷出，给土星的 E 环补充物质。喷流的位置和亮度为示意。' } },
  titan: { text: '橙色雾霾笼罩着土卫六。雾层下有河流、湖泊和海，流淌着液态甲烷和乙烷。',
    more: { act: '转到背光面', back: '回到向阳面', text: '土卫六挡住了太阳。阳光穿过大气边缘，照亮一圈薄雾。最外面那道细线是一层独立的高空雾霾。' } },
  uranus: { text: '它的自转轴倾斜约 98°，像躺着一样公转。仔细看，细暗的环也跟着倾斜。',
    more: { act: '转向环面', back: '侧面看', text: '这组暗环贴着赤道。这里画出九条主要窄环，按观测半径排列，环宽做了放大。' } },
  neptune: { text: '海王星只比天王星略蓝。许多早期照片增强了对比度和蓝色，方便辨认云带。',
    more: { act: '寻找大暗斑', back: '看全貌', text: '1989 年，旅行者 2 号拍到大暗斑和周围的亮云。这里用程序重现当年的风暴。' } },
  triton: { text: '海卫一逆着海王星自转的方向公转，可能是被捕获的天体。北部缺少近照，保留为素色。' },
  pluto: { text: '冥王星比月球小。新视野号拍到了心形的明亮区域，左半边是辽阔的氮冰平原。' },
}
