import * as T from 'three'

/** A skeleton of thirty-two joints, shared by everyone; animals use the same slots for their own joints. */
export type Rig = { p: number[]; tips: Record<string, [number, number, number]>; floor: number; k: number }
export type V3 = readonly [number, number, number]
export const BONES = ['pelvis', 'belly', 'chest', 'neck', 'head', 'jaw', 'lids', 'clavL', 'clavR', 'armL', 'armR', 'foreL', 'foreR', 'handL', 'handR', 'fingL', 'fingR', 'tipL', 'tipR', 'thumbL', 'thumbR', 'thighL', 'thighR', 'shinL', 'shinR', 'footL', 'footR', 'sleeveL', 'sleeveR', 'tail', 'propA', 'propB'] as const
type Bone = (typeof BONES)[number]
const IX = Object.fromEntries(BONES.map((b, i) => [b, i])) as Record<Bone, number>
const SWAP = BONES.map(b => /[LR]$/.test(b) && b !== 'propA' ? IX[(b.slice(0, -1) + (b.endsWith('L') ? 'R' : 'L')) as Bone] ?? IX[b] : IX[b])
const v = (a: V3) => new T.Vector3(a[0], a[1], a[2]), euler = new T.Euler(), basis = new T.Matrix4(), basis2 = new T.Matrix4()
export const turnBy = (x = 0, y = 0, z = 0) => new T.Quaternion().setFromEuler(euler.set(x, y, z, 'YXZ'))
/** The turn that takes one pair of directions onto another; the first of each pair is met exactly. */
const between = (a: T.Vector3, a2: T.Vector3, b: T.Vector3, b2: T.Vector3) => {
  const frame = (m: T.Matrix4, d: T.Vector3, n: T.Vector3) => { const x = d.clone().normalize(), z = new T.Vector3().crossVectors(x, n); if (z.lengthSq() < 1e-9) z.crossVectors(x, Math.abs(x.y) > 0.9 ? new T.Vector3(1, 0, 0) : new T.Vector3(0, 1, 0)); z.normalize(); return m.makeBasis(x, new T.Vector3().crossVectors(z, x), z) }
  return new T.Quaternion().setFromRotationMatrix(frame(basis2, b, b2).multiply(frame(basis, a, a2).transpose()))
}
export type HandOptions = { /** Where the elbow points, outward positive. */ pole?: V3; fingers?: V3; palm?: V3; curl?: number; thumb?: number; /** The target is the wrist, not what the fingers close on. */ wrist?: boolean }
type Side = 1 | -1

/** One moment of one body. Lengths are for a grown man and shrink with the rig; x is to the left, z ahead. */
export class Pose {
  readonly q = BONES.map(() => new T.Quaternion()); readonly at = BONES.map(() => new T.Vector3()); readonly rest: T.Vector3[]
  private readonly k: number
  constructor(readonly rig: Rig) { this.rest = BONES.map((_, i) => new T.Vector3(rig.p[i * 3]!, rig.p[i * 3 + 1]! - rig.floor, rig.p[i * 3 + 2]!)); this.k = rig.k; this.body() }
  private hang(child: Bone, parent: Bone, q?: T.Quaternion): void { const c = IX[child], p = IX[parent]; this.at[c]!.copy(this.rest[c]!).sub(this.rest[p]!).applyQuaternion(this.q[p]!).add(this.at[p]!); this.q[c]!.copy(q ? this.q[p]!.clone().multiply(q) : this.q[p]!) }
  /** Trunk and head. Angles in radians: [forward, turn left, lean left]. */
  body(o: { x?: number; y?: number; z?: number; hip?: V3; belly?: V3; chest?: V3; neck?: V3; head?: V3; jaw?: number; lids?: number; shrug?: number; reachL?: number; reachR?: number } = {}): this {
    const e = (a?: V3) => a ? turnBy(a[0], a[1], -a[2]) : new T.Quaternion(), k = this.k; this.at[0]!.copy(this.rest[0]!).add(new T.Vector3((o.x ?? 0) * k, (o.y ?? 0) * k, (o.z ?? 0) * k)); this.q[0]!.copy(e(o.hip))
    this.hang('belly', 'pelvis', e(o.belly)); this.hang('chest', 'belly', e(o.chest)); this.hang('neck', 'chest', e(o.neck)); this.hang('head', 'neck', e(o.head)); this.hang('jaw', 'head', turnBy((o.jaw ?? 0) * 0.34)); this.hang('lids', 'head', turnBy((o.lids ?? 0) * 0.42)); this.hang('tail', 'head')
    // Hair ribbons and beards hang down whatever the head does.
    this.q[IX.tail]!.slerp(new T.Quaternion(), 0.6)
    for (const s of ['L', 'R'] as const) { const w = s === 'L' ? 1 : -1; this.hang(`clav${s}`, 'chest', turnBy(0, -(o[`reach${s}`] ?? 0) * w, (o.shrug ?? 0) * w)); this.hang(`arm${s}`, `clav${s}`); this.hang(`thigh${s}`, 'pelvis') }
    return this
  }
  private limb(up: number, low: number, end: number, target: T.Vector3, pole: T.Vector3, restPole: T.Vector3): void {
    const a = this.rest[low]!.distanceTo(this.rest[up]!), b = this.rest[end]!.distanceTo(this.rest[low]!), S = this.at[up]!, d = target.clone().sub(S); let l = d.length(); const most = (a + b) * 0.9985; if (l > most) { d.multiplyScalar(most / l); l = most } if (l < Math.abs(a - b) * 1.05 + 0.01) { l = Math.abs(a - b) * 1.05 + 0.01; d.setLength(l) }
    const dir = d.clone().divideScalar(l), c = (a * a + l * l - b * b) / (2 * a * l), h = Math.sqrt(Math.max(0, 1 - c * c)) * a, p = pole.clone().addScaledVector(dir, -pole.dot(dir)); if (p.lengthSq() < 1e-6) p.set(0, 0, 1).addScaledVector(dir, -dir.z); p.normalize()
    const E = S.clone().addScaledVector(dir, c * a).addScaledVector(p, h), W = S.clone().add(d), R0 = this.rest[low]!.clone().sub(this.rest[up]!), R1 = this.rest[end]!.clone().sub(this.rest[low]!), n0 = new T.Vector3().crossVectors(R0.clone().add(R1), restPole), n1 = new T.Vector3().crossVectors(dir, p)
    this.q[up]!.copy(between(R0, n0, E.clone().sub(S), n1)); this.at[low]!.copy(E); this.q[low]!.copy(between(R1, n0, W.clone().sub(E), n1)); this.at[end]!.copy(W); this.q[end]!.copy(this.q[low]!)
  }
  /** Foot on the ground: [out, up, ahead], toes down by `pitch`, toes out by `yaw`. */
  leg(s: Side, x: number, y: number, z: number, o: { pitch?: number; yaw?: number; knee?: V3 } = {}): this {
    const S = s > 0 ? 'L' : 'R', k = this.k, foot = IX[`foot${S}`], up = IX[`thigh${S}`]; const knee = o.knee ?? [0.16 + (o.yaw ?? 0.12), 0, 1]
    this.limb(up, IX[`shin${S}`], foot, new T.Vector3(s * x * k, this.rest[foot]!.y + y * k, z * k), new T.Vector3(s * knee[0], knee[1], knee[2]), new T.Vector3(s * 0.12, 0, 1)); this.q[foot]!.copy(turnBy(o.pitch ?? 0, (o.yaw ?? 0.12) * s)); return this
  }
  /** Arm by joint angles, for arms that just hang and swing: ahead, out, bend. */
  swing(s: Side, ahead: number, out = 0.12, bend = 0.25, curl = 0.35): this {
    const S = s > 0 ? 'L' : 'R', a = this.at[IX[`arm${S}`]]!, la = this.rest[IX[`fore${S}`]]!.distanceTo(this.rest[IX[`arm${S}`]]!), lb = this.rest[IX[`hand${S}`]]!.distanceTo(this.rest[IX[`fore${S}`]]!), d1 = new T.Vector3(s * Math.sin(out), -Math.cos(out), 0).applyQuaternion(turnBy(-ahead)), d2 = new T.Vector3(s * Math.sin(out) * 0.4, -1, 0).normalize().applyQuaternion(turnBy(-ahead - bend)), q = this.q[IX.chest]!
    const w = a.clone().add(d1.multiplyScalar(la).add(d2.multiplyScalar(lb)).applyQuaternion(q.clone().slerp(new T.Quaternion(), 0.55))); return this.hand(s, [s * w.x / this.k, w.y / this.k, w.z / this.k], { wrist: true, curl, pole: [0.25, 0, -1] })
  }
  /** Puts what the hand holds at a point: [out, up, ahead]. */
  hand(s: Side, to: V3, o: HandOptions = {}): this {
    const S = s > 0 ? 'L' : 'R', k = this.k, H = IX[`hand${S}`], F = IX[`fing${S}`], hand = this.rest[H]!, f0 = this.rest[F]!.clone().sub(hand).normalize(), t0 = this.rest[IX[`thumb${S}`]]!.clone().sub(hand); t0.set(0, 0.2, 1).normalize(); const p0 = new T.Vector3().crossVectors(f0, t0).multiplyScalar(s).normalize()
    const target = new T.Vector3(s * to[0] * k, to[1] * k, to[2] * k), side = (a: V3) => new T.Vector3(s * a[0], a[1], a[2]), pole = side(o.pole ?? [0.35, -0.55, -0.75]), restPole = new T.Vector3(s * 0.25, 0, -1), up = IX[`arm${S}`], low = IX[`fore${S}`]
    let q: T.Quaternion | null = null
    const turned = (fingers: T.Vector3) => between(f0, p0, fingers, side(o.palm ?? [-1, -0.2, 0.1]))
    for (let i = 0; i < (o.wrist ? 1 : 2); i++) {
      const wrist = target.clone(); if (!o.wrist) { q ??= turned(o.fingers ? side(o.fingers) : target.clone().sub(this.at[up]!)); wrist.sub(f0.clone().multiplyScalar(0.085 * k).addScaledVector(p0, 0.03 * k).applyQuaternion(q)) }
      this.limb(up, low, H, wrist, pole, restPole); if (!o.fingers) q = turned(this.at[H]!.clone().sub(this.at[low]!))
    }
    q ??= turned(o.fingers ? side(o.fingers) : this.at[H]!.clone().sub(this.at[low]!)); this.q[H]!.copy(q)
    // Fingers close round an axis across the palm.
    const curl = o.curl ?? 0.4, axis = new T.Vector3().crossVectors(f0, p0).normalize(), bend = (a: number) => new T.Quaternion().setFromAxisAngle(axis, a); this.hang(`fing${S}`, `hand${S}`, bend(curl * 1.35)); this.hang(`tip${S}`, `fing${S}`, bend(curl * 1.6)); this.hang(`thumb${S}`, `hand${S}`, new T.Quaternion().setFromAxisAngle(f0, -s * (o.thumb ?? curl) * 0.75).multiply(bend((o.thumb ?? curl) * 0.35)))
    // A wide sleeve follows the arm round, but goes on hanging down.
    const g = IX[`sleeve${S}`], r = this.rest[H]!.clone().sub(this.rest[low]!), n = this.at[H]!.clone().sub(this.at[low]!), yaw = Math.atan2(n.x, n.z) - Math.atan2(r.x, r.z); this.at[g]!.copy(this.at[low]!); this.q[g]!.copy(turnBy(0, Math.hypot(n.x, n.z) < 0.05 * k ? 0 : yaw)).slerp(this.q[low]!, 0.4); return this
  }
  /** Something carried: its grip at a point, turned. */
  prop(n: 'A' | 'B', at: V3, q: T.Quaternion = new T.Quaternion()): this { const i = IX[n === 'A' ? 'propA' : 'propB']; this.at[i]!.set(at[0], at[1], at[2]).multiplyScalar(this.k); this.q[i]!.copy(q); return this }
  /** Where a hand's grip is now, in the pose's own lengths. */
  grip(s: Side): T.Vector3 { const S = s > 0 ? 'L' : 'R', H = IX[`hand${S}`], hand = this.rest[H]!, f0 = this.rest[IX[`fing${S}`]]!.clone().sub(hand).normalize(), p0 = new T.Vector3().crossVectors(f0, new T.Vector3(0, 0.2, 1).normalize()).multiplyScalar(s).normalize(); return f0.multiplyScalar(0.085 * this.k).addScaledVector(p0, 0.03 * this.k).applyQuaternion(this.q[H]!).add(this.at[H]!).divideScalar(this.k) }
  spot(b: Bone, off: V3 = [0, 0, 0]): V3 { const i = IX[b], p = v(off).applyQuaternion(this.q[i]!).add(this.at[i]!).divideScalar(this.k); return [p.x, p.y, p.z] }
  turnOf(b: Bone): T.Quaternion { return this.q[IX[b]]!.clone() }
  /** Rows of three texels a joint. `flip` gives the same act done by the other hand. Props are modelled about the origin. */
  write(out: Float32Array, at: number, flip: boolean): void {
    const m = new T.Matrix4(), o = new T.Vector3(), one = new T.Vector3(1, 1, 1)
    for (let i = 0; i < 32; i++) {
      const j = flip ? SWAP[i]! : i, prop = i >= 30; o.copy(prop ? new T.Vector3(0, 0, 0) : this.rest[j]!).multiplyScalar(-1).applyQuaternion(this.q[j]!).add(this.at[j]!); m.compose(o, this.q[j]!, one); const e = m.elements, f = flip ? -1 : 1, c = at + i * 12
      // Mirror on both sides, so left stays left on the cloth.
      out[c] = e[0]!; out[c + 1] = e[4]! * f; out[c + 2] = e[8]! * f; out[c + 3] = e[12]! * f; out[c + 4] = e[1]! * f; out[c + 5] = e[5]!; out[c + 6] = e[9]!; out[c + 7] = e[13]!; out[c + 8] = e[2]! * f; out[c + 9] = e[6]!; out[c + 10] = e[10]!; out[c + 11] = e[14]!
      if (!prop) { const fl = this.rig.floor; out[c + 3]! -= out[c + 1]! * fl; out[c + 7]! -= out[c + 5]! * fl; out[c + 11]! -= out[c + 9]! * fl }
    }
  }
}
