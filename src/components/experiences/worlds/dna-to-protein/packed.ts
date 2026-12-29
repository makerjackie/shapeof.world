/**
 * Haemoglobin: the finished chain finds its three partners, the cell fills up with more of the same, and with the
 * changed letter in both copies and little oxygen they hook onto one another and become fibres. Nanometres; the origin
 * is the one molecule that is followed from the ribosome.
 */
import * as T from 'three'
import type { Growth } from './growth'
import type { Pose, Vec } from './molecules'
import { dyes } from './palette'
import { pigment } from './press'
import { clamp, mix, rgb, soft, Spot } from './strand'

type Plan = { points: Float32Array; cell: number; poses: Record<'deoxy' | 'oxy', Pose[]>; strand: Pose[]; sixth: Vec; pocket: Vec }
/** One turn of a fibre in nanometres, and its strands: rows of 3, 4, 4 and 3 side by side. */
const PITCH = 270, ROWS = [3, 4, 4, 3], APART = 5.3
/** How far the slab reaches that is filled with molecules. */
const WIDE = 215, HIGH = 150
const rolls = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
/** Pushes whatever is closer than `least` apart, a few times over, so that a random crowd stands side by side without overlapping. */
function spread(list: number[][], least: number) {
  for (let round = 0; round < 9; round++) {
    const boxes = new Map<number, number[]>(), key = (x: number, y: number, z: number) => (Math.floor(x / least) + 200) * 160000 + (Math.floor(y / least) + 200) * 400 + Math.floor(z / least) + 200
    list.forEach((p, i) => { const k = key(p[0], p[1], p[2]), b = boxes.get(k); if (b) b.push(i); else boxes.set(k, [i]) })
    list.forEach((p, i) => {
      for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) for (const j of boxes.get(key(p[0] + x * least, p[1] + y * least, p[2] + z * least)) ?? []) {
        if (j <= i) continue; const q = list[j], dx = q[0] - p[0], dy = q[1] - p[1], dz = q[2] - p[2], l = Math.hypot(dx, dy, dz) || 0.01; if (l >= least) continue
        const k = (least - l) / l * 0.45; p[0] -= dx * k; p[1] -= dy * k; p[2] -= dz * k; q[0] += dx * k; q[1] += dy * k; q[2] += dz * k
      }
      p[2] = Math.min(3, Math.max(-44, p[2]))
    })
  }
}
/** Half a turn, so that the exchanged amino acids, both on the back of the molecule as it is filed, look at the eye. */
const FACING = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), Math.PI + 0.3)
/** The way all fibres here run. */
export const SLANT = 0.32

export class Packed {
  readonly group = new T.Group(); ready = false
  /** 0 before the partners come, 1 when all four chains are together. */ joined = 0
  /** How far the cell has filled up, how much of it has turned into fibres, how much oxygen there is. */
  fill = 0; hooked = 0; oxygen = 1; /** Share of the molecules with the changed amino acid. */ share = 0; /** How far to each side the picture reaches: whatever lies beyond is not drawn. */ reach = { x: 1e4, y: 1e4 }; private outer: { shape: T.InstancedBufferGeometry; far: number[] } | null = null
  /** Turn of the first half, so that the chain from the ribosome goes on in it without a jump. */
  readonly lay = new T.Quaternion(); private middle = new T.Vector3()
  private uniforms = { uFill: { value: 0 }, uHook: { value: 0 }, uTight: { value: 0 }, uGold: { value: 0 }, uSixth: { value: [new T.Vector3(), new T.Vector3()] }, uDyes: { value: [dyes.alpha, dyes.beta, dyes.haem, dyes.gold].map(rgb) }, uGrow: { value: 1 } }
  private bin: { dispose(): void }[] = []; private one: T.Mesh[] = []; private poses!: Record<'deoxy' | 'oxy', Spot[]>; private gone = false; private crowd: T.Mesh[] = []
  constructor(private growth: Growth, url: string, private small: boolean) { void this.build(url).catch(e => console.error(e)) }
  private async build(url: string) {
    const { growth, small, uniforms: U } = this, plan = await growth.facts<Plan>(url); if (this.gone) return
    this.poses = { deoxy: plan.poses.deoxy.map(Spot.of), oxy: plan.poses.oxy.map(Spot.of) }; const two = plan.poses.deoxy, mate = this.poses.deoxy[1], sixth = new T.Vector3(...plan.sixth); U.uSixth.value = [sixth, sixth.clone().applyQuaternion(mate.q).add(mate.p)]
    for (let i = 0; i < 147; i++) this.middle.add(this.p.set(plan.points[i * 3], plan.points[i * 3 + 1], plan.points[i * 3 + 2])); this.middle.divideScalar(147)
    const dye = 'col = uDyes[int(mod(vTone, 3.))] * (.95 + .1 * hash1(vMore + vHue.x)); float hot = step(vHue.y + .001, uGold) * smoothstep(uWide + .12, uWide, min(length(vOwn - uSixth[0]), length(vOwn - uSixth[1]))); if (hot > .5) { col = uDyes[3]; open = 1.; }', head = 'uniform vec3 uDyes[4], uSixth[2]; uniform float uGold, uWide;'
    // ---- the one that is followed: alpha and beta of each half apart, so that they can come together
    const fine = small ? { step: 0.24, blur: 0.17, level: 1.3 } : { step: 0.15, blur: 0.135, level: 1 }, [alpha, beta, haem] = await Promise.all(['alpha', 'beta', 'haem'].map(only => growth.grow({ url, group: 'half', only, look: only === 'haem' ? { ...fine, level: 0.8 } : fine }))); if (this.gone) return
    const own = pigment({ uniforms: { ...U, uWide: { value: 0.62 } }, head: `${head} uniform float uGrow;`, place: 'at -= out_ * (1. - uGrow) * .35; vId = 3000. + vTone + modelMatrix[3][0] * 0.;', dye }); this.bin.push(own)
    for (const shape of [beta, alpha, haem, beta, alpha, haem]) { const m = new T.Mesh(shape, own); m.frustumCulled = false; m.matrixAutoUpdate = false; this.group.add(m); this.one.push(m) }
    // ---- all the others: each has a place where it drifts, and a seat in a fibre
    const random = rolls(5), homes: number[] = [], seats: number[] = [], turns: number[] = [], strand = plan.strand.map(Spot.of), dir = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), SLANT).multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), Math.PI / 2)), at = new T.Vector3(), turn = new T.Quaternion(), roll = new T.Quaternion(), axis = new T.Vector3(0, 0, 1), wide = small ? 130 : WIDE, high = HIGH
    // Pairs of strands, half a step apart, wound around the middle of the fibre.
    const cross: { x: number; y: number; k: number }[] = []; ROWS.forEach((n, r) => { for (let i = 0; i < n; i++) cross.push({ x: (i - (n - 1) / 2) * APART, y: (r - 1.5) * APART * 0.87, k: i % 2 }) })
    const fibres: { y: number; z: number; phase: number; near: boolean }[] = []; for (let y = -high * 1.5, i = 0; y <= high * 1.5; y += 27 + random() * 5, i++) { fibres.push({ y, z: -13 - (i % 2) * 5 - random() * 3, phase: random() * 6, near: false }); if (!small || i % 2) fibres.push({ y: y + 14, z: -36 - random() * 5, phase: random() * 6, near: false }) }
    fibres.sort((a, b) => Math.abs(a.y) - Math.abs(b.y)); const lead = fibres.reduce((m, f) => Math.abs(f.y) + (f.z < -25 ? 99 : 0) < Math.abs(m.y) + (m.z < -25 ? 99 : 0) ? f : m); lead.y = 0; lead.z = -9.2
    const seat = (f: typeof lead, s: typeof cross[0], n: number) => { const z = (n + (s.k ? 0.5 : 0)) * plan.cell, a = f.phase + z / PITCH * Math.PI * 2; at.set(s.x, s.y, z).applyAxisAngle(axis, a); turn.copy(roll.setFromAxisAngle(axis, a)).multiply(strand[s.k].q); at.applyQuaternion(dir); turn.premultiply(dir); at.x += -Math.sin(SLANT) * f.y; at.y += Math.cos(SLANT) * f.y; at.z += f.z }
    for (const f of fibres) for (let n = -Math.ceil(wide * 1.25 / plan.cell); n <= wide * 1.25 / plan.cell; n++) for (const s of cross) {
      seat(f, s, n); if (Math.abs(at.x) > wide + 8 || Math.abs(at.y) > high + 8 || (f !== lead && at.z < f.z - 4.5)) continue
      const order = f === lead ? Math.abs(n) * 0.012 + random() * 0.03 : 0.16 + Math.hypot(f.y, n * plan.cell * 0.4) / (high * 2.2) * 0.42 + random() * 0.06
      seats.push(at.x, at.y, at.z, order); turns.push(turn.x, turn.y, turn.z, turn.w)
    }
    // Drifting, they fill the same slab about as tightly as in a red cell.
    const count = seats.length / 4, gap = Math.cbrt(wide * 2 * high * 2 * 44 / count), list: number[][] = []; for (let x = -wide; x < wide; x += gap) for (let y = -high; y < high; y += gap) for (let z = -42; z < 2; z += gap) list.push([x + random() * gap, y + random() * gap, z + random() * gap])
    spread(list, 5.7)
    // The nearest home for every seat, roughly: both sorted along the same line through the slab.
    const key = (x: number, y: number) => Math.floor((x + wide) / 26) * 1000 + y, order = Array.from({ length: count }, (_, i) => i).sort((a, b) => key(seats[a * 4], seats[a * 4 + 1]) - key(seats[b * 4], seats[b * 4 + 1])); list.sort((a, b) => key(a[0], a[1]) - key(b[0], b[1]))
    const near: number[] = [], away: number[] = [], room = (h: number[]) => Math.hypot(h[0], h[1], h[2] * 1.1) < 5.6; order.forEach((i, k) => { const h = list[Math.min(list.length - 1, Math.floor(k * list.length / count))]; homes[i * 4] = h[0]; homes[i * 4 + 1] = h[1]; homes[i * 4 + 2] = room(h) ? h[2] - 9 : h[2]; homes[i * 4 + 3] = random() * 900; ((Math.hypot(seats[i * 4], seats[i * 4 + 1]) < (small ? 26 : 36) && seats[i * 4 + 2] > -20) || (Math.hypot(h[0], h[1]) < (small ? 14 : 22) && h[2] > -24) ? near : away).push(i) })
    const place = /* glsl */`float s = iHome.w, on = uHook * (1.15) - iSeat.w; on = clamp(on / .1, 0., 1.); on = on * on * (3. - 2. * on);
      vec3 u = vec3(hash1(s), hash1(s + 1.3), hash1(s + 2.7)); vec4 q = vec4(sqrt(1. - u.x) * sin(6.2832 * u.y), sqrt(1. - u.x) * cos(6.2832 * u.y), sqrt(u.x) * sin(6.2832 * u.z), sqrt(u.x) * cos(6.2832 * u.z)); float a = uTime * (.1 + .25 * hash1(s + 5.)); vec3 w = normalize(vec3(hash1(s + 3.), hash1(s + 4.), hash1(s + 6.)) - .5) * sin(a); float c = cos(a); q = vec4(w * q.w + q.xyz * c + cross(w, q.xyz), c * q.w - dot(w, q.xyz));
      q = dot(q, iTurn) < 0. ? -q : q; q = normalize(mix(q, iTurn, on)); vec3 home = iHome.xyz + vec3(sin(uTime * (.5 + hash1(s)) + s), sin(uTime * (.4 + hash1(s + 1.)) + s * 2.), sin(uTime * (.45 + hash1(s + 2.)) + s * 3.)) * .7;
      float size = smoothstep(0., .07, uFill * 1.1 - .55 * hash1(s + 11.) - .45 * clamp(length(iHome.xy) / 220., 0., 1.)); vec3 p = mix(home, iSeat.xyz, on); at = p + spin(q, at) * size; out_ = spin(q, out_); if (size < .02) at = vec3(0., 0., -900.); vHue = vec4(s, hash1(s + 9.), 0., 0.); vId = 9000. + mod(floor(s * 7.), 2000.) * 6. + mod(vMore, 6.);`
    // The middle first, so that a close view can stop early.
    const span = (i: number) => Math.min(Math.max(Math.abs(homes[i * 4]) / 1.6, Math.abs(homes[i * 4 + 1])), Math.max(Math.abs(seats[i * 4]) / 1.6, Math.abs(seats[i * 4 + 1]))); away.sort((a, b) => span(a) - span(b))
    const some = async (which: number[], look: { step: number; blur: number; level: number }, spot: number) => {
      const shape = await growth.grow({ url, group: 'half', whole: true, copies: two, look }); if (this.gone) return
      const g = new T.InstancedBufferGeometry(); g.index = shape.index; for (const k of Object.keys(shape.attributes)) g.setAttribute(k, shape.getAttribute(k)); const pick = (from: number[]) => new T.InstancedBufferAttribute(new Float32Array(which.flatMap(i => from.slice(i * 4, i * 4 + 4))), 4); g.setAttribute('iHome', pick(homes)); g.setAttribute('iSeat', pick(seats)); g.setAttribute('iTurn', pick(turns)); g.instanceCount = which.length; if (which === away) this.outer = { shape: g, far: which.map(span) }
      const m = pigment({ uniforms: { ...U, uWide: { value: spot } }, attrs: 'in vec4 iHome, iSeat, iTurn;', head: `${head} uniform float uFill, uHook;`, place, dye }), mesh = new T.Mesh(g, m); mesh.frustumCulled = false; this.group.add(mesh); this.crowd.push(mesh); this.bin.push(g, m)
    }
    await some(near, small ? { step: 0.46, blur: 0.32, level: 2.3 } : { step: 0.36, blur: 0.27, level: 1.9 }, 0.8); await some(away, small ? { step: 1.35, blur: 0.8, level: 7.5 } : { step: 1.15, blur: 0.68, level: 6 }, 1.1); this.ready = true
  }
  /** `from` is where the chain hangs above the ribosome, seen from here. */
  step(dt: number, time: number, from: T.Vector3, still: boolean) {
    const U = this.uniforms, k = 1 - Math.exp(-dt * 2); U.uFill.value = this.fill; const goal = this.share === 1 ? this.hooked : 0; U.uHook.value = still || dt > 0.5 ? goal : U.uHook.value + clamp(goal - U.uHook.value, -dt * 0.5, dt * 0.5); U.uGold.value = this.share; U.uTight.value = mix(U.uTight.value, 1 - this.oxygen, k)
    if (this.outer) { const { shape, far } = this.outer, most = Math.max(this.reach.x / 1.6, this.reach.y); let a = 0, b = far.length; while (a < b) { const m = (a + b) >> 1; if (far[m] <= most) a = m + 1; else b = m } shape.instanceCount = a }
    for (const m of this.crowd) m.visible = this.fill > 0; if (!this.one.length) return
    const j = this.joined, D = this.poses.deoxy, O = this.poses.oxy, mate = soft((j - 0.1) / 0.34), pair = soft((j - 0.5) / 0.4), show = j > 0 && U.uHook.value < 0.02 || (j > 0 && U.uHook.value < 0.06); U.uGrow.value = soft(j / 0.1)
    // While it is being put together it turns from the way it hung to its own.
    this.one.forEach((m, i) => {
      m.visible = show && (i === 0 || j > 0.1); if (!m.visible) return; const half = i < 3 ? 0 : 1, kind = i % 3, s = this.a.copy(D[half]).toward(O[half], 1 - U.uTight.value), v = this.p.set(0, 0, 0)
      if (kind) { const off = 1 - (half ? 1 : mate); v.set(14 * off, 7 * off + (kind === 2 ? 5 * off : 0), -7 * off) } if (half) v.add(this.w.set(-20, 5, -8).multiplyScalar(1 - pair))
      s.p.add(v); const whole = this.whole.setFromAxisAngle(this.w.set(0.2, 1, 0.1).normalize(), Math.sin(time * 0.3) * 0.25 * soft(j * 2 - 1)).multiply(FACING), start = soft(j / 0.55); this.turned.copy(this.lay).slerp(whole, start); s.q.premultiply(this.turned); s.p.sub(this.w.copy(this.middle).multiplyScalar(1 - pair)).applyQuaternion(this.turned).add(this.w.copy(from).multiplyScalar(1 - soft(j))); s.matrix(m.matrix); m.matrixWorldNeedsUpdate = true
    })
  }
  private p = new T.Vector3(); private w = new T.Vector3(); private a = new Spot(); private whole = new T.Quaternion(); private turned = new T.Quaternion()
  dispose() { this.gone = true; for (const b of this.bin) b.dispose() }
}
