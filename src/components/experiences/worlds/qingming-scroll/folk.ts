import * as T from 'three'
import { Builder, Kind, type XYZ } from './builder'
import { HUE, basket } from './pieces'

/** Who is in the street. Each is one small figure mesh, drawn many times. */
export type FolkKind = 'worker' | 'scholar' | 'woman' | 'porter' | 'sack' | 'hat' | 'child' | 'sit' | 'lean' | 'haul' | 'wave' | 'rider'
export type BeastKind = 'donkey' | 'ox' | 'camel' | 'horse' | 'pig'
const SKIN = '#c79a72', HAIR = '#2b241f', TAU = Math.PI * 2

const shoe = (b: Builder, x: number, z: number) => { b.ink(HUE.dark); b.loft([[0, 0.04, 0.1, x, z + 0.045], [0.045, 0.042, 0.095, x, z + 0.04], [0.085, 0.034, 0.045, x, z]], 8, true) }
type Pose = { robe?: boolean; skirt?: boolean; arms?: 'swing' | 'front' | 'up' | 'hold' | 'fold' | 'push'; head?: 'cap' | 'hat' | 'bun' | 'cloth' | 'tuft'; sit?: boolean; lean?: number; beard?: boolean; belly?: number }
/** A figure 1.62 m tall, facing +z. */
function person(b: Builder, p: Pose): void {
  const hip = p.sit ? 0.48 : 0.86, up = hip + 0.02, lean = p.lean ?? 0, draw = () => {
    // Coat in the wearer's own colour (limb.w = 1).
    b.swing = [0, 0, 0, 1]; b.ink('#a0a0a0', Kind.Cloth, 1)
    const fat = p.belly ?? 1
    if (p.robe || p.skirt) { b.swing = [0.1, 0.9, 0, 1]; const low = p.sit ? 0.2 : 0.06; b.skin(14, 4, (u, w) => { const t = -u * TAU, k = 1 - w, fold = 1 + 0.07 * Math.cos(t * 5 + 1) * k, q = (0.163 + 0.085 * k ** 1.6) * fold * fat; return [Math.cos(t) * q, low + (up - low) * w, Math.sin(t) * q * 0.86] }, (u, w) => [u, w], (_, w) => 0.8 + 0.2 * w, true) }
    b.swing = [0, 0, 0, 1]; b.loft([[up - (p.robe || p.skirt || p.sit ? 0.02 : 0.36), 0.222 * fat, 0.185 * fat], [up, 0.16 * fat, 0.13 * fat], [up + 0.2, 0.165 * fat, 0.125 * fat], [up + 0.4, 0.185, 0.115], [up + 0.5, 0.12, 0.085], [up + 0.53, 0.055, 0.055]], 9)
    b.swing = [0, 0, 0, 0]; b.ink(HUE.dark, Kind.Cloth); b.loft([[up - 0.03, 0.168 * fat, 0.138 * fat], [up + 0.03, 0.168 * fat, 0.138 * fat]], 9)
    // Legs.
    if (!p.robe && !p.skirt) for (const s of [1, -1]) {
      const x = s * 0.08; b.ink('#bfae86', Kind.Cloth, 0.9)
      if (p.sit) { b.tube([[x, hip, 0], [x, hip, 0.36], [x, 0.08, 0.4]], 0.075, 0.055, 6); shoe(b, x, 0.44) }
      else { b.swing = [0.55 * s, hip, 0, 0]; b.loft([[0.07, 0.042, 0.046, x], [0.2, 0.058, 0.062, x], [0.44, 0.09, 0.096, x], [hip, 0.096, 0.108, x]], 8); shoe(b, x, 0); b.swing = [0, 0, 0, 0] }
    } else if (!p.sit) for (const s of [1, -1]) { b.swing = [0.4 * s, 0.86, 0, 0]; shoe(b, s * 0.08, 0.02); b.swing = [0, 0, 0, 0] }
    // Arms.
    const y = up + 0.44, arm = (s: number, path: XYZ[], swing = 0) => { b.swing = [swing * s, y, 0, 1]; b.ink('#929292', Kind.Cloth); b.tube(path, 0.062, p.robe || p.skirt ? 0.095 : 0.055, 6); b.swing = [swing * s, y, 0, 0]; const e = path[path.length - 1]!; b.ink(SKIN, Kind.Skin); b.loft([[e[1] - 0.05, 0.02, 0.02, e[0], e[2]], [e[1], 0.04, 0.04, e[0], e[2] + 0.02], [e[1] + 0.05, 0.02, 0.02, e[0], e[2] + 0.02]], 6) }
    for (const s of [1, -1]) {
      const x = s * 0.17
      if (p.arms === 'front' || p.arms === 'fold') arm(s, [[x * 0.6, y + 0.02, 0], [x * 1.1, y - 0.06, 0.01], [x * 1.3, y - 0.25, 0.07], [s * (p.arms === 'fold' ? 0.03 : 0.1), y - 0.2, 0.25]])
      else if (p.arms === 'up') arm(s, s > 0 ? [[x, y, 0], [0.3, y + 0.16, 0.05], [0.27, y + 0.42, 0.12]] : [[x, y, 0], [-0.28, y - 0.2, 0.06], [-0.2, y - 0.16, 0.24]])
      else if (p.arms === 'hold') arm(s, s > 0 ? [[x, y, 0], [0.28, y - 0.06, 0.12], [0.2, y + 0.14, 0.26]] : [[x, y, 0], [x * 1.3, y - 0.24, 0], [x * 1.3, y - 0.44, 0.06]], s > 0 ? 0 : 0.5)
      else if (p.arms === 'push') arm(s, [[x, y, 0], [x * 1.2, y - 0.14, 0.2], [x * 0.9, y - 0.1, 0.48]])
      else arm(s, [[x * 0.6, y + 0.02, 0], [x * 1.12, y - 0.05, 0], [x * 1.32, y - 0.26, -0.01], [x * 1.28, y - 0.46, 0.06]], -0.5)
    }
    // Head: an oval, a brush of hair, two dots for eyes.
    b.swing = [0, 0, 0, 0]; b.place(0, up + 0.515, 0, 0, () => { const h = 0; b.ink(SKIN, Kind.Skin); b.loft([[h, 0.045, 0.05], [h + 0.04, 0.07, 0.08, 0, 0.012], [h + 0.13, 0.087, 0.098, 0, 0.012], [h + 0.21, 0.078, 0.09], [h + 0.26, 0.03, 0.03]], 10, true)
    b.ink(SKIN, Kind.Skin, 0.86); b.loft([[h + 0.09, 0.013, 0.014, 0, 0.108], [h + 0.14, 0.006, 0.008, 0, 0.103]], 5)
    b.ink(HAIR); for (const s of [1, -1]) { b.box(s * 0.034, h + 0.142, 0.101, 0.02, 0.009, 0.012); b.box(s * 0.036, h + 0.168, 0.096, 0.032, 0.007, 0.01) }
    if (p.beard) b.loft([[h - 0.05, 0.008, 0.008, 0, 0.09], [h + 0.02, 0.03, 0.02, 0, 0.082], [h + 0.07, 0.036, 0.018, 0, 0.09]], 6)
    if (p.head === 'hat') { b.ink(HUE.mat, Kind.Mat); b.cone(0, h + 0.16, 0, 0.33, 0.17, 12, 0.2); b.ink(HUE.mat, Kind.Mat, 0.5); b.skin(12, 1, (u, w) => [Math.cos(u * TAU) * 0.32 * (1 - w * 0.9), h + 0.165 + w * 0.1, Math.sin(u * TAU) * 0.32 * (1 - w * 0.9)]) }
    else if (p.head === 'bun') { b.ink(HAIR); b.loft([[h + 0.1, 0.092, 0.075, 0, -0.03], [h + 0.2, 0.098, 0.1, 0, -0.012], [h + 0.27, 0.06, 0.06], [h + 0.29, 0.035, 0.035], [h + 0.34, 0.062, 0.05], [h + 0.41, 0.02, 0.02]], 9, true) }
    else if (p.head === 'tuft') { b.ink(HAIR); b.loft([[h + 0.17, 0.085, 0.095], [h + 0.24, 0.055, 0.06], [h + 0.27, 0.01, 0.01]], 8); for (const s of [1, -1]) b.loft([[h + 0.2, 0.025, 0.025, s * 0.07], [h + 0.26, 0.036, 0.036, s * 0.085], [h + 0.3, 0.012, 0.012, s * 0.09]], 6) }
    else if (p.head === 'cloth') { b.ink('#4a4a44', Kind.Cloth); b.loft([[h + 0.14, 0.092, 0.102, 0, 0.002], [h + 0.2, 0.094, 0.1], [h + 0.27, 0.06, 0.066, 0, -0.01], [h + 0.31, 0.03, 0.035, 0, -0.03]], 9, true) }
    else { b.ink(HAIR); b.loft([[h + 0.14, 0.09, 0.1, 0, -0.002], [h + 0.2, 0.09, 0.098], [h + 0.25, 0.08, 0.075, 0, -0.012], [h + 0.34, 0.076, 0.06, 0, -0.034], [h + 0.36, 0.05, 0.04, 0, -0.036]], 9, true); for (const s of [1, -1]) b.tube([[s * 0.03, h + 0.17, -0.09], [s * 0.1, h + 0.1, -0.15], [s * 0.13, h - 0.02, -0.15]], 0.014, 0.01, 4) }
    }, 1.13)
  }
  if (lean) b.place(0, 0, 0, 0, draw, 1, lean); else draw()
}
const make = (draw: (b: Builder) => void) => (coarse = false) => { const b = new Builder(true, coarse); draw(b); b.swing = [0, 0, 0, 0]; return b }
export const FOLK: Record<FolkKind, (coarse?: boolean) => Builder> = {
  worker: make(b => person(b, { arms: 'swing', head: 'cloth' })),
  scholar: make(b => person(b, { robe: true, arms: 'fold', head: 'cap', beard: true, belly: 1.08 })),
  woman: make(b => person(b, { skirt: true, arms: 'front', head: 'bun' })),
  porter: make(b => { person(b, { arms: 'hold', head: 'cloth' }); b.ink(HUE.pale); b.tube([[0.2, 1.34, 1.0], [0.19, 1.4, 0], [0.2, 1.34, -1.0]], 0.024, 0.024, 5); for (const s of [1, -1]) { b.ink(HUE.dark); for (const k of [-0.14, 0.14]) b.tube([[0.2, 1.33, s * 0.95], [0.2 + k, 0.55, s * 0.95]], 0.008, 0.008, 3); basket(b, 0.2, 0.22, s * 0.95, 0.25, s > 0 ? '#95935c' : '#b98a43') } }),
  sack: make(b => { person(b, { arms: 'hold', head: 'cloth', lean: 0.2 }); b.ink(HUE.cloth, Kind.Cloth); b.skin(8, 4, (u, w) => { const t = u * TAU, k = Math.sin(Math.max(0.1, w) * Math.PI * 0.93) ** 0.5; return [0.14 + Math.sin(t) * 0.2 * k, 1.6 + Math.cos(t) * 0.18 * k, (0.5 - w) * 0.95 + 0.2] }, undefined, undefined, true) }),
  hat: make(b => { person(b, { arms: 'hold', head: 'hat' }); b.ink(HUE.old); b.tube([[0.2, 0.02, 0.36], [0.2, 1.6, 0.24]], 0.016, 0.014, 5) }),
  child: make(b => b.place(0, 0, 0, 0, () => person(b, { arms: 'up', head: 'tuft' }), 0.66)),
  sit: make(b => person(b, { sit: true, arms: 'front', head: 'cloth', beard: true })),
  lean: make(b => person(b, { arms: 'push', head: 'cloth', lean: 0.42 })),
  haul: make(b => person(b, { arms: 'front', head: 'cloth', lean: 0.52 })),
  wave: make(b => person(b, { arms: 'up', head: 'cloth' })),
  rider: make(b => b.place(0, 0.62, 0, 0, () => person(b, { sit: true, arms: 'front', head: 'cap', beard: true }))),
}
type Animal = { L: number; H: number; W: number; tone: string; neck: XYZ; head: number; ears: number; pack?: string; hump?: boolean; horns?: boolean; mane?: boolean; snout?: number }
function beast(b: Builder, a: Animal): void {
  const { L, H, W } = a, leg = H * 0.52
  b.swing = [0, 0, 0, 0]; b.ink(a.tone, Kind.Skin)
  b.skin(10, 10, (u, w) => { const t = u * TAU, k = Math.sin((0.004 + w * 0.992) * Math.PI) ** 0.4 * (1 - 0.1 * Math.sin(w * Math.PI)), h = a.hump ? 1 + 0.55 * Math.max(0, Math.sin(w * Math.PI * 3.4 - 1)) * Math.max(0, Math.sin(t)) : 1; return [-Math.cos(t) * W / 2 * k, leg + H * 0.23 + Math.sin(t) * H * 0.24 * k * h, (w - 0.5) * L] }, undefined, undefined, true)
  const n0: XYZ = [0, leg + H * 0.32, L * 0.42], n1: XYZ = [0, n0[1] + a.neck[1], n0[2] + a.neck[2]], mid: XYZ = [0, (n0[1] + n1[1]) / 2 + a.neck[0], (n0[2] + n1[2]) / 2 + (a.hump ? 0.16 : 0)]
  b.tube([n0, mid, n1], W * 0.33, W * 0.2, 7); b.tube([[0, n1[1] + 0.02, n1[2] - 0.05], [0, n1[1] - 0.02, n1[2] + a.head * 0.5], [0, n1[1] - 0.12, n1[2] + a.head]], W * 0.23, W * (a.snout ?? 0.13), 7)
  for (const s of [1, -1]) { b.beam([s * W * 0.13, n1[1] + 0.06, n1[2]], [s * W * 0.24, n1[1] + 0.06 + a.ears, n1[2] - 0.04], 0.05, 0.09); if (a.horns) { b.ink(HUE.dark); b.tube([[s * W * 0.12, n1[1] + 0.12, n1[2]], [s * W * 0.42, n1[1] + 0.26, n1[2] - 0.05], [s * W * 0.36, n1[1] + 0.46, n1[2] - 0.12]], 0.04, 0.012, 5); b.ink(a.tone, Kind.Skin) } }
  for (const [x, z, k] of [[1, 1, 1], [-1, 1, -1], [1, -1, -1], [-1, -1, 1]] as const) { b.swing = [0.42 * k, leg, 0, 0]; b.ink(a.tone, Kind.Skin, 0.88); b.loft([[0, W * 0.09, W * 0.1, x * W * 0.27, z * L * 0.34], [leg * 0.5, W * 0.1, W * 0.11, x * W * 0.27, z * L * 0.34], [leg * 1.08, W * 0.16, W * 0.21, x * W * 0.24, z * L * 0.32], [leg * 1.5, W * 0.13, W * 0.2, x * W * 0.14, z * L * 0.27]], 6) }
  b.swing = [0, 0, 0, 0]; b.ink(HUE.dark); b.tube([[0, leg + H * 0.35, -L * 0.48], [0, leg + H * 0.1, -L * 0.56], [0, leg - H * 0.1, -L * 0.54]], 0.035, 0.05, 5)
  if (a.mane) b.tube([[0, n1[1] + 0.1, n1[2] - 0.08], [mid[0], mid[1] + W * 0.3, mid[2] - 0.06], [0, n0[1] + W * 0.28, n0[2] - 0.15]], 0.04, 0.05, 5)
  if (a.pack) { b.ink(HUE.cloth, Kind.Cloth); b.box(0, leg + H * 0.49, 0, W * 0.9, 0.06, L * 0.5); for (const s of [1, -1]) { b.ink(a.pack, Kind.Mat); b.skin(8, 4, (u, w) => { const t = u * TAU, k = Math.sin((0.1 + 0.8 * w) * Math.PI) ** 0.4; return [s * W * 0.72 - Math.cos(t) * W * 0.3 * k, leg + H * 0.34 + Math.sin(t) * H * 0.24 * k, (w - 0.5) * L * 0.62] }, undefined, undefined, true) } }
}
export const BEASTS: Record<BeastKind, (coarse?: boolean) => Builder> = {
  donkey: make(b => beast(b, { L: 1.25, H: 1.15, W: 0.46, tone: '#7d7263', neck: [0.02, 0.32, 0.3], head: 0.42, ears: 0.24, pack: '#4a4036', mane: true })),
  horse: make(b => beast(b, { L: 1.6, H: 1.45, W: 0.54, tone: '#a08a6c', neck: [0.05, 0.52, 0.4], head: 0.5, ears: 0.13, mane: true })),
  ox: make(b => beast(b, { L: 1.9, H: 1.4, W: 0.72, tone: '#8a6a48', neck: [-0.02, 0.1, 0.42], head: 0.5, ears: 0.06, horns: true, snout: 0.17 })),
  camel: make(b => beast(b, { L: 1.9, H: 1.95, W: 0.68, tone: '#b08a55', neck: [-0.22, 0.62, 0.75], head: 0.48, ears: 0.07, hump: true, pack: '#8a5a3c' })),
  pig: make(b => beast(b, { L: 0.95, H: 0.66, W: 0.4, tone: '#4b423a', neck: [0, -0.02, 0.12], head: 0.3, ears: 0.05, snout: 0.16 })),
}

/** Undyed hemp, ash blue, tea, and now and then a stronger colour. */
export const DRESS = ['#d9c8a0', '#cdb98c', '#e2d4b0', '#8b9493', '#6f7f84', '#a88a5e', '#b59b72', '#7d6a52', '#8f7a78', '#59646a', '#9aa07e', '#a8573d', '#4f6678', '#e8ddc2', '#7f8d8a', '#c08a4e'].map(h => new T.Color(h))
export type Actor = { kind: FolkKind | BeastKind; x: number; y: number; z: number; turn: number; size: number; dress: number; phase: number; pace: number; /** On a boat, not on the street. */ ride?: boolean }
type Batch = { mesh: T.InstancedMesh; step: T.InstancedBufferAttribute; dress: T.InstancedBufferAttribute; n: number }
/** All the people and animals of the town: two instanced meshes a kind, one for close by and a simpler one for the rest. */
export class Crowd {
  readonly group = new T.Group(); readonly list: Actor[] = []; private kinds: { actors: Actor[]; near: Batch; far: Batch }[] = []
  add(kind: Actor['kind'], x: number, y: number, z: number, turn: number, dress = 0, pace = 0): Actor { const a: Actor = { kind, x, y, z, turn, size: 1, dress, phase: x * 1.7 + z, pace }; this.list.push(a); return a }
  build(material: T.Material): void {
    const batch = (g: T.BufferGeometry, n: number): Batch => {
      const mesh = new T.InstancedMesh(g, material, n), dress = new T.InstancedBufferAttribute(new Float32Array(n * 3), 3), step = new T.InstancedBufferAttribute(new Float32Array(n * 2), 2); g.setAttribute('aDress', dress); g.setAttribute('aStep', step)
      for (const a of [mesh.instanceMatrix, dress, step]) a.setUsage(T.DynamicDrawUsage); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; this.group.add(mesh); return { mesh, step, dress, n: 0 }
    }
    for (const kind of new Set(this.list.map(a => a.kind))) { const actors = this.list.filter(a => a.kind === kind), make = { ...FOLK, ...BEASTS }[kind]; this.kinds.push({ actors, near: batch(make().geometry(), Math.min(actors.length, 60)), far: batch(make(true).geometry(), actors.length) }) }
  }
  /** Writes positions; anyone far from the eye is left out. */
  update(eye: T.Vector3, reach: number, close: number): void {
    const m = new T.Matrix4(), q = new T.Quaternion(), up = new T.Vector3(0, 1, 0), p = new T.Vector3(), s = new T.Vector3()
    for (const { actors, near, far } of this.kinds) {
      near.n = far.n = 0
      for (const a of actors) {
        const d = (a.x - eye.x) ** 2 + (a.z - eye.z) ** 2; if (d > reach * reach || a.size === 0) continue
        const b = d + (a.y - eye.y) ** 2 < close * close && near.n < 60 ? near : far, c = DRESS[a.dress % DRESS.length]!; b.mesh.setMatrixAt(b.n, m.compose(p.set(a.x, a.y, a.z), q.setFromAxisAngle(up, a.turn), s.setScalar(a.size))); b.step.setXY(b.n, a.phase, Math.min(1, a.pace)); b.dress.setXYZ(b.n++, c.r, c.g, c.b)
      }
      for (const b of [near, far]) { b.mesh.count = b.n; b.mesh.visible = b.n > 0; b.mesh.instanceMatrix.needsUpdate = b.step.needsUpdate = b.dress.needsUpdate = true }
    }
  }
  dispose(): void { for (const { near, far } of this.kinds) for (const b of [near, far]) { b.mesh.geometry.dispose(); b.mesh.dispose() } }
}
