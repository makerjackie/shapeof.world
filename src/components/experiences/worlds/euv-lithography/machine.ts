/** The whole machine cut open, and the way of the light through it. Metres; the light is folded in the plane z = 0. */
import {
  AdditiveBlending, BackSide, BoxGeometry, BufferAttribute, BufferGeometry, Color, CylinderGeometry, DirectionalLight, DoubleSide, Group, HemisphereLight, InstancedBufferAttribute, InstancedMesh, LatheGeometry, Matrix4, Mesh, MeshStandardMaterial,
  Object3D, PCFShadowMap, PlaneGeometry, PointLight, Quaternion, ShaderMaterial, Shape, ShapeGeometry, SphereGeometry, Vector2, Vector3, type PerspectiveCamera, type Scene, type WebGLRenderer,
} from 'three'
import { createFigure } from './figure'
import { clamp, mix, seeded, smooth } from './math'
import { noise } from './noise'
import { createKit } from './parts'
import { along, entry, facing, plasma, sourceAxis, stops } from './path'
import type { Place, Size } from './places'
import { createStuffs, createSurroundings } from './studio'

export type Filling = 'vacuum' | 'air' | 'glass'
export type MachineReport = { at: number; playing: boolean; whole: boolean; filling: Filling; fields: number; rush: boolean }
const floor = -0.45, last = stops.length - 1, back = -0.72, front = 0.42
type P3 = readonly [number, number, number]

/** One exposure after another: the wafer creeps and steps, the mask runs back and forth four times as fast the other way. */
export const field = { wide: 0.026, long: 0.033, seconds: 0.17 } as const
export const fields = (() => {
  const all: { x: number; z: number }[] = [], r = 0.147
  for (let i = -5; i <= 5; i++) { const row: { x: number; z: number }[] = []; for (let j = -6; j <= 6; j++) { const x = i * field.long, z = (j + 0.5) * field.wide; if (Math.hypot(Math.max(0, Math.abs(x) - field.long * 0.22), Math.max(0, Math.abs(z) - field.wide * 0.22)) < r - 0.01) row.push({ x, z }) } if (i & 1) row.reverse(); all.push(...row) }
  return all
})()
export function stages(time: number) {
  const step = time / field.seconds, k = Math.floor(step) % fields.length, u = step - Math.floor(step), now = fields[k]!, before = fields[(k + fields.length - 1) % fields.length]!, way = k & 1 ? -1 : 1, over = field.long / 2 + 0.006, turn = 0.36
  const t = clamp(u / turn), e = t * t * (3 - 2 * t), v = clamp((u - turn) / (1 - turn)), swing = u < turn ? 1 + Math.sin(Math.PI * t) * 0.16 : 1 - 2 * v
  const q = -way * swing * over
  return { field: k, scan: u < turn ? 0 : v, wafer: { x: -(mix(before.x, now.x, e) + q), z: -mix(before.z, now.z, e) }, mask: q * 4, way }
}

export function createMachine(gl: WebGLRenderer, scene: Scene, detail: number) {
  const group = new Group(), stuffs = createStuffs(), around = createSurroundings(gl), kit = createKit(), random = seeded(11), trash: { dispose(): void }[] = [around, ...Object.values(stuffs)]
  gl.shadowMap.enabled = true; gl.shadowMap.type = PCFShadowMap
  const keep = <T extends { dispose(): void }>(one: T) => { trash.push(one); return one }

  // ---- the vacuum chamber: a ring of thick wall seen in section, and a ribbed wall behind
  const inner: [number, number][] = [[-2.44, 1.1], [-0.3, 1.1], [-0.3, 0.36], [2.5, 0.36], [2.5, 1.06], [1.78, 1.06], [1.78, 3.04], [-2.44, 3.04]], t = 0.075
  const outer: [number, number][] = [[-2.44 - t, 1.1 - t], [-0.3 - t, 1.1 - t], [-0.3 - t, 0.36 - t], [2.5 + t, 0.36 - t], [2.5 + t, 1.06 + t], [1.78 + t, 1.06 + t], [1.78 + t, 3.04 + t], [-2.44 - t, 3.04 + t]]
  const wall = (stuff: 'cast' | 'cut', z: number, thick: number) => { for (let i = 0; i < inner.length; i++) { const j = (i + 1) % inner.length; kit.plate(stuff, [outer[i]!, outer[j]!, inner[j]!, inner[i]!], z, thick, [], 0) } }
  wall('cast', back, front - back); wall('cut', front, 0.004)
  kit.plate('cast', inner, back - 0.03, 0.03, [], 0)
  for (let x = -2.2; x < 1.7; x += 0.42) kit.box('dark', [x, x < -0.3 ? 2.07 : 1.72, back + 0.02], [0.035, x < -0.3 ? 1.9 : 2.6, 0.05], 0.006)
  for (const y of [1.5, 2.3, 2.9]) kit.box('dark', [-0.33, y, back + 0.018], [4.2, 0.035, 0.045], 0.006)
  for (const [x, y, r] of [[-1.99, 2.6, 0.1], [-1.99, 1.9, 0.075], [-0.32, 2.6, 0.08], [1.56, 2.62, 0.1], [1.56, 1.4, 0.075], [-1.57, 1.9, 0.07], [2.1, 0.72, 0.1]] as const) { kit.flange('steel', [x, y, back + 0.004], [0, 0, 1], r, r * 0.62, 0.022, 14); kit.rod('black', [x, y, back + 0.002], [0, 0, 1], 0.012, r * 0.62) }

  // ---- mirrors
  const coated = (i: number, deep = 1, bowl = 0.05) => {
    const s = stops[i]!, face = facing(i), axis: P3 = [face.x, face.y, 0], at: P3 = [s.x, s.y, 0], r = s.wide * 1.08, R = r + 0.022, thick = 0.045 + s.wide * 0.26, dip = r * bowl, scale: P3 = [1, 1, deep]
    const curve = Array.from({ length: 9 }, (_, k) => { const q = 1 - k / 8; return [r * q, dip * (q * q - 1) + dip * 0.5] as const })
    kit.turn('glass', at, axis, [[0, -thick], [R - 0.006, -thick], [R, -thick + 0.006], [R, dip * 0.5 - 0.005], [R - 0.005, dip * 0.5], ...curve], 72, scale)
    if (s.id !== 'field' && s.id !== 'pupil') kit.turn('coat', at, axis, curve.map(([a, b]) => [a, b + 0.0012] as const), 72, scale)
    kit.turn('steel', at, axis, [[R + 0.004, -thick * 0.85], [R + 0.03, -thick * 0.85], [R + 0.03, -thick * 0.35], [R + 0.004, -thick * 0.35], [R + 0.004, -thick * 0.85]], 72, scale)
    const side = new Vector3(face.y, -face.x, 0), up = new Vector3(face.x, face.y, 0)
    for (const a of [-0.9, 0.9, Math.PI]) { const p = new Vector3(s.x, s.y, 0).addScaledVector(side, Math.sin(a) * (R + 0.022)).addScaledVector(up, -thick * 0.62); p.z = -Math.cos(a) * (R + 0.022) * deep; if (p.z > 0) continue; kit.rod('dark', [p.x, p.y, p.z], [-face.x, -face.y, 0], thick * 0.5 + 0.05, 0.017); kit.rod('copper', [p.x - face.x * (thick * 0.5 + 0.05), p.y - face.y * (thick * 0.5 + 0.05), p.z], [-face.x, -face.y, 0], 0.018, 0.012); kit.strut('steel', [p.x, p.y, p.z], [p.x + side.x * Math.sin(a) * 0.05 - face.x * 0.07, p.y + side.y * Math.sin(a) * 0.05 - face.y * 0.07, back + 0.05], 0.011) }
    return { at, axis, r, dip }
  }
  stops.forEach((s, i) => { if (i > entry && i < last && s.id !== 'mask') coated(i, s.id === 'shrink' ? 1.12 : 1, s.id === 'field' || s.id === 'pupil' ? 0.02 : 0.09) })
  // The two mirrors made of hundreds of little ones.
  const tiles = (i: number, shape: BufferGeometry, spots: [number, number][], loose: number) => {
    const s = stops[i]!, face = facing(i), turn = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), new Vector3(face.x, face.y, 0)), mesh = new InstancedMesh(keep(shape), stuffs.coat, spots.length), m = new Matrix4(), q = new Quaternion(), p = new Vector3(), one = new Vector3(1, 1, 1), axis = new Vector3()
    spots.forEach(([x, z], k) => { axis.set(random() - 0.5, 0, random() - 0.5).normalize(); q.setFromAxisAngle(axis, random() * loose).premultiply(turn); p.set(x, 0.006, z).applyQuaternion(turn); m.compose(p.add(new Vector3(s.x, s.y, 0)), q, one); mesh.setMatrixAt(k, m) }); group.add(mesh)
  }
  const field_: [number, number][] = [], pupil_: [number, number][] = [], fr = stops[2]!.wide * 1.02, pr = stops[3]!.wide * 1.02
  for (let a = -5; a <= 5; a++) for (let b = -26; b <= 26; b++) { const x = b * 0.0092, z = a * 0.0435; if (Math.hypot(x, Math.abs(z) + 0.012) < fr) field_.push([x, z]) }
  for (let a = -16; a <= 16; a++) for (let b = -18; b <= 18; b++) { const x = (b + (a & 1) * 0.5) * 0.0118, z = a * 0.0102; if (Math.hypot(x, z) < pr) pupil_.push([x, z]) }
  tiles(2, new BoxGeometry(0.0082, 0.007, 0.0415), field_, 0.09); tiles(3, new CylinderGeometry(0.0053, 0.0053, 0.008, 12), pupil_, 0.12)
  // The frame that holds the six mirrors of the projection optics.
  kit.plate('white', [[0.02, 1.14], [0.36, 1.14], [0.36, 0.86], [1.1, 0.86], [1.56, 1.5], [1.56, 2.6], [0.24, 2.6], [0.02, 2.2]], back + 0.1, 0.045, [[0.5, 2.36, 0.14], [0.62, 1.42, 0.17], [1.32, 2.1, 0.12], [0.95, 1.86, 0.12], [0.3, 1.9, 0.1], [1.2, 1.5, 0.08], [0.95, 2.36, 0.12]], 0.006)
  for (const [x, y] of [[0.06, 1.2], [0.42, 0.92], [1.06, 0.92], [1.5, 1.55], [1.5, 2.54], [0.28, 2.54]] as const) kit.rod('copper', [x, y, back + 0.14], [0, 0, 1], 0.03, 0.022)

  // ---- the light source, cut in half along its axis
  const A: P3 = [sourceAxis.x, sourceAxis.y, 0], C = stops[0]!, on = (h: number, r = 0, z = 0): P3 => [C.x + sourceAxis.x * h + sourceAxis.y * r, C.y + sourceAxis.y * h - sourceAxis.x * r, z]
  const half = (stuff: 'cast' | 'steel' | 'coat' | 'dark' | 'cut', profile: [number, number][]) => { const shape = new LatheGeometry(profile.map(([r, h]) => new Vector2(r, h)), 56, Math.PI / 2, Math.PI); kit.add(stuff, shape, kit.turned([C.x, C.y, 0], A)) }
  const section = (outline: [number, number][], stuff: 'cut' | 'steel' = 'cut') => { for (const s of [1, -1]) { const shape = new ShapeGeometry(new Shape(outline.map(([r, h]) => new Vector2(r * s, h)))); if (s < 0 !== area(outline) < 0) { const n = shape.attributes.normal!; for (let k = 0; k < n.count; k++) n.setXYZ(k, 0, 0, 1) } kit.add(stuff, shape, kit.turned([C.x, C.y, 0.001], A)) } }
  const area = (o: [number, number][]) => o.reduce((sum, [x, y], k) => { const [u, v] = o[(k + 1) % o.length]!; return sum + x * v - u * y }, 0)
  const skin: [number, number][] = [[0.4, -0.1], [0.4, 0.52], [0.115, 1.6], [0.115, 1.7], [0.15, 1.7], [0.15, 1.62], [0.436, 0.535], [0.436, -0.1]]
  half('cast', [...skin, skin[0]!]); section(skin)
  for (let h = 0.6; h < 1.5; h += 0.075) { const r = 0.4 - (h - 0.52) * 0.264; half('steel', [[r, h], [r - 0.045, h + 0.018], [r - 0.045, h + 0.022], [r, h + 0.006]]) }
  const bowl = (from: number, to: number, off: number) => Array.from({ length: 25 }, (_, k) => { const a = mix(from, to, k / 24), r = 0.36 / (1 + 0.8 * Math.cos(a)) + off; return [Math.sin(a) * r, 0.2 - Math.cos(a) * r] as [number, number] })
  half('coat', bowl(0.235, 1.34, 0)); const shell: [number, number][] = [...bowl(0.235, 1.34, 0.0015), ...bowl(0.235, 1.34, 0.032).reverse()]; half('steel', shell); section(shell)
  half('dark', [[0.436, -0.1], [0.12, -0.1], [0.12, -0.13], [0.46, -0.13], [0.46, -0.1]]); section([[0.12, -0.13], [0.46, -0.13], [0.46, -0.1], [0.12, -0.1]])
  kit.turn('steel', on(-1.6), A, [[0.07, 0], [0.07, 1.44], [0.1, 1.44], [0.1, 1.47]], 40); for (const h of [-0.2, -0.62]) kit.flange('steel', on(h), A, 0.115, 0.07, 0.022, 14)
  // Tin comes from the upper left, and what is not hit is caught at the lower right.
  const down: P3 = [sourceAxis.y, -sourceAxis.x, 0], up_: P3 = [-down[0], -down[1], 0], gun = (d: number) => on(0.2, -d)
  kit.rod('copper', gun(0.24), up_, 0.12, 0.006, 0.012); kit.rod('steel', gun(0.36), up_, 0.07, 0.03, 0.042); kit.rod('dark', gun(0.43), up_, 0.2, 0.06); kit.flange('steel', gun(0.45), up_, 0.095, 0.05, 0.02, 10); kit.rod('steel', gun(0.63), up_, 0.24, 0.078); kit.flange('steel', gun(0.87), up_, 0.1, 0.03, 0.022, 12); kit.rod('copper', gun(0.89), up_, 0.08, 0.02); for (let k = 0; k < 7; k++) kit.turn('copper', gun(0.655 + k * 0.03), up_, [[0.079, 0], [0.085, 0.004], [0.085, 0.012], [0.079, 0.016]], 32)
  kit.turn('steel', on(0.2, 0.28), down, [[0.026, 0], [0.034, 0], [0.04, 0.2], [0.04, 0.3], [0.03, 0.3], [0.026, 0]], 30); kit.rod('dark', on(0.2, 0.58), down, 0.18, 0.075); kit.flange('steel', on(0.2, 0.56), down, 0.105, 0.05, 0.02, 10)
  for (const [h, r] of [[0.75, 0.16], [0.2, -0.3], [1.15, -0.05]] as const) { const q = on(h, r, -0.42 + h * 0.12); kit.rod('steel', q, [0, 0, -1], 0.3, 0.1); kit.flange('steel', [q[0], q[1], q[2] - 0.02], [0, 0, -1], 0.13, 0.08, 0.02, 14); kit.rod('dark', [q[0], q[1], q[2] - 0.3], [0, 0, -1], 0.07, 0.075) }
  // Its cradle.
  for (const z of [-0.5, 0.02]) { kit.strut('cast', on(0.1, -0.5, z), [-3.95, floor, z], 0.032, 4); kit.strut('cast', on(0.05, 0.5, z), [-2.72, floor, z], 0.032, 4); kit.strut('cast', on(1.0, 0.33, z), [-2.42, 0.95, z], 0.026, 4) }
  kit.box('cast', [-3.35, floor + 0.05, -0.24], [1.5, 0.09, 0.66], 0.012); kit.flange('steel', [C.x + sourceAxis.x * -0.61, floor, 0], [0, 1, 0], 0.2, 0.09, 0.02, 12)
  kit.pipe('copper', [gun(0.95), [-4.2, 1.15, -0.1], [-4.32, 0.7, -0.5], [-4.3, 0.1, -0.8]], 0.012); kit.pipe('steel', [on(0.3, -0.42, -0.2), [-3.95, 0.8, -0.5], [-4.02, 1.4, -0.75], [-3.98, 2.2, -0.8]], 0.03); kit.pipe('steel', [on(0.95, 0.3, -0.25), [-2.42, 0.6, -0.6], [-2.4, 0.2, -0.8]], 0.024); kit.pipe('black', [gun(0.7), [-3.95, 1.05, 0.06], [-4.12, 0.5, 0], [-4.05, floor, -0.1]], 0.009); kit.pipe('black', [on(0.2, 0.74), [-2.45, -0.2, 0.05], [-2.4, floor, 0.02]], 0.011)

  // ---- the floor of the wafer chamber: a table of magnets on which the wafer stages float
  kit.box('cast', [1.1, 0.44, -0.15], [2.74, 0.12, 1.08], 0.01)
  const magnets: Matrix4[] = [], shades: number[] = []; for (let i = 0; i < 52; i++) for (let j = 0; j < 20; j++) { magnets.push(new Matrix4().makeTranslation(-0.22 + i * 0.0512, 0.512, -0.66 + j * 0.0512)); shades.push((i + j) & 1 ? 1 : (i & 1) ? 0.55 : 0.34) }
  const magnet = new InstancedMesh(keep(new BoxGeometry(0.0488, 0.03, 0.0488)), keep(new MeshStandardMaterial({ metalness: 0.85, roughness: 0.32 })), magnets.length); magnets.forEach((m, i) => { magnet.setMatrixAt(i, m); magnet.setColorAt(i, new Color('#a9b2c4').multiplyScalar(shades[i]!)) }); magnet.receiveShadow = true; group.add(magnet)
  // The pillar that measures the second wafer while the first one is exposed.
  kit.box('steel', [1.88, 0.98, -0.1], [0.34, 0.1, 0.5], 0.012); for (const [x, z] of [[1.8, -0.06], [1.88, 0.04], [1.96, -0.06], [1.88, -0.2]] as const) { kit.rod('dark', [x, 0.94, z], [0, -1, 0], 0.07, 0.03, 0.022); kit.rod('copper', [x, 0.875, z], [0, -1, 0], 0.012, 0.018) }
  // Rails of the mask stage.
  for (const z of [-0.27, 0.25]) { kit.box('steel', [0.08, 2.965, z], [1.5, 0.05, 0.07], 0.006); kit.box('dark', [0.08, 3.01, z], [1.6, 0.05, 0.11], 0.006) }
  for (let x = -0.62; x < 0.8; x += 0.062) kit.box('copper', [x, 3.005, -0.01], [0.04, 0.036, 0.36], 0.008)

  // ---- around it: base, pedestals, cabinets, pipes
  kit.box('cast', [1.1, 0.2, -0.15], [2.96, 0.17, 1.2], 0.02); for (const x of [-0.12, 1.1, 2.32]) for (const z of [-0.6, 0.3]) { kit.rod('dark', [x, floor + 0.05, z], [0, 1, 0], 0.5, 0.085); kit.rod('steel', [x, floor + 0.3, z], [0, 1, 0], 0.13, 0.105); kit.box('steel', [x, floor + 0.025, z], [0.3, 0.05, 0.3], 0.01) }
  for (const x of [-2.2, -1.35, -0.55]) { kit.box('cast', [x, 0.32, -0.45], [0.1, 1.45, 0.12], 0.01); kit.box('cast', [x, 0.32, 0.26], [0.1, 1.45, 0.12], 0.01); kit.strut('steel', [x, 0.05, 0.26], [x, 0.85, -0.45], 0.014) }
  kit.box('cast', [-1.38, floor + 0.05, -0.1], [2.0, 0.09, 0.95], 0.012); kit.box('white', [-1.32, 0.24, -0.62], [1.7, 1.0, 0.04], 0.01)
  for (let k = 0; k < 4; k++) { const x = -1.98 + k * 0.42; kit.box('white', [x, 0.12, 0.02], [0.36, 0.86, 0.5], 0.012); kit.box('dark', [x, 0.36, 0.272], [0.28, 0.2, 0.012], 0.006); for (let j = 0; j < 5; j++) kit.box('black', [x, -0.02 - j * 0.045, 0.272], [0.26, 0.014, 0.008], 0.003); kit.box('screen', [x - 0.1, 0.49, 0.274], [0.03, 0.01, 0.004], 0.002) }
  const rack = (x: number, w: number, h: number) => { kit.box('white', [x, floor + h / 2, -1.28], [w - 0.012, h, 0.62], 0.014); kit.box('black', [x, floor + h * 0.34, -0.966], [w * 0.72, h * 0.3, 0.008], 0.004); for (let j = 0; j < 9; j++) kit.box('dark', [x, floor + h * (0.215 + j * 0.031), -0.96], [w * 0.66, h * 0.012, 0.008], 0.002); kit.box('steel', [x + w * 0.38, floor + h * 0.62, -0.955], [0.014, 0.22, 0.02], 0.004); kit.box('screen', [x - w * 0.3, floor + h * 0.9, -0.965], [0.06, 0.012, 0.006], 0.002) }
  for (const [x, w, h] of [[-4.5, 0.62, 2.75], [-3.87, 0.62, 2.75], [-3.24, 0.62, 2.75], [-2.6, 0.62, 3.1], [2.96, 0.68, 2.6], [3.66, 0.68, 2.6]] as const) rack(x, w, h)
  kit.box('white', [-0.33, 3.32, -0.86], [4.4, 0.36, 0.3], 0.02); for (let x = -2.3; x < 1.8; x += 0.34) kit.box('dark', [x, 3.32, -0.705], [0.22, 0.16, 0.01], 0.004)
  for (const x of [-2.1, -1.2, -0.3, 0.6, 1.5]) { kit.pipe('steel', [[x, 3.5, -0.9], [x, 3.86, -0.92], [x + 0.18, 4.1, -1.02], [x + 0.18, 4.9, -1.05]], 0.07, 16) }
  for (let k = 0; k < 5; k++) kit.pipe(k % 2 ? 'copper' : 'steel', [[-4.7, 2.62 + k * 0.055, -0.9], [-2.5, 2.62 + k * 0.055, -0.86], [-2.44, 3.16 + k * 0.03, -0.62], [1.86, 3.16 + k * 0.03, -0.6], [1.95, 2.1 + k * 0.05, -0.62], [2.6, 1.3 + k * 0.05, -0.64], [3.9, 1.3 + k * 0.05, -0.85]], 0.014)
  // Wafers come in from the right, twenty-five to a box.
  kit.box('white', [2.98, 0.4, -0.16], [0.72, 1.7, 1.12], 0.02); kit.box('dark', [2.98, 0.86, 0.405], [0.46, 0.34, 0.012], 0.01); kit.box('screen', [2.98, 0.87, 0.412], [0.34, 0.2, 0.004], 0.004); kit.box('steel', [3.56, 0.36, -0.12], [0.46, 0.04, 0.5], 0.008); kit.box('white', [3.52, -0.05, -0.12], [0.36, 0.8, 0.42], 0.014)
  kit.box('amber', [3.56, 0.56, -0.12], [0.36, 0.33, 0.36], 0.03); kit.box('amber', [3.56, 0.735, -0.12], [0.16, 0.02, 0.16], 0.008); for (let k = 0; k < 25; k++) kit.rod('steel', [3.56, 0.425 + k * 0.01, -0.12], [0, 1, 0], 0.0011, 0.15, 0.15, 40)

  for (const { stuff, shape } of kit.join()) { const mesh = new Mesh(keep(shape), stuffs[stuff]); mesh.castShadow = stuff !== 'amber' && stuff !== 'screen'; mesh.receiveShadow = stuff !== 'screen'; if (stuff === 'amber') mesh.renderOrder = 4; if (stuff === 'coat') (stuffs.coat as MeshStandardMaterial).side = DoubleSide; group.add(mesh) }

  // ---- what moves: two wafers and the mask
  const waferPaint = keep(new ShaderMaterial({
    uniforms: { uNow: { value: 0 }, uScan: { value: 0 }, uShow: { value: 1 }, uGlow: { value: 1 } },
    vertexShader: /* glsl */ `attribute float order; varying float vOrder; varying vec2 vUv; varying vec3 vP, vN; void main() { vOrder = order; vUv = uv; vec4 p = modelMatrix * instanceMatrix * vec4(position, 1.); vP = p.xyz; vN = vec3(0., 1., 0.); gl_Position = projectionMatrix * viewMatrix * p; }`,
    fragmentShader: /* glsl */ `uniform float uNow, uScan, uShow, uGlow; varying float vOrder; varying vec2 vUv; varying vec3 vP, vN;
      vec3 rainbow(float x) { return clamp(vec3(abs(fract(x) * 6. - 3.) - 1., 2. - abs(fract(x) * 6. - 2.), 2. - abs(fract(x) * 6. - 4.)), 0., 1.); }
      void main() {
        vec3 v = normalize(cameraPosition - vP); float shift = dot(v.xz, vec2(1.7, .9)) + dot(vP.xz, vec2(1.1, 2.3)); vec3 bare = mix(vec3(.13, .15, .24), vec3(.34, .36, .48), pow(1. - v.y, 1.5));
        vec2 e = min(vUv, 1. - vUv); float street = smoothstep(.0, .035, min(e.x, e.y * 1.27)); vec2 cell = abs(fract(vUv * vec2(3., 4.)) - .5); street *= .82 + .18 * smoothstep(.5, .46, max(cell.x, cell.y));
        float done = vOrder < uNow ? 1. : vOrder > uNow ? 0. : step(vUv.x, uScan); done *= uShow;
        vec3 c = bare * (.55 + .5 * street) + rainbow(shift * 1.6) * vec3(.24, .2, .34) * (.25 + .75 * done) * street;
        c += vec3(.12, .05, .34) * done * street; if (abs(vOrder - uNow) < .5) c += uGlow * vec3(.5, .3, 1.5) * smoothstep(.10, .0, abs(vUv.x - uScan)) * uShow;
        gl_FragColor = vec4(c, 1.);
      }`,
  }))
  const waferStage = (withFields: boolean) => {
    const g = new Group(), k = createKit()
    k.box('white', [0, -0.044, 0], [0.4, 0.075, 0.4], 0.008); k.box('dark', [0, -0.115, 0], [0.5, 0.06, 0.48], 0.012); k.box('steel', [0, -0.03, 0.203], [0.36, 0.04, 0.006], 0.002); k.box('steel', [0.203, -0.03, 0], [0.006, 0.04, 0.36], 0.002); k.box('copper', [0, -0.15, 0], [0.42, 0.014, 0.4], 0.004)
    for (const s of [-1, 1]) for (const u of [-1, 1]) k.box('steel', [0.212 * s, -0.075, 0.2 * u], [0.05, 0.04, 0.05], 0.006); k.rod('steel', [0, -0.0062, 0], [0, 1, 0], 0.0042, 0.15, 0.15, 90)
    for (const { stuff, shape } of k.join()) { const mesh = new Mesh(keep(shape), stuffs[stuff]); mesh.castShadow = mesh.receiveShadow = true; g.add(mesh) }
    const cell = keep(new PlaneGeometry(field.long * 0.985, field.wide * 0.98)); cell.rotateX(-Math.PI / 2); const quads = new InstancedMesh(cell, withFields ? waferPaint : keep(waferPaint.clone()), fields.length), order = new Float32Array(fields.length)
    fields.forEach((f, i) => { quads.setMatrixAt(i, new Matrix4().makeTranslation(f.x, 0.0002, f.z)); order[i] = i }); cell.setAttribute('order', new InstancedBufferAttribute(order, 1)); g.add(quads); if (!withFields) (quads.material as ShaderMaterial).uniforms.uShow!.value = 0
    group.add(g); return g
  }
  const exposing = waferStage(true), measuring = waferStage(false)
  const maskStage = new Group(); { const k = createKit(), y = stops[6]!.y; k.box('white', [0, y + 0.036, 0], [0.32, 0.05, 0.3], 0.008); k.box('dark', [0, y + 0.092, 0], [0.5, 0.06, 0.44], 0.01); k.box('steel', [0, y + 0.13, 0.25], [0.46, 0.03, 0.09], 0.006); k.box('steel', [0, y + 0.13, -0.27], [0.46, 0.03, 0.09], 0.006); k.box('black', [0, y + 0.0045, 0], [0.152, 0.0064, 0.152], 0.001); k.box('coat', [0, y + 0.0008, 0], [0.134, 0.0012, 0.106], 0.0004); for (const { stuff, shape } of k.join()) { const mesh = new Mesh(keep(shape), stuffs[stuff]); mesh.castShadow = mesh.receiveShadow = true; maskStage.add(mesh) } maskStage.position.x = stops[6]!.x; group.add(maskStage) }

  // ---- someone to measure it by
  const suit = keep(createFigure(detail < 1 ? 0.016 : 0.0115)), figure = new Mesh(suit, keep(new MeshStandardMaterial({ vertexColors: true, roughness: 0.74, metalness: 0 }))); figure.position.set(3.02, floor, 0.98); figure.rotation.y = -Math.PI * 0.62; figure.castShadow = figure.receiveShadow = true; group.add(figure)

  // ---- the hall
  const ground = new Mesh(keep(new PlaneGeometry(40, 16)), keep(new MeshStandardMaterial({ color: '#8b8d92', roughness: 0.34, metalness: 0.1 }))); ground.rotation.x = -Math.PI / 2; ground.position.set(0, floor, 0.5); ground.receiveShadow = true; group.add(ground)
  ;(ground.material as MeshStandardMaterial).onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vTile;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvTile = position.xy / .6;')
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vTile;').replace('#include <color_fragment>', `#include <color_fragment>
      vec2 cell = abs(fract(vTile) - .5), hole = abs(fract(vTile * 15.) - .5); float wide = fwidth(vTile.x) * 15.; float seam = smoothstep(.5, .488, max(cell.x, cell.y));
      float dots = smoothstep(.27, .27 + max(.06, wide), length(hole)); float on_ = step(max(cell.x, cell.y), .43); diffuseColor.rgb *= mix(.4, 1., seam) * mix(1., mix(dots, .72, clamp(wide * 1.4, 0., 1.)), on_ * .75);`)
  }
  const hall = new Mesh(keep(new SphereGeometry(26, 32, 20)), keep(new ShaderMaterial({ side: BackSide, depthWrite: false, vertexShader: 'varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: /* glsl */ `varying vec3 vP;
    void main() { vec3 d = normalize(vP); float h = d.y, a = atan(d.x, -d.z); float panel = smoothstep(.49, .47, abs(fract(a * 3.4) - .5)); vec3 c = mix(vec3(.105, .058, .02), vec3(.43, .25, .088), exp(-pow((h - .10) * 4.2, 2.))) * (.70 + .30 * panel);
      c += vec3(1., .72, .36) * .9 * smoothstep(.012, .0, abs(h - .235 - .02 * cos(a * 3.))) * (.55 + .45 * cos(a * 1.2)); c *= smoothstep(-.32, .02, h) * .9 + .1; gl_FragColor = vec4(c, 1.); }` }))); hall.renderOrder = -5; group.add(hall)
  const key = new DirectionalLight('#fff3e2', 2.7); key.position.set(-3.6, 6.8, 5.2); key.target.position.set(-0.6, 0.8, 0); key.castShadow = true; key.shadow.mapSize.set(detail < 1 ? 1024 : 2048, detail < 1 ? 1024 : 2048); Object.assign(key.shadow.camera, { left: -5.5, right: 5.2, top: 4.2, bottom: -3.4, near: 1, far: 18 }); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.012; key.shadow.radius = 5
  const fill = new HemisphereLight('#ffe6c4', '#57507a', 0.68); group.add(key, key.target, fill)
  const violet = [new PointLight('#7a5cff', 0, 3.2, 1.7), new PointLight('#7a5cff', 0, 3.2, 1.7), new PointLight('#8a66ff', 0, 2.6, 1.6)]; violet[0]!.position.set(-1.2, 2.05, 0.2); violet[1]!.position.set(0.55, 1.95, 0.2); violet[2]!.position.copy(plasma).z = 0.12; group.add(...violet)

  // ---- the light itself: one soft body from mirror to mirror
  const points: number[] = [], normals: number[] = [], ways: number[] = [], index: number[] = [], n = 40
  for (let i = 0; i < last; i++) {
    const a = stops[i]!, b = stops[i + 1]!, dir = new Vector2(b.x - a.x, b.y - a.y).normalize(), across = new Vector2(dir.y, -dir.x), end = (k: number) => { const f = k === 0 ? sourceAxis : k === entry ? sourceAxis : facing(k), s = new Vector2(f.y, -f.x); return s.multiplyScalar(s.dot(across) < 0 ? -1 : 1) }, ea = end(i), eb = end(i + 1)
    const deep = (k: number) => { const s = stops[k]!; return s.id === 'mask' ? 0.05 : s.id === 'wafer' ? 0.013 : s.wide * (s.id === 'shrink' ? 1.1 : 1) }, from = points.length / 3, lift = i === 0 ? 0.03 : 0
    for (let m = 0; m <= 6; m++) for (let k = 0; k < n; k++) { const w = m / 6, t_ = k / n * Math.PI * 2, c = Math.cos(t_), s = Math.sin(t_), wa = a.wide, wb = b.wide, cross = i === entry ? 1 : 1; points.push(mix(a.x + ea.x * wa * c, b.x + eb.x * wb * c * cross, w) + dir.x * lift * (1 - w), mix(a.y + ea.y * wa * c, b.y + eb.y * wb * c, w) + dir.y * lift * (1 - w), mix(deep(i), deep(i + 1), w) * s); normals.push(across.x * c, across.y * c, s); ways.push(i + w) }
    for (let m = 0; m < 6; m++) for (let k = 0; k < n; k++) { const p = from + m * n + k, q = from + m * n + (k + 1) % n; index.push(p, q, p + n, q, q + n, p + n) }
  }
  const body = keep(new BufferGeometry()); body.setAttribute('position', new BufferAttribute(new Float32Array(points), 3)); body.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3)); body.setAttribute('way', new BufferAttribute(new Float32Array(ways), 1)); body.setIndex(index)
  const beam = keep(new ShaderMaterial({
    uniforms: { uFront: { value: last }, uClock: { value: 0 }, uStrength: { value: 1 } }, transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending,
    vertexShader: 'attribute float way; varying float vWay; varying vec3 vN, vP; void main() { vWay = way; vN = normal; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: /* glsl */ `${noise} uniform float uFront, uClock, uStrength; varying float vWay; varying vec3 vN, vP;
      void main() {
        vec3 v = normalize(cameraPosition - vP); float body = pow(abs(dot(normalize(vN), v)), 1.4); float hit = floor(vWay + 1e-4), t = fract(vWay);
        float power = pow(.7, max(0., hit - ${entry}.) * .62); float lit = smoothstep(uFront + .02, uFront - .02, vWay), lead = exp(-pow((vWay - uFront) / .11, 2.)) * step(uFront, ${last}. - .05);
        float dust = .78 + .44 * cloud(vP * 7. + vec3(0., 0., uClock * .25)) * cloud(vP * 19. - uClock * .2); float pulse = .9 + .1 * sin(vWay * 21. - uClock * 5.);
        vec3 c = mix(vec3(.16, .07, 1.), vec3(.34, .17, 1.), power) * (.14 + .56 * power) * lit * dust * pulse + vec3(.75, .6, 1.) * lead * .55;
        c += vec3(.10, .07, .3) * .10 * (1. - lit); gl_FragColor = vec4(c * body * uStrength, 1.);
      }`,
  }))
  const light = new Mesh(body, beam); light.renderOrder = 6; group.add(light)
  // The laser from below, the drops crossing it, and the spark where they meet.
  const red = keep(new ShaderMaterial({ transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending, uniforms: { uOn: { value: 1 } }, vertexShader: 'varying vec3 vN, vP; varying float vH; void main() { vH = position.y; vN = normalize(mat3(modelMatrix) * normal); vec4 p = modelMatrix * vec4(position, 1.); vP = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }', fragmentShader: 'uniform float uOn; varying vec3 vN, vP; varying float vH; void main() { float body = pow(abs(dot(normalize(vN), normalize(cameraPosition - vP))), 1.6); gl_FragColor = vec4(vec3(1., .03, .02) * body * .8 * uOn, 1.); }' }))
  const ray = new Mesh(keep(new CylinderGeometry(0.0015, 0.056, 0.3, 32, 1, true)), red); ray.position.copy(plasma).addScaledVector(new Vector3(sourceAxis.x, sourceAxis.y, 0), -0.15); ray.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), new Vector3(sourceAxis.x, sourceAxis.y, 0)); ray.renderOrder = 7; group.add(ray)
  const flare = keep(new ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: AdditiveBlending, uniforms: { uPower: { value: 1 }, uTint: { value: new Color(0.5, 0.36, 1) } }, vertexShader: 'varying vec2 vUv; void main() { vUv = uv * 2. - 1.; vec4 p = modelViewMatrix * vec4(0., 0., 0., 1.); p.xy += position.xy * length(modelMatrix[0].xyz); gl_Position = projectionMatrix * p; }', fragmentShader: 'uniform float uPower; uniform vec3 uTint; varying vec2 vUv; void main() { float r = length(vUv), e = smoothstep(1., .0, r); gl_FragColor = vec4((uTint * e * e * e * .9 + vec3(.9, .82, 1.) * exp(-r * r * 160.) * 3.) * uPower, 1.); }' }))
  const disc = keep(new PlaneGeometry(2, 2)), spark = new Mesh(disc, flare); spark.scale.setScalar(0.26); spark.position.copy(plasma); spark.renderOrder = 9; group.add(spark)
  const dots = new InstancedMesh(keep(new SphereGeometry(0.0022, 8, 6)), stuffs.steel, 26); group.add(dots)
  // A lens in the way, for those who want to try.
  const lens = new Mesh(keep(new SphereGeometry(0.17, 48, 24)), keep(new ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: 'varying vec3 vN, vP; void main() { vN = normalize(mat3(modelMatrix) * (normal / vec3(1., .04, 1.))); vec4 p = modelMatrix * vec4(position, 1.); vP = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }', fragmentShader: 'varying vec3 vN, vP; void main() { vec3 v = normalize(cameraPosition - vP), n = normalize(vN); float e = pow(clamp(1. - abs(dot(n, v)), 0., 1.), 2.2); float shine = pow(clamp(dot(reflect(-v, n), normalize(vec3(-.4, .75, .6))), 0., 1.), 40.); gl_FragColor = vec4(vec3(.5, .8, .95) * (.10 + e) + shine * 1.2, .16 + .7 * e + shine * .6); }' })))
  const where = entry + 0.42, lensAt = along(where); lens.scale.set(1, 0.17, 1); lens.position.copy(lensAt); { const d = new Vector3(stops[2]!.x - stops[1]!.x, stops[2]!.y - stops[1]!.y, 0).normalize(); lens.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), d) } lens.renderOrder = 8; lens.visible = false; group.add(lens)
  const glare = new Mesh(disc, keep(flare.clone())); glare.scale.setScalar(0.2); glare.position.copy(lensAt); glare.renderOrder = 9; glare.visible = false; group.add(glare)

  const state = { at: last as number, playing: false, whole: true, filling: 'vacuum' as Filling, time: 0, rush: false, run: 0 }
  const look = new Vector3(-0.5, 1.42, 0), eye = new Vector3(), holder = new Object3D(); let clock = 0
  const reach = () => state.filling === 'vacuum' ? last : state.filling === 'air' ? 0.004 : where
  const api = {
    group, near: 0.05, far: 60, corners: 0.22, state,
    seek(p: number) { state.at = clamp(p, 0, last); state.playing = false; state.whole = false },
    /** Lets the light run on from where it is, or from the start. */
    play(anew = false) { if (anew || state.at >= last - 0.01) state.at = 0; state.playing = true; state.whole = false },
    overview() { Object.assign(state, { whole: true, playing: false, at: last, filling: 'vacuum', rush: false }) },
    enter() { api.overview(); scene.environment = around.texture; scene.environmentIntensity = 0.8 },
    leave() { scene.environment = null },
    shot(size: Size) {
      if (state.whole) { look.set(size.upright ? -0.35 : -0.5, size.upright ? 1.3 : 1.42, 0); return { at: look, tall: size.upright ? 11.4 : size.low ? 4.9 : 5.6, yaw: size.upright ? 0.5 : 0.3, pitch: 0.1, x: size.upright ? 0.5 : 0.55, y: size.upright ? 0.54 : 0.5, fov: 30, pace: 1.7, turn: [0.75, 0.16, 0.6] as const, near: [-0.25, 1.5] as const } }
      const p = state.at, here = along(p), stop = Math.round(p), near = 1 - smooth(0.12, 0.5, Math.abs(p - stop)), small = stops[Math.min(last, stop)]!
      const tall = mix(2.15, small.id === 'wafer' ? 1.15 : small.id === 'mask' ? 1.35 : small.id === 'source' ? 1.6 : 1.55, near); look.lerp(here, 0.5).copy(here); if (small.id === 'source') look.lerp(plasma, near)
      return { at: look, tall: tall * (size.upright ? 1.32 : size.low ? 0.9 : 1), yaw: small.id === 'wafer' ? 0.42 : mix(0.42, 0.24, p / last), pitch: small.id === 'wafer' ? 0.36 : small.id === 'mask' ? -0.12 : small.id === 'field' || small.id === 'relay' && stop === 4 ? -0.06 : 0.16, x: size.upright ? 0.5 : 0.62, y: size.upright ? 0.52 : 0.48, fov: 34, pace: state.playing ? 2.6 : 3.2, turn: [0.75, 0.4, 0.8] as const, near: [-0.8, 1.2] as const }
    },
    update(delta: number, camera: PerspectiveCamera) {
      clock = (clock + delta) % 512; beam.uniforms.uClock!.value = clock; eye.copy(camera.position)
      if (state.playing) { const pace = state.at < entry ? 0.55 : 0.85; state.at = Math.min(last, state.at + delta * pace); if (state.at >= last) { state.playing = false; state.run = 0 } }
      else if (!state.whole && state.at >= last && state.run >= 0) { state.run += delta; if (state.run > 60) state.run = -1 }
      const far = reach(), shown = Math.min(state.at, far); beam.uniforms.uFront!.value = shown; beam.uniforms.uStrength!.value = state.whole ? 1.35 : 1.1
      const flick = 0.92 + 0.08 * Math.sin(clock * 9); flare.uniforms.uPower!.value = (state.filling === 'air' ? 0.5 : 1) * flick; lens.visible = glare.visible = state.filling === 'glass'; (glare.material as ShaderMaterial).uniforms.uPower!.value = shown >= where - 0.02 ? 0.8 * flick : 0
      violet[0]!.intensity = 2.3 * smooth(entry, entry + 1.4, shown); violet[1]!.intensity = 1.5 * smooth(6, 8, shown); violet[2]!.intensity = 1.1 * flick
      for (let i = 0; i < 26; i++) { const d = ((i / 26 + clock * 0.35) % 1) * 0.5 - 0.25; holder.position.set(plasma.x + down[0] * d, plasma.y + down[1] * d, 0); holder.scale.setScalar(d > 0.002 ? 0.001 : 1); holder.updateMatrix(); dots.setMatrixAt(i, holder.matrix) } dots.instanceMatrix.needsUpdate = true
      state.time += delta * (state.rush ? 1 : 0.09); const now = stages(state.time), w = stops[last]!
      exposing.position.set(w.x + now.wafer.x, w.y, now.wafer.z); measuring.position.set(1.88 + Math.sin(state.time * 1.7) * 0.05, w.y, -0.05 + Math.sin(state.time * 2.9) * 0.06); maskStage.position.x = stops[6]!.x + now.mask
      waferPaint.uniforms.uNow!.value = now.field; waferPaint.uniforms.uScan!.value = now.way > 0 ? now.scan : 1 - now.scan; waferPaint.uniforms.uGlow!.value = shown >= last - 0.02 && now.scan > 0 && now.scan < 1 ? 1 : 0
    },
    read(): MachineReport { return { at: state.at, playing: state.playing, whole: state.whole, filling: state.filling, fields: stages(state.time).field, rush: state.rush } },
    dispose() { scene.environment = null; for (const one of trash) one.dispose() },
  }
  return api satisfies Place & Record<string, unknown>
}
export type Machine = ReturnType<typeof createMachine>
