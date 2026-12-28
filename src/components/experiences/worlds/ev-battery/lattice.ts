/**
 * The last room: sheets of graphite one atom thick on the left, slabs of cathode oxide on the right, the separator
 * between them and a wire over the top. Each side is drawn in its own true proportions (0.142 nm between carbon
 * atoms, 0.335 nm between empty sheets, 0.370 nm when lithium lives there). The gap between the two sides is far
 * too short: in the cell it is as wide as about 36,000 empty sheets.
 */
import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { clamp, dice, ease, LITHIUM, mix, release, type Stuff } from './studio'

/** Drawing units in 0.1 nm, and nanometres in one drawing unit. */
const U = 1.51, L = 1.42 * U, EMPTY = 3.35 * U, FULL = 3.7 * U, SHEETS = 7, ROOMS = SHEETS - 1
export const NM = .1 / U, EDGE = 11.5, LONG = 29, FAR = -11, NEAR = 10.5
const A = 2.87 * U, PITCH = 4.73 * U, SLABS = 6
export const HIGH = 24, WIRE = 37
/** Where a full graphite would hold its lithium: the middle of every third hexagon. Floors fill two at a time apart, as they do in graphite. */
const FLOORS = [2, 0, 4, 3, 1, 5]

export type Site = { x: number; z: number; floor: number }
export const graphiteSites = (): Site[] => {
  const out: Site[] = []
  for (const floor of FLOORS) { const own: Site[] = []; for (let i = 0; i * 1.5 * L + L < LONG - 1; i++) for (let j = 0; j < 9; j++) { const q = j - Math.floor(i / 2), z = NEAR - (j + (i % 2) / 2) * Math.sqrt(3) * L; if (((i - q) % 3 + 3) % 3 === floor % 3 && z > FAR + .6 && z < NEAR - .6) own.push({ x: -EDGE - i * 1.5 * L - L, z, floor }) } own.sort((a, b) => a.x - b.x); out.push(...own) }
  return out
}
export const cathodeSites = (): Site[] => {
  const out: Site[] = []
  for (let floor = 0; floor < SLABS - 1; floor++) for (let i = 0; i * A * .866 < LONG - 3; i++) for (let j = 0; j < 7; j++) { const z = NEAR - 1.6 - (j + (i % 2) / 2) * A; if (z > FAR + 1) out.push({ x: EDGE + 2.4 + i * A * .866, z, floor }) }
  return out.sort((a, b) => a.x - b.x || a.floor - b.floor)
}
const oxideY = (floor: number) => (floor - (SLABS - 2) / 2) * PITCH

type Ion = { at: number; goal: number; wait: number; home: Site; away: Site; wave: number; lane: [number, number]; stuck: number }
export type Scene = {
  /** Share of the movable lithium that sits in the graphite. */
  soc: number
  /** Speed of the ions, next to a warm battery. */
  pace: number
  /** 0 is a warm battery, 1 is a frozen one. */
  cold: number
  /** Share of the lithium that is caught in the crust. */
  lost: number
  /** Ions that keep crossing: +1 out of the graphite, -1 into it, 0 none. */
  stream: number
  many: number
}

export class Lattice {
  readonly scene = new T.Scene()
  readonly count: number
  /** Everything but the graphite and its lithium, and of that the parts that lie farther out. */
  private rest: T.Object3D[] = []
  private outer: T.Object3D[] = []
  /** What is going on in the wire: +1 discharging, -1 charging. */
  way = -1
  arrived = 0
  private sheets: T.Group[] = []
  private floorY = new Float32Array(ROOMS)
  private ions: Ion[] = []
  private streamers: Array<{ s: number; z: number; a: number; b: number; wave: number; speed: number }> = []
  private balls: T.InstancedMesh
  private halos: T.InstancedMesh
  private crust: T.InstancedMesh
  private crumbs: Array<[number, number, number, number, number]> = []
  private beads: T.InstancedMesh
  private wire: T.CatmullRomCurve3
  private run = 0
  private flux = 0
  private arrow: T.Mesh
  private tip = 0
  private grown = -1
  /** A lithium in the crust that is easy to see. */
  private held: [number, number, number] = [0, 0, 0]
  private badge: T.Mesh
  private icons: [T.Texture, T.Texture]
  private roll = dice(17)
  private time = 0
  private m = new T.Matrix4()
  private grey = new T.Color(.16, .12, .115)
  private red = LITHIUM.clone()
  private sun: T.DirectionalLight

  constructor(s: Stuff, light: boolean) {
    const { scene, m, roll } = this, env = s.steel.envMap, put = (mesh: T.InstancedMesh, k: number, x: number, y: number, z: number, r: number) => mesh.setMatrixAt(k, m.makeScale(r, r, r).setPosition(x, y, z))
    const make = (p: T.MeshPhysicalMaterialParameters) => new T.MeshPhysicalMaterial({ envMap: env, ...p }), own = (mesh: T.Mesh, material: T.Material) => { mesh.material = material; mesh.userData.own = material; return mesh }
    const add = (g: T.BufferGeometry, material: T.Material, into: T.Object3D = scene, shade = true) => { const mesh = new T.Mesh(g, material); mesh.castShadow = mesh.receiveShadow = shade; into.add(mesh); return mesh }

    // Graphite: seven sheets, each a net of hexagons.
    const atoms: number[][] = [], rods: number[][] = [], spot = (i: number, j: number, b: number): [number, number] => [-EDGE - i * 1.5 * L - (b ? L / 2 : 0), NEAR - (j + (b ? .5 : 0) + (i % 2 ? .5 : 0)) * L * Math.sqrt(3)]
    for (let i = 0; i * 1.5 * L < LONG; i++) for (let j = -1; j * L * Math.sqrt(3) < NEAR - FAR; j++) for (const b of [0, 1]) {
      const [x, z] = spot(i, j, b), inside = (at: number) => at <= NEAR + .8 && at >= FAR - .8; if (!inside(z)) continue; atoms.push([x, z]); if (b) continue
      for (const [p, q] of [spot(i, j, 1), spot(i, j - 1, 1), ...(i ? [spot(i - 1, i % 2 ? j : j - 1, 1)] : [])]) if (inside(q)) rods.push([(x + p) / 2, (z + q) / 2, Math.atan2(q - z, p - x)])
    }
    const carbon = make({ color: new T.Color(.028, .03, .035), roughness: .3, metalness: .25, clearcoat: .6, clearcoatRoughness: .25 }), dot = new T.SphereGeometry(.6, light ? 12 : 18, light ? 8 : 12), stick = new T.CylinderGeometry(.23, .23, L, light ? 6 : 9, 1, true).rotateZ(Math.PI / 2), e = new T.Euler()
    for (let k = 0; k < SHEETS; k++) {
      const group = new T.Group(), a = new T.InstancedMesh(dot, carbon, atoms.length), b = new T.InstancedMesh(stick, carbon, rods.length); atoms.forEach(([x, z], n) => put(a, n, x, 0, z, 1)); rods.forEach(([x, z, turn], n) => b.setMatrixAt(n, m.makeRotationFromEuler(e.set(0, -turn, 0)).setPosition(x, 0, z)))
      for (const mesh of [a, b]) { mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; group.add(mesh) } if (!k) a.userData.own = carbon; scene.add(group); this.sheets.push(group)
    }
    // Cathode: slabs of octahedra that share their edges, an oxygen at every corner.
    const R = A / Math.sqrt(3) * .95, h = 1.5, corner = (k: number, y: number) => { const t = k * Math.PI / 3; return new T.Vector3(Math.cos(t) * R, y, Math.sin(t) * R) }, up = [0, 2, 4].map(k => corner(k, h)), down = [1, 3, 5].map(k => corner(k, -h)), tri: T.Vector3[] = [up[0], up[2], up[1], down[0], down[1], down[2]]
    for (let k = 0; k < 3; k++) { const n = (k + 1) % 3; tri.push(up[k], up[n], down[k], up[n], down[n], down[k]) }
    const octa = new T.BufferGeometry().setFromPoints(tri); octa.computeVertexNormals()
    const centres: Array<[number, number]> = []; for (let i = 0; i * A * .866 < LONG - 3; i++) for (let j = 0; j < 7; j++) { const z = NEAR - 1.6 - (j + (i % 2) / 2) * A; if (z > FAR + 1) centres.push([EDGE + 2.4 + i * A * .866, z]) }
    const oxide = make({ color: new T.Color(.14, .2, .29), roughness: .34, metalness: .1, clearcoat: .5, clearcoatRoughness: .3, side: T.DoubleSide }), metal = own(new T.InstancedMesh(octa, oxide, centres.length * SLABS), oxide) as T.InstancedMesh, oxygen = make({ color: new T.Color(.8, .84, .88), roughness: .35 }), oxygens = own(new T.InstancedMesh(new T.SphereGeometry(.56, 12, 8), oxygen, centres.length * SLABS * 2), oxygen) as T.InstancedMesh
    let n = 0; for (let k = 0; k < SLABS; k++) for (const [x, z] of centres) { const y = (k - (SLABS - 1) / 2) * PITCH; put(metal, n, x, y, z, 1); put(oxygens, n * 2, x + A / Math.sqrt(3), y + h, z, 1); put(oxygens, n * 2 + 1, x - A / Math.sqrt(3), y - h, z, 1); n++ }
    for (const mesh of [metal, oxygens]) { mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; scene.add(mesh); this.outer.push(mesh) }

    // Foils on the outside, and the separator: a film full of holes.
    // At this size a foil is balls too: metal atoms, packed as close as they go. 0.256 nm between copper atoms, 0.286 nm between aluminium atoms.
    const mid = (NEAR + FAR) / 2; for (const [side, from, d] of [[-1, s.copper, 2.56 * U], [1, s.aluminium, 2.86 * U]] as const) {
      const spots: Array<[number, number, number]> = []; for (let l = 0; l < 2; l++) for (let j = 0; j * d * .866 < HIGH * 2; j++) for (let i = 0; i * d < NEAR - FAR + 3; i++) spots.push([side * (EDGE + LONG + 2.6 + l * d * .816), j * d * .866 - HIGH + (l ? d * .289 : 0), FAR - 1.5 + ((j + l) % 2 ? d / 2 : 0) + i * d])
      const skin = from.clone(); skin.bumpMap = null; skin.roughness = .2; const wall = own(new T.InstancedMesh(new T.SphereGeometry(d / 2, light ? 14 : 20, light ? 10 : 14), skin, spots.length), skin) as T.InstancedMesh
      spots.forEach(([x, y, z], k) => put(wall, k, x, y, z, 1)); wall.castShadow = wall.receiveShadow = true; wall.frustumCulled = false; scene.add(wall); this.outer.push(wall)
    }
    const nets: T.BufferGeometry[] = [], tube = (pts: T.Vector3[], r: number, steps: number, sides: number) => nets.push(new T.TubeGeometry(new T.CatmullRomCurve3(pts, false, 'centripetal'), steps, r, sides)), step = light ? 6 : 4.7
    for (const [layer, x] of [-1.7, 1.7].entries()) {
      const shift = layer * step / 2, wave = (y: number, z: number) => .5 * Math.sin(y * .31 + z * 1.7 + layer * 2)
      for (let z = FAR - 1 + shift; z < NEAR + 1.6; z += step) tube(Array.from({ length: 11 }, (_, k) => { const y = -HIGH + k * HIGH / 5; return new T.Vector3(x + wave(y, z) * .5, y, z + wave(y, z + 3)) }), .62, 40, 7)
      for (let y = -HIGH + 1.5 + shift * .6; y < HIGH; y += step * .55) tube(Array.from({ length: 12 }, (_, k) => { const z = FAR - 2 + k * (NEAR - FAR + 3.4) / 11; return new T.Vector3(x + wave(y, z) * .5, y + .6 * Math.sin(z * .62 + y * 2.3), z) }), .24 + .12 * roll(), 34, 5)
    }
    const net = make({ color: new T.Color(.9, .92, .94), roughness: .55 }), film = add(mergeGeometries(nets), net); film.userData.own = net; this.outer.push(film); nets.forEach(g => g.dispose())

    // The way round for the electrons.
    const X = EDGE + LONG + 2.4, V = (x: number, y: number) => new T.Vector3(x, y, mid); this.wire = new T.CatmullRomCurve3([V(-X - 2.2, HIGH - 1), V(-X - 2.2, WIRE - 5), V(-X + 2, WIRE - .8), V(-X + 10, WIRE), V(-10, WIRE), V(10, WIRE), V(X - 10, WIRE), V(X - 4, WIRE - .8), V(X, WIRE - 5), V(X, HIGH - 1)], false, 'centripetal'); this.wire.arcLengthDivisions = 300
    this.outer.push(add(new T.TubeGeometry(this.wire, 200, .62, 12), s.copper)); this.beads = new T.InstancedMesh(new T.SphereGeometry(1.02, 14, 10), s.plastic, 34); this.beads.frustumCulled = false; this.beads.castShadow = true; scene.add(this.beads)
    this.icons = [icon('bolt'), icon('wheel')]; const face = new T.MeshPhysicalMaterial({ color: 0xffffff, map: this.icons[0], roughness: .35, envMap: env }), rim = add(new T.CylinderGeometry(6, 6, 2.2, 64).rotateX(Math.PI / 2), s.white); rim.position.set(0, WIRE, mid + .4); this.badge = own(new T.Mesh(new T.CircleGeometry(5.6, 64), face), face); this.badge.position.set(0, WIRE, mid + 1.56); scene.add(this.badge)
    const shape = new T.Shape(); shape.moveTo(-13, -.42); shape.lineTo(9.4, -.42); shape.lineTo(9.4, -2.1); shape.lineTo(14, 0); shape.lineTo(9.4, 2.1); shape.lineTo(9.4, .42); shape.lineTo(-13, .42); shape.closePath()
    const flat = new T.MeshBasicMaterial({ color: new T.Color(.92, .02, .13), transparent: true, side: T.DoubleSide }); this.arrow = add(new T.ShapeGeometry(shape), flat, scene, false); this.arrow.userData.own = flat; this.arrow.position.set(0, -HIGH - 4.6, NEAR); this.outer.push(this.beads, rim, this.badge, this.arrow)

    // Lithium.
    const homes = graphiteSites(), aways = cathodeSites(); this.count = Math.min(homes.length, aways.length - 12)
    for (let k = 0; k < this.count; k++) this.ions.push({ at: 0, goal: 0, wait: 0, home: homes[k], away: aways[k], wave: roll() * 40, lane: [(roll() - .5) * 9, (roll() - .5) * 7], stuck: 9 })
    // The ones nearest the door are the first that the crust catches.
    this.ions.map((_, k) => k).sort((a, b) => homes[b].x - homes[a].x || roll() - .5).forEach((k, rank) => { this.ions[k].stuck = (rank + 1) / this.count })
    for (let k = 0; k < 26; k++) this.streamers.push({ s: (k + .5 * roll()) / 26, z: mix(FAR + 3, NEAR - 1.5, roll()), a: Math.floor(roll() * ROOMS), b: Math.floor(roll() * (SLABS - 1)), wave: roll() * 40, speed: .8 + .4 * roll() })
    const fixed = aways.length - this.count, ball = new T.SphereGeometry(1, light ? 16 : 24, light ? 12 : 16), skin = s.lithium.clone(); skin.color.set(1, 1, 1); this.balls = own(new T.InstancedMesh(ball, skin, this.count + this.streamers.length + fixed), skin) as T.InstancedMesh; for (let k = 0; k < this.balls.count; k++) this.balls.setColorAt(k, this.red); this.balls.castShadow = true; this.balls.frustumCulled = false; scene.add(this.balls)
    aways.slice(this.count).forEach((a, k) => put(this.balls, this.count + this.streamers.length + k, a.x, oxideY(a.floor), a.z, 1.12))
    const bubble = make({ color: new T.Color(.55, .8, .95), roughness: .08, transparent: true, opacity: .3, depthWrite: false, clearcoat: 1 }); this.halos = own(new T.InstancedMesh(new T.SphereGeometry(1, 20, 14), bubble, this.count + this.streamers.length), bubble) as T.InstancedMesh; this.halos.frustumCulled = false; this.halos.renderOrder = 4; scene.add(this.halos)
    // The crust that grows where graphite meets the liquid.
    for (let k = 0; k < (light ? 900 : 1900); k++) { const out = roll() ** 1.5; this.crumbs.push([-EDGE + .7 + out * 4.8, (roll() - .5) * SHEETS * EMPTY * 1.03, mix(FAR + .5, NEAR - .2, roll()), .34 + .5 * roll() ** 2, out * .82 + .14 * roll()]) }
    const rind = make({ color: 0xffffff, roughness: .62, flatShading: true }); this.crust = own(new T.InstancedMesh(new T.DodecahedronGeometry(1, 0), rind, this.crumbs.length), rind) as T.InstancedMesh; const tint = new T.Color(); this.crumbs.forEach((_, k) => { const v = roll(); this.crust.setColorAt(k, tint.setRGB(mix(.07, .34, v * v), mix(.052, .23, v * v), mix(.036, .12, v * v))) }); this.crust.castShadow = this.crust.receiveShadow = true; this.crust.frustumCulled = false; scene.add(this.crust)

    const sun = this.sun = new T.DirectionalLight(0xfffaf2, 2.6); sun.position.set(-46, 78, 74); sun.castShadow = true; sun.shadow.mapSize.setScalar(light ? 1024 : 2048); sun.shadow.radius = 3.5; sun.shadow.bias = -.0006; sun.shadow.normalBias = .12; Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 52, bottom: -46, near: 20, far: 220 }); scene.add(sun)
    const kept = new Set<T.Object3D>([...this.sheets, this.balls, this.halos, sun]); this.rest = scene.children.filter(o => !kept.has(o))
    this.tick(0, { soc: .2, pace: 1, cold: 0, lost: 0, stream: 0, many: 0 }, true)
  }

  /** 'sheets' leaves only the graphite, 'door' also what is right in front of it. */
  show(what: 'sheets' | 'door' | 'all') { for (const o of this.rest) o.visible = what !== 'sheets'; if (what === 'door') for (const o of this.outer) o.visible = false }
  /** Where a floor of the graphite is at this moment; it opens as lithium moves in. */
  floor(k: number) { return this.floorY[k] }
  /** Someone who has just moved in, for the name in the picture. */
  spot(kind: 'lithium' | 'sheet' | 'stuck' | 'crust' | 'caught' | 'liquid' | 'film' | 'electron' | 'cathode'): [number, number, number] {
    if (kind === 'sheet') return [-EDGE - 17, this.sheets[SHEETS - 1].position.y + .4, NEAR]
    if (kind === 'liquid') return [5.6, HIGH - 5, NEAR]
    if (kind === 'film') return [0, HIGH - 1, NEAR]
    if (kind === 'crust') return [-EDGE + 3.4, -SHEETS * EMPTY / 2 + 6, NEAR]
    if (kind === 'caught') return this.held
    if (kind === 'electron') return [-27, WIRE, (NEAR + FAR) / 2]
    if (kind === 'cathode') return [EDGE + LONG - 7, SLABS * PITCH / 2 - 1, NEAR]
    const inside = this.ions.filter(i => i.at > .98 && i.home.z > NEAR - 6), one = inside[kind === 'stuck' ? Math.min(2, inside.length - 1) : inside.length - 1]
    return one ? [one.home.x, this.floorY[one.home.floor], one.home.z] : [-EDGE - 14, 0, NEAR]
  }

  private place(i: Ion, p: number, out: T.Vector3) {
    // Through the floor to the edge, across the liquid, and in on the other side.
    const y0 = oxideY(i.away.floor), y1 = this.floorY[i.home.floor], a = i.away.x - EDGE + 1, b = EDGE * 2 - 2, c = -EDGE - i.home.x + 1, all = a + b + c, d = p * all
    if (d < a) return out.set(i.away.x - d, y0, mix(i.away.z, i.away.z * .9 + i.lane[1] * .1, d / a))
    if (d > a + b) { const t = (d - a - b) / c; return out.set(-EDGE + 1 - t * c, y1, mix(i.home.z, i.home.z, t)) }
    const t = (d - a) / b, s = t * t * (3 - 2 * t), bow = Math.sin(t * Math.PI); return out.set(EDGE - 1 - t * b, mix(y0, y1, s) + i.lane[0] * bow * .7 + Math.sin(this.time * 2 + i.wave) * bow * .5, mix(i.away.z, i.home.z, s) + i.lane[1] * bow * .5)
  }

  /** Moves everything on by `delta` seconds. `still` puts all ions where they belong at once. */
  tick(delta: number, { soc, pace, cold, lost, stream, many }: Scene, still = false) {
    this.time += delta * mix(1, .35, cold); const free = this.ions.filter(i => i.stuck > lost), inside = Math.round(free.length * clamp(soc)); let moving = 0
    // Those that came last leave first, so nobody has to squeeze past.
    free.forEach((i, k) => { i.goal = k < inside ? 1 : 0 }); this.ions.forEach(i => { if (i.stuck <= lost) i.goal = 1 })
    const queue = this.ions.filter(i => i.goal !== i.at), rush = 1 + queue.length / 26, start = queue.filter(i => i.at === 0 || i.at === 1); let go = Math.max(1, Math.ceil(delta * (16 + queue.length * 1.5) * Math.max(.3, pace)))
    if (start.length && start[0].goal === 0) start.reverse()
    for (const i of start) { if (go-- <= 0) break; i.at = i.goal ? 1e-5 : 1 - 1e-5; if (i.goal) this.way = -1; else this.way = 1 }
    for (const i of queue) { if (still) i.at = i.goal; else if (i.at > 0 && i.at < 1) { const d = Math.sign(i.goal - i.at); i.at = clamp(i.at + d * delta * .62 * rush * pace); moving++; if (i.at === i.goal) this.arrived++ } }
    // Floors open one by one.
    const load = new Float32Array(ROOMS), most = new Float32Array(ROOMS); for (const i of this.ions) { most[i.home.floor]++; load[i.home.floor] += ease(.74, 1, i.at) }
    let y = 0; const at: number[] = [0]; for (let k = 0; k < ROOMS; k++) { y += mix(EMPTY, FULL, ease(0, .6, load[k] / Math.max(1, most[k]))); at.push(y) }
    this.sheets.forEach((g, k) => { g.position.y = at[k] - y / 2; g.position.x = 0 }); for (let k = 0; k < ROOMS; k++) this.floorY[k] = (at[k] + at[k + 1]) / 2 - y / 2

    const p = new T.Vector3(), { m, balls, halos } = this; let shells = 0; this.held = [-EDGE + 4, 0, FAR]
    const shell = (x: number) => { const inside = clamp((EDGE - Math.abs(x)) / 3.4); if (inside <= .02) return; const r = mix(2.35, 2.95, cold) * ease(0, 1, inside); halos.setMatrixAt(shells++, m.makeScale(r, r, r).setPosition(p)) }
    this.ions.forEach((i, k) => {
      const caught = i.stuck <= lost && i.at === 1; if (caught) { const c = this.crumbs[(k * 7) % 200]; p.set(c[0] + .5, c[1], Math.min(NEAR, c[2] + 1)); if (p.y > 0 && p.y < 11 && p.z > this.held[2]) this.held = [p.x, p.y, p.z] } else this.place(i, i.at, p)
      const r = 1.34, jit = i.at === 1 && !caught ? .1 * (1 - cold) : 0; m.makeScale(r, r, r).setPosition(p.x + jit * Math.sin(this.time * 5 + i.wave), p.y + jit * Math.cos(this.time * 4 + i.wave), p.z); balls.setMatrixAt(k, m); balls.setColorAt(k, caught ? this.grey : this.red); if (!caught && i.at > 0 && i.at < 1) shell(p.x)
    })
    this.streamers.forEach((s, k) => {
      const on = k < many && stream !== 0; if (on) { s.s += delta * .24 * s.speed * pace; if (s.s >= 1) { s.s -= 1; this.arrived++ } }
      const t = stream > 0 ? s.s : 1 - s.s, bow = Math.sin(t * Math.PI), x = mix(-EDGE - 7, EDGE + 8, t), side = ease(.24, .76, t), r = on ? 1.34 * ease(0, .06, t) * (1 - ease(.94, 1, t)) : 0; p.set(x, mix(this.floorY[s.a], oxideY(s.b), side) + Math.sin(this.time * 1.4 + s.wave) * bow * 1.4, s.z + Math.cos(this.time * 1.1 + s.wave) * bow * 1.2)
      balls.setMatrixAt(this.count + k, m.makeScale(r, r, r).setPosition(p)); if (on) shell(p.x)
    })
    balls.instanceMatrix.needsUpdate = halos.instanceMatrix.needsUpdate = true; if (balls.instanceColor) balls.instanceColor.needsUpdate = true; halos.count = shells
    ;(halos.material as T.MeshPhysicalMaterial).opacity = mix(.26, .5, cold);

    // The wire carries one electron for every ion.
    if (stream) this.way = stream; const wanted = stream ? .3 * pace : Math.min(1.4, moving / 13); this.flux = still ? 0 : mix(this.flux, wanted, 1 - Math.exp(-delta * 6)); this.run = (this.run + delta * .11 * this.flux * this.way + 1) % 1
    for (let k = 0; k < this.beads.count; k++) { const q = (k / this.beads.count + this.run) % 1, r = Math.abs(q - .5) < .078 ? 0 : 1; this.wire.getPointAt(q, p); this.beads.setMatrixAt(k, m.makeScale(r, r, r).setPosition(p)) } this.beads.instanceMatrix.needsUpdate = true
    this.tip = mix(this.tip, this.flux > .02 ? 1 : 0, still ? 1 : 1 - Math.exp(-delta * 7)); this.arrow.scale.set(this.way * Math.max(.001, this.tip), 1, 1); (this.arrow.material as T.MeshBasicMaterial).opacity = this.tip; const face = this.badge.material as T.MeshPhysicalMaterial, want = this.icons[this.way > 0 ? 1 : 0]; if (face.map !== want) face.map = want; if (this.way > 0) this.badge.rotation.z -= delta * this.flux * 5; else this.badge.rotation.z = 0
    if (Math.abs(lost - this.grown) > 1e-4 || lost !== this.grown && !lost) { this.grown = lost; this.crumbs.forEach(([x, cy, z, r, born], k) => { const s = r * ease(born, born + .16, lost * 4.4); this.crust.setMatrixAt(k, m.makeScale(s, s * .8, s).setPosition(x - .7, cy, z)) }); this.crust.instanceMatrix.needsUpdate = true }
    this.crust.visible &&= lost > .001
  }
  get moving() { return this.flux }
  dispose() { this.sun.shadow.dispose(); this.icons.forEach(t => t.dispose()); release(this.scene) }
}

/** A line drawing on the white button in the wire: a flash for the charger, a wheel for the motor. */
function icon(kind: 'bolt' | 'wheel') {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d')!; g.fillStyle = '#fbfcfc'; g.fillRect(0, 0, 256, 256); g.translate(128, 128); g.strokeStyle = g.fillStyle = '#1b2024'; g.lineWidth = 13; g.lineCap = g.lineJoin = 'round'
  if (kind === 'bolt') { g.beginPath(); g.moveTo(16, -84); g.lineTo(-46, 14); g.lineTo(-6, 14); g.lineTo(-16, 84); g.lineTo(46, -18); g.lineTo(6, -18); g.closePath(); g.fill() }
  else { g.lineWidth = 22; g.beginPath(); g.arc(0, 0, 80, 0, 7); g.stroke(); g.lineWidth = 11; g.beginPath(); g.arc(0, 0, 15, 0, 7); g.stroke(); for (let k = 0; k < 5; k++) { const a = k * Math.PI * .4 - Math.PI / 2; g.beginPath(); g.moveTo(Math.cos(a) * 20, Math.sin(a) * 20); g.lineTo(Math.cos(a) * 66, Math.sin(a) * 66); g.stroke() } }
  const map = new T.CanvasTexture(c); map.colorSpace = T.SRGBColorSpace; map.anisotropy = 8; return map
}
