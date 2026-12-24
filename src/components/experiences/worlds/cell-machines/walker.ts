/** The walker: two feet (kinesin heads), a neck, a rope wound from two chains, and two grips on the parcel. */
import * as T from 'three'
import { STEP, stand, type Walk } from './gait'
import { geometry, grow, skin, bare, type Part, type Vec } from './molecules'
import { dyes } from './palette'
import { pigment } from './press'

const rgb = (hex: string) => new T.Color().setStyle(hex, T.LinearSRGBColorSpace)
/** Human KIF5B from residue 337 to 690 (UniProt P33176): the rope is wound with these side chains. */
const rope = 'AEQWKKKYEKEKEKNKILRNTIQWLENELNRWRNGETVPIDEQFDKEKANLEAFTVDKDITLTNDKPATAIGVIGNFTDAERRKCEEEIAKLYKQLDDKDEEINQQSQLVEKLKTQMLDQEELLASTRRDQDNMQAELNRLQAENDASKEEVKEVLQALEELAVNYDQKSQEVEDKTKEYELLSDELNQKSATLASIDAELQKLKEMTNHQKKRAAEMMASLLKDLAEIGIAVGNNDVKQPEGTGMIDEEFTVARLYISKMKSEVKTMVKRCKQLESTQTESNKKMEENEKELAACQLRISQHEAKIKSLTEYLQNVEQKKRQLEESVDALSEELVQLRAQEKVHEMEKEHLNK'
const reach: Record<string, number> = { G: 0, A: 0.15, S: 0.19, C: 0.2, T: 0.2, P: 0.19, V: 0.2, D: 0.25, N: 0.25, I: 0.24, L: 0.26, E: 0.31, Q: 0.31, M: 0.3, H: 0.32, K: 0.36, F: 0.34, Y: 0.38, R: 0.42, W: 0.39 }
export const ROPE = 52
/** Two helices wound around each other: 0.1485 nm a residue, 0.49 nm from the middle, one turn in 14.8 nm. */
function ropePoints(chain: 0 | 1) {
  const points: number[] = [], n = Math.round(ROPE / 0.1485)
  for (let i = 0; i < n; i++) {
    const x = i * 0.1485, big = -x / 14.8 * Math.PI * 2 + chain * Math.PI, small = i * 100 * Math.PI / 180 + chain, cy = Math.cos(big) * 0.49, cz = Math.sin(big) * 0.49, out = 0.23 + reach[rope[i] ?? 'A']
    for (const r of [0.23, out + 0.12]) { const u = Math.cos(small) * r, v = Math.sin(small) * r; points.push(x, cy + u * Math.cos(big) - v * Math.sin(big), cz + u * Math.sin(big) + v * Math.cos(big)) }
  }
  return points
}
const bend = /* glsl */`uniform vec3 uPath[4]; uniform float uLong;
vec3 path(float t) { float s = 1. - t; return uPath[0] * s * s * s + 3. * uPath[1] * s * s * t + 3. * uPath[2] * s * t * t + uPath[3] * t * t * t; }
vec3 along(float t) { float s = 1. - t; return normalize(3. * ((uPath[1] - uPath[0]) * s * s + 2. * (uPath[2] - uPath[1]) * s * t + (uPath[3] - uPath[2]) * t * t)); }
`
const bent = /* glsl */`float t = clamp(at.x / uLong, 0., 1.); vec3 x = along(t), z = normalize(cross(x, vec3(.13, .05, 1.))), y = cross(z, x); at = path(t) + y * at.y + z * at.z; out_ = x * out_.x + y * out_.y + z * out_.z;`
type Bent = { mesh: T.Mesh; path: T.Vector3[] }

export class Walker {
  readonly group = new T.Group()
  readonly feet: [T.Mesh, T.Mesh]
  private made: { dispose(): void }[] = []
  private rope: Bent; private linkers: [Bent, Bent]; private grips: [T.Mesh, T.Mesh]; private food: T.Mesh; private crumbs: T.Mesh
  private centre: T.Vector3; private root: T.Vector3; private pocket: T.Vector3
  /** Where the rope lets go of the neck, and where the parcel is held. */
  readonly neck = new T.Vector3(); readonly hold = new T.Vector3()
  constructor(parts: Map<string, Part[]>, fine: number) {
    const [head] = parts.get('head')!, v = (list: unknown) => new T.Vector3(...(list as Vec)); this.centre = v(head.centre); this.root = v(head.root); this.pocket = v(head.pocket)
    const foot = geometry(grow([head], { step: fine, blur: 0.19, level: 1.1 }))
    const paint = (colour: string, id: number, extra: Partial<Parameters<typeof pigment>[0]> = {}) => { const m = pigment({ uniforms: { uDye: { value: rgb(colour) }, uId: { value: id }, ...extra.uniforms }, attrs: extra.attrs, head: `uniform vec3 uDye; uniform float uId; ${extra.head ?? ''}`, place: `vMoves = 0.; vId = uId; ${extra.place ?? ''}`, dye: extra.dye ?? 'col = uDye;' }); this.made.push(m); return m }
    const add = (g: T.BufferGeometry, m: T.Material) => { const mesh = new T.Mesh(g, m); mesh.frustumCulled = false; this.group.add(mesh); this.made.push(g); return mesh }
    this.feet = [add(foot, paint(dyes.head[0], 2)), add(foot, paint(dyes.head[1], 3))]
    const curve = (g: T.BufferGeometry, colour: string, id: number, long: number, dye?: string): Bent => { const path = [0, 1, 2, 3].map(() => new T.Vector3()); return { mesh: add(g, paint(colour, id, { uniforms: { uPath: { value: path }, uLong: { value: long } }, head: bend, place: bent + (dye ? ' vId += vTone; vHue.rgb = vTone < .5 ? uDye : uDye * vec3(1.18, 1.75, 1.5);' : ''), dye })), path } }
    const wound = bare(); skin(ropePoints(0), { step: 0.3, blur: 0.2, level: 0.42 }, wound, 0); skin(ropePoints(1), { step: 0.3, blur: 0.2, level: 0.42 }, wound, 1)
    this.rope = curve(geometry(wound), dyes.neck[0], 6, ROPE, 'col = vHue.rgb;')
    const string = () => { const dots: number[] = []; for (let i = 0; i < 28; i++) dots.push(i * 0.2, Math.cos(i * 2.1) * 0.13, Math.sin(i * 2.1) * 0.13); const s = bare(); skin(dots, { step: 0.2, blur: 0.24, level: 0.6 }, s); return geometry(s) }
    this.linkers = [curve(string(), dyes.head[0], 8, 5.4), curve(string(), dyes.head[1], 9, 5.4)]
    const grip = geometry(grow(parts.get('grip')!, { step: 0.42, blur: 0.32, level: 0.9 })); this.grips = [add(grip, paint(dyes.grip, 10)), add(grip, paint('#cf4a62', 11))]
    const atoms = parts.get('atp')![0], dots = geometry(grow([atoms], { step: 0.11, blur: 0.115, level: 0.42 })); this.food = add(dots, paint(dyes.atp, 12)); this.crumbs = add(dots, paint('#f7b733', 13))
  }
  /** Poses everything for where the walk has got to. `scroll` is how far the world has moved under it. */
  pose(walk: Walk, scroll: number, hold: T.Vector3, time: number, jolt = 0) {
    const now = stand(walk.walked), a = new T.Vector3(), b = new T.Vector3()
    now.feet.forEach((f, i) => {
      const mesh = this.feet[i], k = f.air
      const shake = () => (Math.random() - 0.5) * jolt * (f.air > 0.02 ? 5 : 0.7)
      mesh.position.set(f.x - scroll + this.centre.x + shake(), this.centre.y + f.lift + shake(), this.centre.z + f.side + shake()); mesh.rotation.set(Math.sin(time * 9 + i) * 0.12 * k + f.side * 0.1, f.side * 0.09, -0.75 * k)
    })
    const settle = 1 - Math.min(1, walk.bite * 1.6) * 0.16
    this.neck.set(now.neck - scroll + this.centre.x + 2.2, this.centre.y + 4.7 + Math.sin(Math.PI * now.swing) * 0.7 - (1 - settle) * 2.5, this.centre.z + 0.7)
    now.feet.forEach((_, i) => { const { path, mesh } = this.linkers[i]; this.feet[i].updateMatrixWorld(); a.copy(this.root).applyEuler(this.feet[i].rotation).add(this.feet[i].position); path[0].copy(a); path[3].copy(this.neck); b.subVectors(this.neck, a); path[1].copy(a).addScaledVector(b, 0.3); path[1].z += 1.1; path[1].y += 0.3; path[2].copy(a).addScaledVector(b, 0.75); path[2].y -= 0.9; mesh.visible = true })
    this.hold.copy(hold)
    // The rope hangs slack when the parcel is near and straightens when it is far.
    const [p0, p1, p2, p3] = this.rope.path; p0.copy(this.neck); p3.copy(hold); b.subVectors(hold, this.neck); const d = b.length(), slack = Math.sqrt(Math.max(0, ROPE * ROPE - d * d)) * 0.62; a.set(-b.y, b.x, 0).normalize()
    p1.copy(p0).addScaledVector(b, 0.3).addScaledVector(a, -slack * 0.35); p1.y += 5; if (jolt) { p1.x += (Math.random() - 0.5) * 7 * jolt; p1.z += (Math.random() - 0.5) * 7 * jolt } p2.copy(p0).addScaledVector(b, 0.72).addScaledVector(a, slack * 0.55); p2.z += Math.sin(time * 0.7) * 2
    b.subVectors(p3, p2).normalize(); this.grips.forEach((g, i) => { g.position.copy(p3).addScaledVector(b, -2.4); g.position.z += i ? -3.1 : 3.1; g.position.x += i ? 1 : -1; g.rotation.set(i ? 0.4 : -0.5, i ? 2.2 : 0.3, 0.8 + Math.sin(time + i) * 0.1) })
    // Food arrives at the front foot; what is left of it drops off the back one.
    const front = this.feet[now.back ? 0 : 1], bite = walk.bite, e = 1 - (1 - bite) ** 3; a.copy(this.pocket).applyEuler(front.rotation).add(front.position)
    this.food.visible = bite > 0 && now.swing < 1e-4; this.food.position.copy(a).add(b.set(9 * (1 - e), 7 * (1 - e), 14 * (1 - e))); this.food.rotation.set(time * 2, time * 1.3, 0); this.food.scale.setScalar(1.5)
    this.crumbs.visible = now.swing > 0.05 && walk.eaten > 0; const s = now.swing, behind = this.feet[now.back]; a.copy(this.pocket).add(this.centre); this.crumbs.position.set(a.x + stand(Math.floor(walk.walked)).feet[now.back].x - scroll - s * 6, a.y + s * 8, a.z + 4 + s * 16); this.crumbs.rotation.set(time * 3, time, 0); this.crumbs.scale.setScalar(1.3 * (1 - s) + 0.1); void behind
  }
  dispose() { for (const m of this.made) m.dispose() }
}
export const stepLong = STEP
