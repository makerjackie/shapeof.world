import type { StackFile } from './czs'
import { LICON_ON_POLY_Z0, STACK, type BuildLayer, type LayerId } from './sky130'

/** What a tap on the scene found (layout µm in the window frame). */
export type PickHit = { id: string; title: string; note?: string }

const CORNER_ORIGIN = 2948
const box = (x0: number, y0: number, x1: number, y1: number): [number, number, number, number] => [x0 - CORNER_ORIGIN, y0, x1 - CORNER_ORIGIN, y1]
/** Blocks of the Caravel die from its GDS hierarchy (die coordinates, µm; see SOURCES.md). */
export const DIE_BLOCKS = {
  die: box(-0.035, 0, 3588.035, 5188),
  core: box(195.4, 169.5, 3389.5, 4988.5),
  user: box(289.6, 1209.2, 3296.5, 4805.5),
  housekeeping: box(2861.5, 400.5, 3271.7, 951.5),
  ram: [box(301.6, 385.5, 707.8, 823.4), box(793.5, 385.5, 1199.7, 823.4), box(2011.5, 335.5, 2417.7, 773.4)],
}
const inside = (x: number, y: number, r: [number, number, number, number]) => x >= r[0] && x <= r[2] && y >= r[1] && y <= r[3]

/** The whole-die picture: which block of the die is at (x, y). */
export function pickDie(x: number, y: number, pads: [number, number, number, number][]): PickHit | null {
  if (!inside(x, y, DIE_BLOCKS.die)) return null
  if (pads.some((p) => inside(x, y, p))) return { id: 'pad', title: '焊盘', note: '钝化层开窗，露出铝；引线焊在这里' }
  if (inside(x, y, DIE_BLOCKS.user)) return { id: 'user', title: '用户项目区', note: '留给用户的电路；这一版只有电源网格（第四、五层金属）' }
  if (inside(x, y, DIE_BLOCKS.housekeeping)) return { id: 'hk', title: '内务管理逻辑 housekeeping', note: '约 7,600 个逻辑单元' }
  if (DIE_BLOCKS.ram.some((r) => inside(x, y, r))) return { id: 'ram', title: 'RAM128 存储块', note: '管理处理器的存储（版图里的名字）' }
  if (inside(x, y, DIE_BLOCKS.core) && y < 1209.2) return { id: 'mgmt', title: '管理区', note: '一颗 RISC-V 管理处理器和它的存储' }
  return { id: 'io', title: '输入输出环', note: '焊盘、输入输出电路和外圈电源环' }
}

const NAMES: Partial<Record<string, [string, string]>> = {
  pad: ['焊盘', '铝，钝化层在这里开窗'],
  met5: ['第五层金属 met5', '铝 · 厚 1.26 µm'], met4: ['第四层金属 met4', '铝 · 厚 0.845 µm'], met3: ['第三层金属 met3', '铝 · 厚 0.845 µm'],
  met2: ['第二层金属 met2', '铝 · 厚 0.36 µm'], met1: ['第一层金属 met1', '铝 · 厚 0.36 µm'], li1: ['局部互连 li1', '氮化钛 · 厚 0.1 µm'],
  via4: ['通孔 via4', '连接第四、五层金属'], via3: ['通孔 via3', '连接第三、四层金属'], via2: ['通孔 via2', '连接第二、三层金属'], via1: ['通孔 via1', '连接第一、二层金属'],
  mcon: ['接触孔 mcon', '连接局部互连和第一层金属'], licon: ['接触孔 licon', '连接晶体管和局部互连'], pcon: ['接触孔 licon', '落在多晶硅栅上'],
  poly: ['多晶硅', '压在有源区上的一段就是栅'], diff: ['有源区', '晶体管的源和漏在这里'], tap: ['衬底接触', '把阱和衬底接到电源'], nwell: ['N 阱', 'P 型晶体管坐在里面'],
}
/** Top to bottom: what a camera above sees first. */
const ORDER = ['pad', 'met5', 'via4', 'met4', 'via3', 'met3', 'via2', 'met2', 'via1', 'met1', 'mcon', 'li1', 'licon', 'pcon', 'poly', 'diff', 'tap', 'nwell']

function hitSection(section: StackFile['sections'][number], x: number, y: number) {
  const d = section.data
  if (section.kind === 'post') {
    const s = section.size
    for (let i = 0; i < d.length; i += 2) if (x >= d[i] && x <= d[i] + s && y >= d[i + 1] && y <= d[i + 1] + s) return true
    return false
  }
  // Trapezoids: span along y ('h') or x ('v'); the edges' extremes bound the shape.
  const [u, v] = section.axis === 'h' ? [x, y] : [y, x]
  for (let i = 0; i < d.length; i += 6) {
    if (v < d[i] || v > d[i + 1]) continue
    const t = (v - d[i]) / Math.max(1e-6, d[i + 1] - d[i])
    const lo = d[i + 2] + (d[i + 4] - d[i + 2]) * t, hi = d[i + 3] + (d[i + 5] - d[i + 3]) * t
    if (u >= lo && u <= hi) return true
  }
  return false
}

/** The real 3D window: walk down from the top; for each layer, where the tap's ray meets the
 * plane of that layer's top (`pointAt`), is there a shape of it? The first one found is what the
 * eye sees (side walls aside). */
export function pickStack(files: { corner: StackFile; cells: StackFile }, pointAt: (id: string) => [number, number] | null, shown: (id: string, x: number, y: number) => boolean): PickHit | null {
  const cornerOrigin = files.corner.origin
  for (const id of ORDER) {
    const at = pointAt(id)
    if (!at) continue
    const [x, y] = at
    if (!shown(id, x, y)) continue
    for (const file of [files.cells, files.corner]) {
      const ox = file.origin[0] - cornerOrigin[0], oy = file.origin[1] - cornerOrigin[1]
      const fx = x - ox, fy = y - oy
      if (fx < 0 || fy < 0 || fx > file.size[0] || fy > file.size[1]) continue
      for (const section of file.sections) {
        if (section.layer !== id) continue
        if (hitSection(section, fx, fy)) {
          const [title, note] = NAMES[id] ?? [id, '']
          return { id, title, note }
        }
      }
    }
  }
  return null
}

/** Height (µm, true scale) of a layer's top face. */
export function topOf(id: string) {
  if (id === 'pcon') return STACK.licon.z1
  const layer = STACK[id as LayerId]
  return layer ? layer.z1 : LICON_ON_POLY_Z0
}

/** Layers that exist while `building` is being patterned (null: all of them). */
export function builtLayers(building: BuildLayer | null) {
  if (!building) return null
  const top = STACK[building].z0
  return (id: string) => {
    const layer = STACK[(id === 'pcon' ? 'licon' : id) as LayerId]
    return !!layer && (layer.z0 < top - 1e-6 || id === building)
  }
}
