/**
 * A corner of the winding a thousand times the size, in micrometres: copper, a pile of graphite flakes, the
 * separator, a pile of cathode balls, aluminium. Thickness and grain size are measured ones. Graphite that takes in
 * lithium turns from black to blue, red and gold, and the grains beside the separator do so first.
 */
import * as T from 'three'
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { CELL } from './model'
import { clamp, dice, ease, mix, release, rolledMetal, type Stuff } from './studio'

/** Where each layer starts and ends, from the middle of the separator. Graphite is on the left. */
export const STACK = (() => { const s = CELL.separator / 2, c = s + CELL.cathode, a = c + CELL.aluminium, g = s + CELL.graphite, u = g + CELL.copper; return { copper: [-u, -g], graphite: [-g, -s], separator: [-s, s], cathode: [s, c], aluminium: [c, a] } as const })()
export const LAYERS = ['copper', 'graphite', 'separator', 'cathode', 'aluminium'] as const
/** Which way each layer moves when the block is pulled apart. */
const APART = { copper: -2, graphite: -1, separator: 0, cathode: 1, aluminium: 2 }
export const HALF = 62, DEEP = 104, GAP = 27
const FLAKE = 13.5, BALL = 10.4, SWIM = 190

/** Stages of lithium in graphite, by how full it is: black, blue (LiC18), red (LiC12), gold (LiC6). Harris et al. 2010. */
const STAGES: Array<[number, T.Color]> = [[0, new T.Color(.05, .052, .06)], [.16, new T.Color(.05, .056, .075)], [.3, new T.Color(.035, .08, .27)], [.5, new T.Color(.36, .05, .06)], [.68, new T.Color(.52, .13, .045)], [.9, new T.Color(.93, .6, .16)], [1, new T.Color(1, .7, .22)]]
export function stage(full: number, out = new T.Color()) { for (let k = 1; k < STAGES.length; k++) { const [b, v] = STAGES[k], [a, u] = STAGES[k - 1]; if (full <= b) return out.lerpColors(u, v, clamp((full - a) / (b - a))) } return out.copy(STAGES[STAGES.length - 1][1]) }
/** How full the graphite is at a depth (0 at the separator, 1 at the copper). Fast charging fills the front first; the average stays `soc`. */
export function fullness(depth: number, soc: number, hurry: number) { const lean = .62 * hurry * Math.min(soc, 1 - soc) * 2; return clamp(soc + lean * (.5 - depth) * 2) }

/** A flake is a stack of thin, ragged plates. */
function flake(roll: () => number, plates: number, sides: number) {
  const parts: T.BufferGeometry[] = [], ragged = Array.from({ length: sides }, () => .8 + .34 * roll())
  for (let p = 0; p < plates; p++) {
    const y = (p + .5) / plates * 2 - 1, r = Math.sqrt(1 - .62 * y * y) * (.9 + .16 * roll()), g = new T.CylinderGeometry(1, 1, .46 / plates * .88, sides, 1), at = g.getAttribute('position') as T.BufferAttribute, sx = (roll() - .5) * .16, sz = (roll() - .5) * .16
    for (let k = 0; k < at.count; k++) { const x = at.getX(k), z = at.getZ(k), a = Math.round((Math.atan2(z, x) / (Math.PI * 2) + 1) * sides) % sides, f = Math.hypot(x, z) > .5 ? r * ragged[a] * (1 + .07 * Math.sin(p * 2.3 + a)) : 0; at.setXYZ(k, x * f + sx, at.getY(k) + y * .24, z * f * .84 + sz) }
    const flat = g.toNonIndexed(); g.dispose(); flat.computeVertexNormals(); parts.push(flat)
  }
  const out = mergeGeometries(parts); parts.forEach(p => p.dispose()); return out
}
/** A cathode grain: a ball grown together from many small crystals. */
function ball(roll: () => number, detail: number) {
  const rough = new T.IcosahedronGeometry(1, detail); rough.deleteAttribute('uv'); rough.deleteAttribute('normal'); const g = mergeVertices(rough, 1e-4), at = g.getAttribute('position') as T.BufferAttribute, seeds = Array.from({ length: 74 }, () => new T.Vector3(roll() - .5, roll() - .5, roll() - .5).normalize()), v = new T.Vector3()
  for (let k = 0; k < at.count; k++) { v.fromBufferAttribute(at, k).normalize(); let a = 9, b = 9; for (const s of seeds) { const d = v.distanceTo(s); if (d < a) { b = a; a = d } else if (d < b) b = d } v.multiplyScalar(.93 + .1 * Math.min(1, (b - a) * 5)); at.setXYZ(k, v.x, v.y, v.z) }
  rough.dispose(); g.computeVertexNormals(); return g
}

export class Grains {
  readonly scene = new T.Scene()
  private layers = {} as Record<typeof LAYERS[number], T.Group>
  private flakes: Array<{ mesh: T.InstancedMesh; depth: number[]; luck: number[] }> = []
  private ions: T.InstancedMesh
  private swim: Array<{ s: number; y: number; z: number; to: number; speed: number; wave: number }> = []
  private roll = dice(31)
  private painted = ''
  private sun: T.DirectionalLight
  /** How far apart the layers are now, for the names. */
  gap = GAP
  private set_ = false

  constructor(private s: Stuff, light: boolean) {
    const roll = this.roll; for (const k of LAYERS) { this.layers[k] = new T.Group(); this.scene.add(this.layers[k]) }
    const sheet = (k: typeof LAYERS[number], m: T.Material, over: number) => { const [a, b] = STACK[k], w = b - a, mesh = new T.Mesh(new T.BoxGeometry(w, 2 * HALF + over * 2, DEEP + over), m); mesh.position.set((a + b) / 2, 0, -DEEP / 2 + over / 2 - 1); mesh.castShadow = mesh.receiveShadow = true; mesh.userData.own = m; this.layers[k].add(mesh) }
    sheet('copper', rolledMetal(s.copper, 15, .13), 5); sheet('aluminium', rolledMetal(s.aluminium, 17, .13), 5)
    const web = s.separator.clone(); web.map = s.pores; web.bumpMap = s.pores; web.bumpScale = 5; web.roughness = .7; sheet('separator', web, 9)

    /** Fills a layer with grains, but only where they can be seen. */
    const fill = (k: 'graphite' | 'cathode', size: number) => { const [a, b] = STACK[k], out: number[][] = [], step = size * .84; for (let x = a + size * .45; x < b - size * .2; x += step) for (let y = HALF - size * .5; y > -HALF + size * .3; y -= step * .86) for (let z = -size * .5; z > -DEEP + size * .4; z -= step) { const hidden = x > a + size * 1.9 && x < b - size * 1.9 && y < HALF - size * 2.1 && y > -HALF + size * 1.4 && z < -size * 2.1 && z > -DEEP + size * 2; if (hidden) continue; const j = () => (roll() - .5) * size * .46; out.push([Math.min(b - size * .4, Math.max(a + size * .4, x + j())), y + j(), Math.min(-size * .3, z + j()), size * (.5 + .22 * roll())]) } return out }
    const m = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler()
    const carbon = new T.MeshPhysicalMaterial({ color: 0xffffff, metalness: .72, roughness: .34, envMap: s.steel.envMap, flatShading: false }), oxide = s.cathode.clone(); oxide.bumpMap = null; oxide.color.setRGB(.034, .038, .062); oxide.roughness = .62
    const variants = [0, 1, 2].map(() => flake(roll, light ? 5 : 7, light ? 11 : 15)), all = fill('graphite', FLAKE)
    variants.forEach((g, n) => { const own = all.filter((_, k) => k % 3 === n), mesh = new T.InstancedMesh(g, carbon, own.length), [a, b] = STACK.graphite, depth: number[] = [], luck: number[] = []; own.forEach(([x, y, z, r], k) => { e.set((roll() - .5) * 1.1, roll() * 6.28, (roll() - .5) * 1.25 + .28); mesh.setMatrixAt(k, m.compose(new T.Vector3(x, y, z), q.setFromEuler(e), new T.Vector3(r * 1.12, r * 1.5, r * 1.12))); mesh.setColorAt(k, STAGES[0][1]); depth.push(clamp((b - x) / (b - a))); luck.push(roll() - .5) }); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; if (!n) mesh.userData.own = carbon; this.layers.graphite.add(mesh); this.flakes.push({ mesh, depth, luck }) })
    // Only the row at the cut face is seen up close, so only it gets the finest balls.
    const balls = fill('cathode', BALL), face = (z: number) => z > -BALL * .95
    for (const near of [true, false]) { const own = balls.filter(b => face(b[2]) === near), mesh = new T.InstancedMesh(ball(roll, near ? (light ? 7 : 10) : 6), oxide, own.length); own.forEach(([x, y, z, r], k) => mesh.setMatrixAt(k, m.compose(new T.Vector3(x, y, z), q.setFromEuler(e.set(roll() * 6, roll() * 6, roll() * 6)), new T.Vector3(r, r, r)))); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; if (near) mesh.userData.own = oxide; this.layers.cathode.add(mesh) }

    this.ions = new T.InstancedMesh(new T.SphereGeometry(1, 16, 12), s.lithium, SWIM); this.ions.count = 0; this.ions.frustumCulled = false; this.scene.add(this.ions)
    for (let k = 0; k < SWIM; k++) this.swim.push({ s: roll(), y: 0, z: 0, to: 0, speed: 1, wave: roll() * 9 })
    this.swim.forEach(i => { this.send(i, .3); i.s = roll() })
    const sun = this.sun = new T.DirectionalLight(0xfff8ec, 2.7); sun.position.set(-150, 230, 200); sun.castShadow = true; sun.shadow.mapSize.setScalar(light ? 1024 : 2048); sun.shadow.radius = 4; sun.shadow.bias = -.0006; sun.shadow.normalBias = .5; sun.shadow.autoUpdate = false; Object.assign(sun.shadow.camera, { left: -210, right: 210, top: 150, bottom: -150, near: 40, far: 620 }); this.scene.add(sun)
    const floor = new T.Mesh(new T.PlaneGeometry(1400, 1400).rotateX(-Math.PI / 2).translate(0, -HALF - 9, 0), new T.ShadowMaterial({ color: 0x3d3a36, opacity: .26 })); floor.receiveShadow = true; floor.userData.own = floor.material; this.scene.add(floor)
    this.set(1); this.paint(0, 0)
  }
  /** `apart` 1 pulls the five layers from each other, 0 puts them as they are in the cell. */
  set(apart: number) { if (this.gap === GAP * apart && this.set_) return; this.set_ = true; this.sun.shadow.needsUpdate = true; this.gap = GAP * apart; for (const k of LAYERS) this.layers[k].position.x = APART[k] * this.gap }
  middle(k: typeof LAYERS[number]) { return (STACK[k][0] + STACK[k][1]) / 2 + APART[k] * this.gap }

  /** Colours the graphite for a charge between 0 and 1. */
  paint(soc: number, hurry: number) {
    const key = soc.toFixed(3) + hurry.toFixed(2); if (key === this.painted) return; this.painted = key
    const c = new T.Color(); for (const { mesh, depth, luck } of this.flakes) { depth.forEach((d, k) => mesh.setColorAt(k, stage(clamp(fullness(d, soc, hurry) + luck[k] * .22 * Math.min(1, soc * 6) * ease(1, .86, soc)), c))); if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true }
  }
  /** A new ion sets out for a grain that still has room; the fuller the front, the farther it has to go. */
  private send(i: Grains['swim'][number], soc: number) { const roll = this.roll; i.s = 0; i.y = (roll() - .5) * HALF * 1.72; i.z = 3.5 + roll() * 6; i.to = STACK.graphite[1] - CELL.graphite * clamp(soc * .86 * (.5 + .75 * roll()) + .04 * roll(), .03, .97); i.speed = .75 + .5 * roll() }
  /** Moves the ions on; `flow` 0 to 1 is how many come through at once. */
  tick(delta: number, soc: number, flow: number, size = 1.55) {
    const m = new T.Matrix4(), from = STACK.cathode[0] + 46, want = Math.round(SWIM * flow); let n = 0
    if (flow) this.swim.forEach((i, k) => {
      if (k >= want && i.s <= 0) return
      i.s += delta * i.speed * mix(.16, .42, flow) * (60 / (from - i.to)); if (i.s >= 1) { this.send(i, soc); if (k >= want) return }
      const s = i.s, x = mix(from, i.to, s), r = size * ease(0, .1, s) * (1 - ease(.93, 1, s)), squeeze = Math.exp(-(((x - 0) / 13) ** 2))
      m.makeScale(r, r, r).setPosition(x, i.y + Math.sin(s * 11 + i.wave) * 2.6 * (1 - squeeze), i.z + Math.cos(s * 9 + i.wave) * 1.3); this.ions.setMatrixAt(n++, m)
    })
    this.ions.count = n; this.ions.instanceMatrix.needsUpdate = true
  }
  dispose() { this.sun.shadow.dispose(); release(this.scene); void this.s }
}
