import type { StackFile } from './czs'
import { DIE_PADS, GLASS_TOP } from './die'
import { FIELD, MASK, SCAN, type ScanPhase, type Shot } from './shots'
import { LICON_ON_ACTIVE_SECTION, LICON_ON_POLY_Z0, RESIST_THICKNESS, STACK, SURFACE, type BuildLayer, type LayerId } from './sky130'
import { liveView } from './view'

/** What a tap on the scene found. `title` and `note` are Chinese source strings (the act translates
 * them); `en` carries the English of copy that is not in the dictionary. */
export type PickHit = { id: string; title: string; note?: string; en?: { title?: string; note?: string }; at?: [number, number, number] }
/** The tap found nothing, so no tag is shown. Not null: the scene would fall back to "the silicon". */
export const NO_HIT: PickHit = { id: 'none', title: '' }
export const isNoHit = (hit: PickHit | null | undefined) => !hit || hit.id === 'none'

/** What the scene is showing, as far as a tap needs to know. The act writes it every frame. */
export const pickScene: { shot: Shot; exag: number; phase: ScanPhase | null; layer: BuildLayer | null; slit: number; coarse: boolean } = {
  shot: 'die', exag: 10, phase: null, layer: null, slit: 1e9, coarse: false,
}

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
const inside = (x: number, y: number, r: readonly number[]) => x >= r[0] && x <= r[2] && y >= r[1] && y <= r[3]

/** The whole-die picture: which block of the die is at (x, y). */
export function pickDie(x: number, y: number, pads: [number, number, number, number][]): PickHit | null {
  if (!inside(x, y, DIE_BLOCKS.die)) return null
  if (pads.some((p) => inside(x, y, p))) return { id: 'pad', title: '焊盘', note: '钝化层开窗，露出铝；引线焊在这里' }
  if (inside(x, y, DIE_BLOCKS.user)) return { id: 'user', title: '用户项目区', note: USER_NOTE[0], en: { title: 'User project area', note: USER_NOTE[1] } }
  if (inside(x, y, DIE_BLOCKS.housekeeping)) return { id: 'hk', title: '内务管理逻辑 housekeeping', note: '约 7,600 个逻辑单元' }
  if (DIE_BLOCKS.ram.some((r) => inside(x, y, r))) return { id: 'ram', title: 'RAM128 存储块', note: '管理处理器的存储' }
  if (inside(x, y, DIE_BLOCKS.core) && y < 1209.2) return { id: 'mgmt', title: '管理区', note: '一颗 RISC-V 管理处理器和它的存储' }
  return { id: 'io', title: '输入输出环', note: '焊盘、输入输出电路和外圈电源环' }
}

/** The user area in this tape-out: pins along its edges, otherwise only the power grid. */
export const USER_NOTE: [string, string] = ['留给用户的电路；这一版除了边上的引脚，只有电源网格（第四、五层金属）', 'Left for the user’s circuit; in this tape-out only pins along its edges and the power grid (metals 4 and 5)']
const NAMES: Partial<Record<string, [string, string]>> = {
  pad: ['焊盘', '钝化层开窗，露出铝；引线焊在这里'],
  met5: ['第五层金属 met5', '铝 · 厚 1.26 µm'], met4: ['第四层金属 met4', '铝 · 厚 0.845 µm'], met3: ['第三层金属 met3', '铝 · 厚 0.845 µm'],
  met2: ['第二层金属 met2', '铝 · 厚 0.36 µm'], met1: ['第一层金属 met1', '铝 · 厚 0.36 µm'], li1: ['局部互连 li1', '氮化钛 · 厚 0.1 µm'],
  via4: ['通孔 via4', ''], via3: ['通孔 via3', ''], via2: ['通孔 via2', ''], via1: ['通孔 via1', ''],
  mcon: ['接触孔 mcon', ''], licon: ['接触孔 licon', ''], pcon: ['接触孔 licon', ''],
  poly: ['多晶硅', ''], diff: ['有源区', ''], tap: ['衬底接触', ''], nwell: ['N 阱', ''],
}
/** The holes: how tall they are (true scale), so the height of the whole stack can be added up. */
const HOLE_SPAN: Partial<Record<string, [string, string]>> = {
  licon: ['有源区', 'li1'], pcon: ['多晶硅', 'li1'], mcon: ['li1', 'met1'], via1: ['met1', 'met2'], via2: ['met2', 'met3'], via3: ['met3', 'met4'], via4: ['met4', 'met5'],
}
const SPAN_EN: Record<string, string> = { 有源区: 'active area', 多晶硅: 'poly' }
const um = (v: number) => `${Number(v.toFixed(3))} µm`
function named(id: string): PickHit {
  const [title, note] = NAMES[id] ?? [id, '']
  const span = HOLE_SPAN[id]
  if (id === 'licon') {
    // Drawn after the extraction model (from the field-oxide top); the ruler and SkyWater's
    // cross-section measure it from the silicon surface. The tag gives both, each with its source.
    const drawn = um(STACK.licon.z1 - STACK.licon.z0), section = um(LICON_ON_ACTIVE_SECTION)
    return {
      id, title, note: `画面里高 ${drawn}（提取模型）；SkyWater 剖面图从硅表面量到 li1 是 ${section}`,
      en: { note: `Drawn ${drawn} tall (extraction model); SkyWater’s cross-section has ${section} from the silicon to li1` },
    }
  }
  if (span) {
    const [z0, z1] = bounds(id)
    const [from, to] = span
    const word = (w: string) => (/^[a-z]/.test(w) ? ` ${w} ` : w)
    return {
      id, title, note: `高 ${um(z1 - z0)}：从${word(from)}到 ${to}`,
      en: { note: `${um(z1 - z0)} tall: ${SPAN_EN[from] ?? from} to ${to}` },
    }
  }
  return { id, title, note: note || undefined }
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

/** `z:<µm>` asks the scene where the tap's ray crosses that height (see `topOf`). */
const PROBE = 'z:'
const probe = (z: number) => `${PROBE}${z}`
/** Height (µm, true scale) of a layer's top face; `z:<µm>` is any height. */
export function topOf(id: string) {
  if (id.startsWith(PROBE)) return Number(id.slice(PROBE.length))
  if (id === 'pcon') return STACK.licon.z1
  const layer = STACK[id as LayerId]
  return layer ? layer.z1 : LICON_ON_POLY_Z0
}
function bounds(id: string): [number, number] {
  if (id === 'pcon') return [LICON_ON_POLY_Z0, STACK.licon.z1]
  const layer = STACK[id as LayerId]
  return layer ? [layer.z0, layer.z1] : [SURFACE, SURFACE]
}

/** The tap's ray in the layout frame at true scale: x, y (µm) and height z (µm). It starts at the
 * camera and runs down: P(t) = o + t·d, with d.z = −1 (t is the descent in µm). */
type Ray = { o: [number, number, number]; d: [number, number, number] }
type PointAt = (id: string) => [number, number] | null
export function traceRay(pointAt: PointAt): Ray | null {
  // The scene only answers for heights in front of the camera: a ray that never comes down finds nothing.
  const a = pointAt(probe(0)), b = pointAt(probe(-1))
  if (!a || !b) return null
  // The camera's height: the highest plane still in front of it.
  let lo = 0, hi = 16
  while (pointAt(probe(hi)) && hi < 1e7) { lo = hi; hi *= 4 }
  if (hi >= 1e7) return null
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2
    if (pointAt(probe(mid))) lo = mid
    else hi = mid
  }
  const zc = lo
  const sx = b[0] - a[0], sy = b[1] - a[1]
  return { o: [a[0] - sx * zc, a[1] - sy * zc, zc], d: [sx, sy, -1] }
}
const at = (ray: Ray, t: number): [number, number, number] => [ray.o[0] + ray.d[0] * t, ray.o[1] + ray.d[1] * t, ray.o[2] - t]

/** Ray against a prism: a convex outline (half-planes nx·x + ny·y ≤ c) between heights z0 and z1.
 * Returns the entry (t) and whether it came in through the top, or null. */
type Plane = [number, number, number]
function enter(ray: Ray, planes: Plane[], z0: number, z1: number, grow: number): { t: number; out: number; top: boolean } | null {
  // Heights: z = o.z − t, inside for t in [o.z − z1, o.z − z0].
  let t0 = Math.max(0, ray.o[2] - z1), t1 = ray.o[2] - z0
  let top = ray.o[2] - z1 >= 0
  if (t0 > t1) return null
  for (const [nx, ny, c] of planes) {
    const reach = c + grow * Math.hypot(nx, ny)
    const start = nx * ray.o[0] + ny * ray.o[1] - reach
    const rate = nx * ray.d[0] + ny * ray.d[1]
    if (Math.abs(rate) < 1e-12) { if (start > 0) return null; continue }
    const t = -start / rate
    if (rate < 0) { if (t > t0) { t0 = t; top = false } } else if (t < t1) t1 = t
    if (t0 > t1) return null
  }
  return { t: t0, out: t1, top }
}
/** The four sides of a trapezoid record (span0, span1, a0, a1, b0, b1) as half-planes. */
function trapPlanes(d: ArrayLike<number>, i: number, axis: 'h' | 'v'): Plane[] {
  const s0 = d[i], s1 = d[i + 1], a0 = d[i + 2], a1 = d[i + 3], b0 = d[i + 4], b1 = d[i + 5]
  const k0 = (b0 - a0) / Math.max(1e-9, s1 - s0), k1 = (b1 - a1) / Math.max(1e-9, s1 - s0)
  // In (u, v) = (across, along the span): v ≥ s0, v ≤ s1, u ≥ a0 + k0 (v − s0), u ≤ a1 + k1 (v − s0).
  const uv: [number, number, number][] = [[0, -1, -s0], [0, 1, s1], [-1, k0, -a0 + k0 * s0], [1, -k1, a1 - k1 * s0]]
  return axis === 'h' ? uv : uv.map(([nu, nv, c]) => [nv, nu, c])
}
function postPlanes(x: number, y: number, s: number): Plane[] {
  return [[-1, 0, -x], [1, 0, x + s], [0, -1, -y], [0, 1, y + s]]
}

/** Out at the whole die and its corner the scene leaves out the front end and the smallest vias. */
const WIDE_HIDDEN = new Set(['nwell', 'diff', 'tap', 'poly', 'licon', 'pcon', 'li1', 'mcon', 'via1', 'via2', 'via3'])
/** Top to bottom: what a camera above sees first (also the order of ties). */
const ORDER = ['pad', 'met5', 'via4', 'met4', 'via3', 'met3', 'via2', 'met2', 'via1', 'met1', 'mcon', 'li1', 'licon', 'pcon', 'poly', 'diff', 'tap', 'nwell']
type Found = { id: string; t: number; x: number; y: number }

/** The nearest shape the ray meets, top faces and side walls alike. `grow` widens every outline
 * (µm), for taps on lines narrower than a pixel or a finger. */
function nearestShape(files: { corner: StackFile; cells: StackFile }, ray: Ray, shown: (id: string, x: number, y: number) => boolean, grow: number): Found | null {
  const cornerOrigin = files.corner.origin
  const wide = pickScene.shot === 'die' || pickScene.shot === 'corner'
  let best: Found | null = null
  for (const file of [files.cells, files.corner]) {
    const ox = file.origin[0] - cornerOrigin[0], oy = file.origin[1] - cornerOrigin[1]
    // The ray in this file's frame.
    const local: Ray = { o: [ray.o[0] - ox, ray.o[1] - oy, ray.o[2]], d: ray.d }
    for (const section of file.sections) {
      const id = section.layer
      if (!ORDER.includes(id) || (wide && WIDE_HIDDEN.has(id))) continue
      const [z0, z1] = bounds(id)
      // Where the ray is while it passes this layer's heights: a box to reject shapes quickly.
      const ta = Math.max(0, local.o[2] - z1), tb = local.o[2] - z0
      if (tb < 0) continue
      const pa = at(local, ta), pb = at(local, tb)
      const minX = Math.min(pa[0], pb[0]) - grow, maxX = Math.max(pa[0], pb[0]) + grow
      const minY = Math.min(pa[1], pb[1]) - grow, maxY = Math.max(pa[1], pb[1]) + grow
      const d = section.data
      if (section.kind === 'post') {
        const s = section.size
        for (let i = 0; i < d.length; i += 2) {
          if (d[i] > maxX || d[i] + s < minX || d[i + 1] > maxY || d[i + 1] + s < minY) continue
          best = consider(best, id, local, enter(local, postPlanes(d[i], d[i + 1], s), z0, z1, grow), shown, ox, oy)
        }
      } else {
        const h = section.axis === 'h'
        for (let i = 0; i < d.length; i += 6) {
          const u0 = Math.min(d[i + 2], d[i + 4]), u1 = Math.max(d[i + 3], d[i + 5])
          const [x0, x1, y0, y1] = h ? [u0, u1, d[i], d[i + 1]] : [d[i], d[i + 1], u0, u1]
          if (x0 > maxX || x1 < minX || y0 > maxY || y1 < minY) continue
          best = consider(best, id, local, enter(local, trapPlanes(d, i, section.axis), z0, z1, grow), shown, ox, oy)
        }
      }
    }
  }
  return best
}
function consider(best: Found | null, id: string, ray: Ray, hit: { t: number; out: number } | null, shown: (id: string, x: number, y: number) => boolean, ox: number, oy: number): Found | null {
  if (!hit) return best
  if (best && (hit.t > best.t + 1e-6 || (Math.abs(hit.t - best.t) <= 1e-6 && ORDER.indexOf(id) >= ORDER.indexOf(best.id)))) return best
  // Cut away (the close-up's terraces) or not built yet: look further along the ray while it is
  // still inside the same shape; a cut face shows where it leaves the cut.
  for (let k = 0; k <= 6; k++) {
    const t = hit.t + ((hit.out - hit.t) * k) / 6
    if (best && t > best.t + 1e-6) break
    const p = at(ray, t)
    if (shown(id, p[0] + ox, p[1] + oy)) return { id, t, x: p[0] + ox, y: p[1] + oy }
  }
  return best
}

const WINDOW = 640
const SI_NOTE: Partial<Record<Shot, [string, string]>> = {
  corner: ['上面的绝缘层画成透明玻璃', 'The insulator above is drawn as clear glass'],
}

/** The real 3D window: the nearest thing along the tap's ray, side walls included. Outside the
 * window the die picture answers; a ray into empty space or into the fog finds nothing (no tag).
 * In the scan, the films and the resist the scene adds for the step being shown come first, and
 * anything outside the scanned field is only there for orientation. */
export function pickStack(files: { corner: StackFile; cells: StackFile }, pointAt: PointAt, shown: (id: string, x: number, y: number) => boolean): PickHit {
  const ray = traceRay(pointAt)
  if (!ray) return NO_HIT
  const scene = pickScene
  const view = liveView()
  // World distance from the camera to a point on the ray (the scene stretches heights by exag).
  const far = (t: number) => t * Math.hypot(ray.d[0], ray.d[1], scene.exag)
  // About two pixels at that distance (a finger is wider).
  const pixel = view ? (2 * Math.tan(((view.camera.fov ?? 30) * Math.PI) / 360)) / Math.max(1, view.height) : 0.0008
  const grow = (t: number) => far(t) * pixel * (scene.coarse ? 9 : 2)
  const hidden = (t: number) => !!view?.fogFar && far(t) > view.fogFar * 0.92
  let found = nearestShape(files, ray, shown, 0) ?? nearestShape(files, ray, shown, grow(Math.max(0, ray.o[2] - SURFACE)))
  if (found && hidden(found.t)) found = null
  if (scene.shot === 'scan') {
    const process = scanCover(files, ray, found)
    if (process) return process
  }
  if (found) {
    if (scene.shot === 'scan' && !inside(found.x, found.y, FIELD)) return outsideField(found.id)
    // Where along the ray (layout µm, true height): handy for placing a label on what was tapped.
    return { ...named(found.id), at: [found.x, found.y, ray.o[2] - found.t] }
  }
  const tSurface = Math.max(0, ray.o[2] - SURFACE)
  const surface = at(ray, tSurface)
  if (surface[0] >= 0 && surface[0] <= WINDOW && surface[1] >= 0 && surface[1] <= WINDOW) {
    if (hidden(tSurface)) return NO_HIT
    if (scene.shot === 'scan' && !inside(surface[0], surface[1], FIELD)) return outsideField('si')
    const note = SI_NOTE[scene.shot]
    return note ? { id: 'si', title: '硅表面', note: note[0], en: { note: note[1] } } : { id: 'si', title: '硅表面', note: '层间绝缘没画' }
  }
  // Beyond the window: the rest of the die is the picture on the slab's top.
  if (ray.o[2] <= GLASS_TOP) return NO_HIT
  const tTop = ray.o[2] - GLASS_TOP
  if (hidden(tTop)) return NO_HIT
  const top = at(ray, tTop)
  return pickDie(top[0], top[1], DIE_PADS) ?? NO_HIT
}

function outsideField(id: string): PickHit {
  const [name] = NAMES[id] ?? ['硅表面', '']
  return {
    id: 'outside', title: '扫描区外（只作参考）', note: `${name} · 工序只在扫描区里演示`,
    en: { title: 'Outside the scanned field (for reference)', note: 'The steps are shown only inside the field' },
  }
}

/** The scan's own layers over the field: the blanket film being deposited, the resist on it, the
 * mask strip over the slit, and what each step behind the slit has left. Null: nothing of the
 * process is in the way, the layout itself answers. */
function scanCover(files: { corner: StackFile; cells: StackFile }, ray: Ray, found: Found | null): PickHit | null {
  const { phase, layer, slit } = pickScene
  if (!layer || !phase || phase === 'rise' || phase === 'card' || phase === 'pull' || phase === 'rewind') return null
  const level = STACK[layer]
  const first = (t: number) => !found || t <= found.t + 1e-6
  // The mask strip, high over the slit while it sweeps. It hangs over the latent image the slit has
  // just left, so a tap on it also says what is seen through it.
  let mask: PickHit | null = null
  if (phase === 'sweep') {
    const z = level.z1 + MASK.height
    const strip: Plane[] = [[-1, 0, -(slit - MASK.half - 1)], [1, 0, slit + MASK.half + 1], [0, -1, -(FIELD[1] - 2)], [0, 1, FIELD[3] + 2]]
    const hit = enter(ray, strip, z - 0.45, z, 0)
    if (hit && first(hit.t)) mask = {
      id: 'mask', title: '掩模（示意）', note: '铬挡光的地方 = 将来的导线',
      en: { title: 'Mask (illustrative)', note: 'Where the chrome blocks the light = the future wires' },
    }
  }
  const under = resistBelow(files, ray, found, level, layer, phase, slit)
  if (mask) {
    if (!under || under.id !== 'resist' || !under.note) return mask
    return { ...mask, note: `${mask.note}。透过它看到：${under.note}`, en: { ...mask.en, note: `${mask.en?.note}. Seen through it: ${under.en?.note ?? ''}` } }
  }
  return under
}
/** What the scan has left on the field under the ray: the film, the resist and what each step behind the slit did to it. */
function resistBelow(files: { corner: StackFile; cells: StackFile }, ray: Ray, found: Found | null, level: { z0: number; z1: number }, layer: BuildLayer, phase: ScanPhase, slit: number): PickHit | null {
  const field: Plane[] = [[-1, 0, -FIELD[0]], [1, 0, FIELD[2]], [0, -1, -FIELD[1]], [0, 1, FIELD[3]]]
  const first = (t: number) => !found || t <= found.t + 1e-6
  const aluminium = layer !== 'li1'
  const film = aluminium
    ? { title: '铝膜', note: '整片铺上的铝，还没有图形', en: { title: 'Aluminum film', note: 'A continuous film, not yet patterned' } }
    : { title: '氮化钛膜', note: '整片铺上的氮化钛，还没有图形', en: { title: 'Titanium nitride film', note: 'A continuous film, not yet patterned' } }
  const resist = (note: string, en: string): PickHit => ({ id: 'resist', title: '光刻胶（正性胶）', note, en: { title: 'Photoresist (positive)', note: en } })
  // Where the ray meets the top of the resist, and the top of the film.
  const onResist = phase === 'coat' || phase === 'sweep' ? enter(ray, field, level.z1, level.z1 + RESIST_THICKNESS, 0) : null
  const onFilm = enter(ray, field, level.z0, level.z1, 0)
  if (phase === 'deposit') return onFilm && first(onFilm.t) ? { id: 'film', ...film } : null
  if (!onResist || !first(onResist.t)) return null
  if (phase === 'coat') return resist('旋转铺开，整层一样厚', 'Spun on, the same thickness everywhere')
  // Behind the slit, at this distance: exposed, developed, etched, stripped.
  const p = at(ray, onResist.t)
  const behind = slit - p[0]
  if (behind < 0) return resist('光还没扫到这里', 'The light has not reached it yet')
  // Over a wire of this level, the mask's chrome kept the light off (positive resist).
  const wire = onLayer(files, layer, p[0], p[1])
  const { develop, etch, strip } = SCAN.fronts
  if (behind < develop) {
    return wire
      ? resist('没曝光：掩模的铬挡住了光', 'Unexposed: the mask chrome kept the light off')
      : resist('曝光过，留下潜像（显影前看不出图形）', 'Exposed: a latent image, invisible until developed')
  }
  if (wire && behind < strip) {
    return behind < etch
      ? resist('没曝光的胶留下，盖着将来的导线', 'The unexposed resist stays, over the future wires')
      : resist('还盖在刻好的导线上，下一步去掉', 'Still on the etched wires; stripped next')
  }
  if (behind < etch && onFilm && first(onFilm.t)) {
    return { id: 'film', title: film.title, note: '显影洗掉了上面的胶，等着刻蚀', en: { title: film.en.title, note: 'The resist above was developed away; next it is etched' } }
  }
  return null
}
function onLayer(files: { corner: StackFile; cells: StackFile }, id: string, x: number, y: number) {
  const cornerOrigin = files.corner.origin
  for (const file of [files.cells, files.corner]) {
    const fx = x - (file.origin[0] - cornerOrigin[0]), fy = y - (file.origin[1] - cornerOrigin[1])
    if (fx < 0 || fy < 0 || fx > file.size[0] || fy > file.size[1]) continue
    for (const section of file.sections) {
      if (section.layer !== id) continue
      const d = section.data
      if (section.kind === 'post') {
        for (let i = 0; i < d.length; i += 2) if (fx >= d[i] && fx <= d[i] + section.size && fy >= d[i + 1] && fy <= d[i + 1] + section.size) return true
        continue
      }
      const [u, v] = section.axis === 'h' ? [fx, fy] : [fy, fx]
      for (let i = 0; i < d.length; i += 6) {
        if (v < d[i] || v > d[i + 1]) continue
        const t = (v - d[i]) / Math.max(1e-6, d[i + 1] - d[i])
        if (u >= d[i + 2] + (d[i + 4] - d[i + 2]) * t && u <= d[i + 3] + (d[i + 5] - d[i + 3]) * t) return true
      }
    }
  }
  return false
}
