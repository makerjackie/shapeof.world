import * as T from 'three'
import { Truss } from './bridge'
import { BOATS, foredeck, GRAND, sheerLegs } from './boats'
import { Builder, Kind, seeded } from './builder'
import { Eye, EYES, type Shot } from './camera'
import { daylight } from './daylight'
import { Ground, type Spot } from './ground'
import { deckHeight, footing, halfWidth, onBridge, RIVER, STREET, TURN } from './land'
import { ALL, FOUR, holds, standing, step, THREE as ROW3, type Body, type P, type Rows } from './model'
import { lampMap, look, noise, paint, twigTexture, waterMaterial } from './paint'
import { Press } from './press'
import { shy } from './shy'
import { cut, hasHoles, type Cell } from './cells'
import type { Actor } from './folk'
import { buildTown, giveWay, groundPiece, vesselPiece, waterPiece, type Mover, type Town, type Vessel } from './town'
import { HUE } from './pieces'

export type { Shot }
export type LabStage = 'off' | 'gap' | 'three' | 'four' | 'woven' | 'pull' | 'load'
export type LabReport = { settled: 'none' | 'held' | 'fell'; beams: boolean[] }
const UP = new T.Vector3(0, 1, 0), DEG = Math.PI / 180, ease = (t: number) => t * t * t * (t * (t * 6 - 15) + 10)

/** Ropes of the falling mast: height on the mast and side, the other end (on the boat, or on the mast again), and how much too long they are. */
const LINES: readonly (readonly [number, number, number, number, number, number, boolean?])[] = [[12.3, 0.1, 0.7, 2.05, 6.35, 1.01], [12.3, -0.1, -0.7, 2.05, 6.35, 1.01], [11.2, 0.2, 0.55, 4.55, -2.75, 1], [11.2, -0.2, -0.5, 4.55, -3.45, 1.02], [12.2, 0.1, 2.7, 2.85, -1.2, 1.08], [12.2, -0.1, -2.7, 2.85, -0.4, 1.06], [9.2, 0.3, 2.6, 2.85, -4.6, 1.1], [9.2, -0.3, -2.6, 2.85, -4.0, 1.12], [11.6, 0.16, 0.42, 6.2, 0, 1.4, true], [10.4, -0.2, -0.6, 4.4, 0, 1.3, true], [8.4, 0.35, 0.72, 2.2, 0, 1.5, true]]
/** Animals need more room before they fill the view of someone on foot. */
const BIG = new Set<string>(['horse', 'rider', 'ox', 'camel', 'donkey'])
/** Everything that lives in the picture: town, light, people, boats, and the bridge experiment. The eye that looks at it is in camera.ts. */
export class World {
  readonly scene = new T.Scene(); readonly eye: Eye; readonly look = look(); readonly town: Town
  private sun = new T.DirectionalLight('#fff', 4); private sky = new T.HemisphereLight('#fff', '#888', 1.5); private press: Press; private truss: Truss; private deck = new T.Group(); private blades = new T.Group(); private water: T.Mesh; private mirror: T.WebGLRenderTarget; private mirrorEye = new T.PerspectiveCamera(); private mirrorUniforms = { uMirror: { value: null as T.Texture | null }, uMirrorOn: { value: 1 }, uMirrorAt: { value: new T.Matrix4() } }
  private boats: { v: Vessel; group: T.Group; mast?: T.Object3D; s: number }[] = []; private rope!: T.InstancedMesh; private carts: { m: Mover; mesh: T.Mesh; s: number }[] = []; private lone: T.Mesh; private loneT = -1
  private trash: { dispose(): void }[] = []; private time = 0
  /** Room each passer-by has made for the visitor, metres to the side, and who else is solid. */
  private aside: Float32Array; private rooted: Actor[] = []; private reading = true
  hour = 8.2; private hourNow = 8.2; private spread = { x: 0, z: 0, r: 0, goal: 700, soft: 40, speed: 1 }
  // The experiment.
  lab: LabStage = 'off'; private body: Body = standing(); private rows: Rows = ALL; private dropped = false; private labT = 0; private heavy = 0; report: LabReport = { settled: 'none', beams: [true, true, true, true, true] }; onReport: ((r: LabReport) => void) | null = null; glowBeam = -1
  constructor(private renderer: T.WebGLRenderer, signs: T.Texture, readonly quality: { rich: number; samples: number; mirror: number; shadow: number }, first: Shot) {
    const r = seeded(7), L = this.look
    L.uNoise.value = noise(r); L.uSigns.value = signs; signs.colorSpace = T.NoColorSpace; signs.anisotropy = 8
    this.town = buildTown(quality.rich); this.eye = new Eye(first, new Ground(this.town.blocks, [...this.town.chunks, this.town.deck])); this.eye.lively = (x, z, yaw) => this.lively(x, z, yaw); this.eye.seat = (i, p) => this.seat(i, p); this.eye.room = (i, p) => this.room(i, p); this.eye.busy = (x, z) => this.town.crowd.list.some(a => (a.x - x) ** 2 + (a.z - z) ** 2 < 2)
    { const go = new Set(this.town.walkers.map(w => w.actor)); this.aside = new Float32Array(this.town.walkers.length); this.rooted = this.town.crowd.list.filter(a => !a.ride && (!go.has(a) || BIG.has(a.kind))) } L.uLamps.value = lampMap(this.town.lamps, L.uLampBox.value)
    const solid = paint(L), both = paint(L, { double: true }), open = paint(L, { double: true, holes: true }), folk = shy(paint(L, { figure: true, fine: quality.shadow > 1024, double: true, holes: true })), far = paint(L, { figure: true, double: true }); this.trash.push(solid, both, open, folk, far)
    const add = (g: T.BufferGeometry, m: T.Material, to: T.Object3D = this.scene, cast = true) => { const mesh = new T.Mesh(g, m); mesh.castShadow = cast; mesh.receiveShadow = true; to.add(mesh); this.trash.push(g); return mesh }
    const cells = (b: Builder, across: readonly number[], m: T.Material, to: T.Object3D = this.scene, cast = true) => { if (b.size) for (const c of cut(b, across, m, open, cast)) { to.add(c.mesh); this.cells.push(c); this.trash.push(c.mesh.geometry) } }
    for (const c of this.town.chunks) cells(c, [-34, 4, 52], both)
    cells(this.town.deck, [], both, this.deck); this.scene.add(this.deck)
    for (let x = -340; x < 292; x += 79) for (const [z0, z1] of [[-190, -56], [-56, 58], [58, 150]] as const) { const g = groundPiece(x, x + 79, quality.rich > 0.7 ? 1.97 : 2.633, z0, z1); add(g.geometry(), solid, this.scene, false) }
    for (const c of this.town.grass) cells(c, [-6, 50], solid, this.blades, false); this.scene.add(this.blades)
    this.truss = new Truss(both, both, quality.rich > 0.7); this.scene.add(this.truss.group)
    { const b = new Builder(); b.ink('#9d5d3c', Kind.Wood); b.box(0, 0, 0, 0.38, 0.3, 6.99, true); this.lone = add(b.geometry(), both); this.lone.visible = false }
    // Trees: one trunk mesh and one fan of cards for each of nine kinds.
    const leaves = twigTexture(seeded(3), 0.75), bare = twigTexture(seeded(5), 0.12), leafMat = paint(L, { twigs: leaves, double: true, sway: 0.16 }), bareMat = paint(L, { twigs: bare, double: true, sway: 0.1 }); this.trash.push(leaves, bare, leafMat, bareMat)
    this.town.protos.forEach(({ trunk, fans }, i) => {
      const list = this.town.trees.filter(t => t.proto === i); if (!list.length) return
      const cards = new Builder(), up = new T.Vector3(), side = new T.Vector3(), n = new T.Vector3()
      for (const f of fans) {
        up.set(...f.tip).normalize(); side.crossVectors(up, new T.Vector3(Math.cos(f.roll), 0.1, Math.sin(f.roll))).normalize(); const w = f.size * 0.95, h = f.size
        const p = (u: number, v: number): [number, number, number] => [f.at[0] + side.x * w * u + up.x * h * v, f.at[1] + side.y * w * u + up.y * h * v - 0.12, f.at[2] + side.z * w * u + up.z * h * v]
        n.set(f.at[0], f.at[1] - 1.5, f.at[2]).add(up).normalize(); const N: [number, number, number] = [n.x * 0.7, n.y * 0.7 + 0.5, n.z * 0.7]; cards.ink('#ffffff', Kind.Plain, f.tone); const k = cards.vertex(p(-0.5, 0), N, 0, 1); cards.vertex(p(0.5, 0), N, 1, 1); cards.vertex(p(0.5, 1), N, 1, 0); cards.vertex(p(-0.5, 1), N, 0, 0); cards.idx.push(k, k + 1, k + 2, k, k + 2, k + 3)
      }
      const cg = cards.geometry(); cg.setAttribute('uv', new T.BufferAttribute(new Float32Array(cards.kind.filter((_, q) => q % 4 < 2)), 2))
      for (const [g, m] of [[trunk.geometry(), solid], [cg, i < 6 ? leafMat : bareMat]] as const) {
        const mesh = new T.InstancedMesh(g, m, list.length); list.forEach((t, k) => mesh.setMatrixAt(k, new T.Matrix4().compose(new T.Vector3(t.x, t.y, t.z), new T.Quaternion().setFromAxisAngle(UP, t.turn), new T.Vector3(t.size, t.size * 1.04, t.size)))); mesh.castShadow = mesh.receiveShadow = true; mesh.computeBoundingSphere(); this.scene.add(mesh); this.trash.push(g, mesh)
      }
    })
    this.town.crowd.build(folk, far); this.scene.add(this.town.crowd.group)
    for (const v of this.town.vessels) {
      const group = new T.Group(); const hull = vesselPiece(v); add(hull.geometry(), hasHoles(hull) ? open : both, group); let mast: T.Object3D | undefined
      if (v.mast === 'tilt') { const b = new Builder(); sheerLegs(b, 12.5, quality.rich > 0.7); mast = new T.Group(); mast.position.set(0, GRAND.roof + 0.12, GRAND.foot); add(b.geometry(), both, mast); group.add(mast) }
      this.scene.add(group); this.boats.push({ v, group, mast, s: v.s })
    }
    { const b = new Builder(); b.ink('#7d6238'); b.beam([0, 0, -0.5], [0, 0, 0.5], 1); this.rope = new T.InstancedMesh(b.geometry(), solid, 16 + LINES.length * 8); this.rope.frustumCulled = false; this.scene.add(this.rope); this.trash.push(this.rope.geometry, this.rope) }
    for (const m of this.town.movers) { const b = new Builder(); m.build(b); this.carts.push({ m, mesh: add(b.geometry(), hasHoles(b) ? open : both), s: m.s }) }
    const wg = waterPiece(), wm = waterMaterial(L, this.mirrorUniforms); this.water = new T.Mesh(wg, wm); this.water.frustumCulled = false; this.scene.add(this.water); this.trash.push(wg, wm)
    this.mirror = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: 0 }); this.mirrorUniforms.uMirror.value = this.mirror.texture; this.mirrorUniforms.uMirrorOn.value = quality.mirror ? 1 : 0
    this.sun.castShadow = true; this.sun.shadow.mapSize.setScalar(quality.shadow); this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.06; this.sun.shadow.radius = 2.4; this.scene.add(this.sun, this.sun.target, this.sky)
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap; this.press = new Press(L, quality.samples, renderer.extensions.has('EXT_color_buffer_float'))
    this.live(0)
  }
  resize(w: number, h: number, ratio: number): void { this.tall = h; this.camera.aspect = w / h; this.press.size(w, h, ratio); this.mirror.setSize(Math.max(2, Math.round(w * ratio * this.quality.mirror)), Math.max(2, Math.round(h * ratio * this.quality.mirror))) }

  // ---- What the visitor asks for.
  /** Lets colour spread through the painting from a point, or draws it back in. */
  bloom(x: number, z: number, radius: number, soft = 40, speed = 1, from?: number): void { if (from !== undefined || (this.spread.r < 5)) { this.spread.x = x; this.spread.z = z } this.spread.goal = radius; this.spread.soft = soft; this.spread.speed = speed; this.spread.x = x; this.spread.z = z; if (from !== undefined) this.spread.r = from }
  setLab(stage: LabStage): void { this.lab = stage; this.eye.grounded = stage === 'off' || stage === 'load'; this.eye.bench = stage !== 'off'; this.body = standing(); this.dropped = false; this.labT = 0; this.loneT = -1; this.report = { settled: 'none', beams: [true, true, true, true, true] }; this.rows = stage === 'three' ? { ...ALL, four: false } : stage === 'four' ? { ...ALL, three: false } : ALL; this.onReport?.(this.report) }
  /** Takes the props away. */
  release(): void { if (this.lab === 'gap') { this.loneT = 0; return } this.body = standing(); this.dropped = true; this.labT = 9; this.tell('none') }
  pull(i: number): void { const beams = this.report.beams.map((b, k) => k === i ? !b : b); this.report = { ...this.report, beams }; this.rows = { ...ALL, beams }; this.body = standing(); this.dropped = true; this.labT = 9; this.tell('none') }
  crowdOn(share: number): void { this.heavy = share }
  private tell(settled: LabReport['settled']): void { this.report = { ...this.report, settled }; this.onReport?.(this.report) }
  get camera(): T.PerspectiveCamera { return this.eye.camera }
  /** Set while the visitor stands in the street or on the boat. */
  get foot() { return this.eye.foot }
  private get now() { return this.eye.now }
  get focus(): T.Vector3 { return this.foot ? this.camera.position : this.now.at }

  // ---- Every frame.
  update(dt: number): void {
    this.time += dt; this.look.uTime.value = this.time
    this.hourNow = Math.abs(this.hour - this.hourNow) < 0.01 ? this.hour : T.MathUtils.damp(this.hourNow, this.hour, 2.2, dt); daylight(this.hourNow, this.look, this.sun, this.sky)
    const sp = this.spread; sp.r += T.MathUtils.clamp(sp.goal - sp.r, -190 * dt * sp.speed, (18 + sp.r * 0.55) * dt * sp.speed); this.look.uSpread.value.set(sp.x, sp.z, sp.r, sp.soft)
    if (this.reading) this.reading = this.eye.ground.read(); this.live(dt); this.experiment(dt); this.eye.update(dt); this.sunlight()
  }
  private live(dt: number): void {
    const { crowd, walkers } = this.town, me = this.eye.aboard === null ? this.foot : null
    for (const [i, w] of walkers.entries()) {
      const pace = w.speed * dt * (w.way === STREET && Math.abs(w.s - this.middle) < 24 && !BIG.has(w.actor.kind) ? giveWay(w, this.town.still, dt) : 1); w.s += w.dir * pace; const L = w.way.length; if (w.s > L - 1) w.s = 1; if (w.s < 1) w.s = L - 1
      const p = w.way.point(w.s, w.side), a = w.actor; a.x = p.x; a.z = p.z; a.y = footing(p.x, p.z); a.turn = Math.atan2(p.dx * w.dir, p.dz * w.dir); a.phase += pace * 4.6; a.pace = 0.9
      // Passers-by step round the visitor instead of walking through.
      let room = 0; if (me && !BIG.has(a.kind)) { const dx = a.x - me.x, dz = a.z - me.z, along = dx * p.dx + dz * p.dz, off = dx * p.dz - dz * p.dx; if (Math.abs(along) < 2.2 && Math.abs(off) < 1.6) room = Math.max(0, 0.95 * Math.cos(along / 2.2 * Math.PI / 2) ** 0.5 - Math.abs(off)) * (off < 0 ? -1 : 1) }
      const k = this.aside[i] = Math.abs(room) < 1e-3 && Math.abs(this.aside[i]!) < 1e-3 ? 0 : T.MathUtils.damp(this.aside[i]!, room, 5, dt); if (k) { a.x += p.dz * k; a.z -= p.dx * k }
    }
    for (const c of this.carts) { c.s += c.m.dir * c.m.speed * dt; const L = c.m.way.length; if (c.s > L - 1) c.s = 1; if (c.s < 1) c.s = L - 1; const p = c.m.way.point(c.s, c.m.side), f = c.m.way.point(c.s + c.m.dir, c.m.side), y = footing(p.x, p.z); c.mesh.position.set(p.x, y, p.z); c.mesh.rotation.set(-Math.atan2(footing(f.x, f.z) - y, 1), Math.atan2(p.dx * c.m.dir, p.dz * c.m.dir), 0, 'YXZ') }
    const mid = RIVER.near(0, 0).s
    for (const [i, b] of this.boats.entries()) {
      // With the visitor on board she lies to at the edge of the picture instead of starting over.
      if (this.eye.aboard !== i || Math.abs(b.group.position.z) < 74) b.s += b.v.speed * dt; if (b.v.speed < 0 && b.s < 60) b.s = b.v.tow ? mid - 34 : mid + 150; if (b.v.speed > 0 && b.s > mid + 150) b.s = 60
      const near = 1 - T.MathUtils.smoothstep(Math.abs(b.s - mid), 14, 44), far = T.MathUtils.smoothstep(Math.abs(b.s - mid), 45, 80), p = RIVER.point(b.s, b.v.mast === 'tilt' ? b.v.side * (1 - near * 0.7) - far * 1.3 : b.v.side), roll = b.v.seed; b.group.position.set(p.x, Math.sin(this.time * 0.8 + roll) * 0.05, p.z)
      // The boat before the bridge swings a little across the current: she is in trouble.
      const fuss = b.v.mast === 'tilt' ? near * 0.2 * Math.sin(this.time * 0.23 + 1) + near * 0.1 : 0
      b.group.rotation.set(Math.sin(this.time * 0.6 + roll) * 0.006, Math.atan2(-p.dx * b.v.turn, -p.dz * b.v.turn) + fuss, Math.sin(this.time * 0.9 + roll) * 0.014, 'YXZ')
      // The mast comes down as she nears the arch and is flat before the bow is under it.
      if (b.mast) b.mast.rotation.x = -1.42 * (1 - T.MathUtils.smoothstep(Math.abs(b.s - mid), 17, 41)); b.group.updateMatrixWorld(); if (b.mast) this.rig(b.group, b.mast)
      const q = new T.Vector3(); for (const c of b.v.crew) { q.set(c.x, c.y - 0.05, c.z).applyMatrix4(b.group.matrixWorld); c.actor.x = q.x; c.actor.y = q.y; c.actor.z = q.z; c.actor.turn = b.group.rotation.y + c.turn; c.actor.phase += dt * 2.2; c.actor.pace = 0.35 }
    }
    const towed = this.boats.find(b => b.v.tow)
    if (towed) {
      // Trackers lean into a rope that runs to the masthead, as in the painting.
      const lead = new T.Vector3(), head = new T.Vector3(0, 14, 0.5).applyMatrix4(towed.group.matrixWorld), a = new T.Vector3(), c = new T.Vector3(), m = new T.Matrix4(), q = new T.Quaternion(), z = new T.Vector3(0, 0, 1)
      towed.v.tow!.forEach((t, i) => { const s = towed.s - 40 - i * 1.7, p = RIVER.point(s, halfWidth(s) + 5.6 + (i % 2) * 0.3); t.x = p.x; t.z = p.z; t.y = footing(p.x, p.z); t.turn = Math.atan2(-p.dx, -p.dz); t.phase += dt * 1.9; t.pace = 0.8; if (!i) lead.set(t.x, t.y + 1.2, t.z) })
      const at = (u: number, to: T.Vector3) => { to.lerpVectors(head, lead, u); to.y -= Math.sin(Math.PI * u) * 3.4 }
      for (let i = 0; i < 16; i++) { at(i / 16, a); at((i + 1) / 16, c); const d = c.clone().sub(a), l = d.length(); this.rope.setMatrixAt(i, m.compose(a.add(c).multiplyScalar(0.5), q.setFromUnitVectors(z, d.divideScalar(l)), new T.Vector3(0.05, 0.05, l * 1.02))) } this.rope.instanceMatrix.needsUpdate = true
    }
    // While the timbers are bare, nobody is on the bridge and no boat is under it.
    const bare = this.lab !== 'off' && this.lab !== 'load', open = this.deck.position.y > 0.4
    for (const a of crowd.list) { const o = onBridge(a.x, a.z), on = Math.abs(o.s) < 22 && Math.abs(o.t) < 6; if (on && !a.ride) a.size = bare || open ? 0 : this.lab === 'load' ? ((a.x * 7.3 + a.dress * 3.1 + 100) % 1 + 1) % 1 < this.heavy * 1.05 || a.pace === 0 ? 1 : 0 : 1; else if (a.size === 0) a.size = 1; if (me && (a.x - me.x) ** 2 + (a.z - me.z) ** 2 < (BIG.has(a.kind) ? 0.7 : 0.11)) a.size = 0; if (bare && a.ride) a.size = Math.abs(o.s) < 40 && Math.hypot(a.x, a.z) < 44 ? 0 : 1 }
    this.rope.visible = !bare; for (const b of this.boats) b.group.visible = !(bare && Math.hypot(b.group.position.x, b.group.position.z) < 44); for (const c of this.carts) { const o = onBridge(c.mesh.position.x, c.mesh.position.z); c.mesh.visible = !((bare || open) && Math.abs(o.s) < 24 && Math.abs(o.t) < 8) && !(me && Math.hypot(c.mesh.position.x - me.x, c.mesh.position.z - me.z) < 0.9) }
    const round = this.eye.round; round.length = 0
    if (me) { for (const a of this.rooted) if (a.size && Math.abs(a.x - me.x) < 3 && Math.abs(a.z - me.z) < 3) round.push({ x: a.x, z: a.z, r: BIG.has(a.kind) ? 1.25 : a.kind === 'lean' ? 0.42 : 0.62 }); for (const c of this.carts) if (c.mesh.visible && c.mesh.position.distanceToSquared(this.camera.position) < 25) round.push({ x: c.mesh.position.x, z: c.mesh.position.z, r: c.m.speed > 0.7 ? 0.9 : 1.7 }) }
    crowd.update(this.camera.position, 46 + 70 * this.quality.rich + (this.foot ? 0 : this.now.dist), this.quality.rich > 0.7 ? 6.5 : 4.5, this.camera)
  }
  /** The ropes of the falling mast: those ahead stay taut, those behind go slack and heap up on the roof. */
  private rig(boat: T.Group, mast: T.Object3D): void {
    const a = new T.Vector3(), e = new T.Vector3(), p = new T.Vector3(), q = new T.Vector3(), m = new T.Matrix4(), turn = new T.Quaternion(), ahead = new T.Vector3(0, 0, 1), sway = Math.sin(this.time * 0.9) * 0.06
    LINES.forEach(([up, x0, x1, y1, z1, slack, aloft], i) => {
      a.set(x0, up, 0).applyQuaternion(mast.quaternion).add(mast.position); if (aloft) e.set(x1, y1, z1).applyQuaternion(mast.quaternion).add(mast.position); else e.set(x1, y1, z1)
      const stand = aloft ? Math.hypot(up - y1, x0 - x1) : Math.hypot(x0 - x1, mast.position.y + up - y1, mast.position.z - z1), d = a.distanceTo(e), long = Math.max(stand * slack, d * 1.004), sag = Math.min(Math.sqrt(0.375 * (long - d) * d), long * 0.42)
      const at = (u: number, to: T.Vector3) => { to.lerpVectors(a, e, u); const k = 4 * u * (1 - u); to.y -= sag * k; to.x += (sway + (i % 3 - 1) * 0.16 * Math.min(1, sag)) * k; const floor = to.z < GRAND.z1 + 0.5 && to.z > GRAND.z0 - 0.3 && Math.abs(to.x) < GRAND.half + 0.3 ? GRAND.roof - (Math.abs(to.x) / 2.9) ** 3 * 0.6 + 0.03 : 1.1; if (to.y < floor) to.y = floor }
      for (let k = 0; k < 8; k++) { at(k / 8, p); at((k + 1) / 8, q); p.applyMatrix4(boat.matrixWorld); q.applyMatrix4(boat.matrixWorld); const w = q.clone().sub(p), l = Math.max(0.001, w.length()); this.rope.setMatrixAt(16 + i * 8 + k, m.compose(p.clone().add(q).multiplyScalar(0.5), turn.setFromUnitVectors(ahead, w.divideScalar(l)), new T.Vector3(0.026, 0.026, l * 1.03))) }
    }); this.rope.instanceMatrix.needsUpdate = true
  }
  private experiment(dt: number): void {
    const lab = this.lab, bare = lab !== 'off' && lab !== 'load'; this.labT += dt
    const y = T.MathUtils.damp(this.deck.position.y, bare ? 26 : 0, bare ? 2.4 : 3, dt); this.deck.position.y = y < 0.01 ? 0 : y; this.deck.visible = y < 24
    let three: readonly P[] = ROW3, four: readonly P[] = FOUR, up3 = 0, up4 = 0; const beamUp = [0, 0, 0, 0, 0], fall = (from: number, long = 1.1) => { const t = T.MathUtils.clamp((this.labT - from) / long, 0, 1); return 22 * (1 - ease(t)) }
    if (bare) {
      if (lab === 'gap') { up3 = up4 = 99; beamUp.fill(99) }
      if (lab === 'three') { up4 = 99; up3 = fall(0.5); beamUp.fill(99) }
      if (lab === 'four') { up3 = 99; up4 = fall(0.5); beamUp.fill(99) }
      if (lab === 'woven') { up3 = fall(0.4); up4 = fall(3.2, 1.4); for (let i = 0; i < 5; i++) beamUp[i] = fall(1.7 + i * 0.22, 1) }
      if (this.dropped && lab !== 'gap') {
        const before = this.body.fallen; for (let k = 0; k < 2; k++) step(this.body, this.rows, Math.min(dt, 0.034) / 2, 0.05); three = this.body.three; four = this.body.four; up3 = this.rows.three ? 0 : 99; up4 = this.rows.four ? 0 : 99
        if (this.body.fallen && !before) this.tell('fell'); else if (!this.body.fallen && this.body.t > 2.2 && this.report.settled === 'none') this.tell('held')
        this.report.beams.forEach((b, i) => { if (!b) beamUp[i] = Math.min(3.4, this.body.t * 5) }); if (lab === 'three' || lab === 'four') beamUp.fill(99)
      }
    }
    this.truss.pose(three, four, up3, up4, up3 > 60 ? 0 : 99, up4 > 60 ? 0 : 99, beamUp); this.truss.beams.forEach((b, i) => { b.visible = beamUp[i]! < 60 })
    this.lone.visible = lab === 'gap'
    if (lab === 'gap') {
      // One timber pushed out from the south bank: it reaches a third of the way, tips and is gone.
      const t = this.loneT < 0 ? 0 : (this.loneT += dt), out = -9.2 + 3.4 * ease(Math.min(1, t / 1.6)), tip = Math.max(0, t - 1.7), a = Math.min(1.25, tip * tip * 1.3), drop = Math.max(0, tip - 0.75), Y = 3.4 - drop * drop * 5
      this.lone.position.set(Math.sin(TURN) * (out + Math.sin(a) * 0.4), Math.max(-1.2 + Math.sin(this.time) * 0.02, this.loneT < 0 ? 3.4 + Math.sin(this.time * 1.2) * 0.06 : Y), -Math.cos(TURN) * out); this.lone.rotation.set(-a * (Y > 0 ? 1 : 0.25), -TURN, 0, 'YXZ'); if (t > 3.4 && this.report.settled !== 'fell') this.tell('fell')
    }
  }
  /** Can the arch, as it stands now, carry itself? Used by the caption. */
  sound(): boolean { return holds(this.rows, 4) }
  /** The boat that is pulled along from the bank. */
  get towed(): number { return this.boats.findIndex(b => b.v.tow) }
  /** Eyes of someone standing at `p` on a boat, and which way her bow points. */
  private seat(i: number, p: Spot): { at: T.Vector3; yaw: number } { const b = this.boats[i]!; return { at: new T.Vector3(p.x, foredeck(b.v.kind, b.v.load).y(p.z) + EYES, p.z).applyMatrix4(b.group.matrixWorld), yaw: b.group.rotation.y + Math.PI } }
  /** Room on the deck, clear of the crew. */
  private room(i: number, p: Spot, apart = 0.55): boolean { const { v } = this.boats[i]!; return foredeck(v.kind, v.load).on(p.x, p.z) && !v.crew.some(c => { const d = Math.hypot(c.x - p.x, c.z - p.z); return d < apart && (this.eye.aboard !== i || d < Math.hypot(c.x - this.eye.deck.x, c.z - this.eye.deck.z)) }) }
  /** On board, where there is most room on the foredeck. */
  board(i: number, seconds = 0): void {
    const { v } = this.boats[i]!, d = foredeck(v.kind, v.load); let best = { x: 0, z: (d.from + d.to) / 2 }, most = -1
    for (let z = d.from + 0.3; z < d.to - 1; z += 0.4) for (let x = -1.2; x <= 1.2; x += 0.4) { if (!d.on(x, z)) continue; const far = Math.min(1.6, ...v.crew.map(c => Math.hypot(c.x - x, c.z - z))) - Math.abs(x) * 0.12; if (far > most) { most = far; best = { x, z } } }
    this.eye.ride(i, best, seconds)
  }
  private tick = 0; private readonly middle = STREET.near(0, 0).s
  private sunlight(): void {
    const at = this.foot ? this.camera.position : this.now.at, wide = this.foot ? 34 : T.MathUtils.clamp(this.now.dist * Math.tan(this.now.fov * DEG / 2) * Math.max(1, this.camera.aspect) * 1.5, 14, 105), c = this.sun.shadow.camera, texel = wide * 2 / this.quality.shadow
    const fx = this.foot ? at.x - Math.sin(this.foot.yaw) * wide * 0.7 : at.x, fz = this.foot ? at.z - Math.cos(this.foot.yaw) * wide * 0.7 : at.z
    this.sun.target.position.set(Math.round(fx / texel) * texel, 3, Math.round(fz / texel) * texel); this.sun.position.copy(this.sun.target.position).addScaledVector(this.look.uSun.value, 170); this.sun.target.updateMatrixWorld()
    if (Math.abs(c.right - wide) > 0.5) { c.left = c.bottom = -wide; c.right = c.top = wide; c.near = 20; c.far = 330; c.updateProjectionMatrix(); this.sun.shadow.normalBias = wide * 0.0022; this.look.uPenumbra.value = 0.09 / (2 * wide) }
  }
  private cells: Cell[] = []; private tall = 900
  /** Leaves out what would be smaller than so many points on the screen. */
  private aim(points: number, reach: number): void { const per = points * 2 * Math.tan(this.camera.fov * DEG / 2) / this.tall, shadow = (this.sun.shadow.camera.right * 2 / this.quality.shadow) * (this.foot ? 3 : 5); for (const c of this.cells) c.look(this.camera.position, per, reach, shadow) }
  render(): void {
    const r = this.renderer, cam = this.camera
    // Shadows and reflections are redrawn on alternate frames, shadows first: the reflection is lit through them.
    this.tick++; r.shadowMap.autoUpdate = this.tick % 2 === 0 || this.tick < 4
    if (this.quality.mirror && cam.position.y > 0 && this.tick > 1 && (this.tick % 2 === 1 || this.tick < 4)) {
      // The same town seen from below the water. The ripples swallow small things, and what is far off is hidden by the banks.
      const m = this.mirrorEye, d = new T.Vector3(); cam.getWorldDirection(d); const up = new T.Vector3(0, 1, 0).applyQuaternion(cam.quaternion); m.position.set(cam.position.x, -cam.position.y, cam.position.z); m.up.set(up.x, -up.y, up.z); m.lookAt(cam.position.x + d.x, -cam.position.y - d.y, cam.position.z + d.z); m.projectionMatrix.copy(cam.projectionMatrix); m.updateMatrixWorld()
      this.mirrorUniforms.uMirrorAt.value.multiplyMatrices(m.projectionMatrix, m.matrixWorldInverse)
      const plane = new T.Plane(UP.clone(), 0.02).applyMatrix4(m.matrixWorldInverse), clip = new T.Vector4(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant), e = m.projectionMatrix.elements, q = new T.Vector4((Math.sign(clip.x) + e[8]!) / e[0]!, (Math.sign(clip.y) + e[9]!) / e[5]!, -1, (1 + e[10]!) / e[14]!); clip.multiplyScalar(2 / clip.dot(q)); e[2] = clip.x; e[6] = clip.y; e[10] = clip.z + 1 - 0.0005; e[14] = clip.w
      m.projectionMatrixInverse.copy(m.projectionMatrix).invert(); this.water.visible = false; const auto = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; this.blades.visible = false; r.setRenderTarget(this.mirror); r.setClearColor(0, 0); r.clear(); this.town.crowd.reflect(true); this.aim(5, 140); r.render(this.scene, m); this.town.crowd.reflect(false); r.shadowMap.autoUpdate = auto; this.water.visible = this.blades.visible = true
    }
    this.aim(1.5, Infinity); this.press.mix.uniforms.uMoon!.value = T.MathUtils.smoothstep(this.hourNow, 18.9, 20); this.press.mix.uniforms.uAir!.value = this.foot ? 1.1 : T.MathUtils.clamp(70 / this.now.dist, 0.2, 1); this.press.render(r, this.scene, cam, this.look.uNight.value)
  }
  /** For machines that still cannot keep up at the lowest sharpness: no reflections of the town, only of the sky. */
  relax(): void { this.quality.mirror = 0; this.mirrorUniforms.uMirrorOn.value = 0 }
  /** People before one's eyes, or the bridge. */
  private lively(x: number, z: number, yaw: number): number {
    const u = -Math.sin(yaw), v = -Math.cos(yaw), seen = (X: number, Z: number, from: number, to: number) => { const l = Math.hypot(X - x, Z - z); return l > from && l < to && ((X - x) * u + (Z - z) * v) / l > 0.9 }
    let n = 0; for (const a of this.town.crowd.list) if (!a.ride && seen(a.x, a.z, 3, 26)) n++; return Math.min(1, n / 9) * 0.8 + (seen(0, 0, 14, 80) ? 0.5 : 0)
  }
  /** Is this place in the river? Kept for the boat landing. */
  wet(x: number, z: number): boolean { const n = RIVER.near(x, z); return n.d < halfWidth(n.s) && deckHeight(onBridge(x, z).s) < 3 }
  screen(x: number, y: number, z: number): { x: number; y: number; front: boolean; d: number } { const p = new T.Vector3(x, y, z), d = p.distanceTo(this.camera.position); p.project(this.camera); return { x: p.x * 0.5 + 0.5, y: 0.5 - p.y * 0.5, front: p.z < 1 && p.z > -1, d } }
  private ray = new T.Raycaster()
  /** Whoever stands under the finger, or the spot on the ground. */
  touch(nx: number, ny: number): { actor?: { kind: string; index: number }; ground?: Spot; deck?: Spot; boat?: number } {
    this.ray.setFromCamera(new T.Vector2(nx, ny), this.camera); const { origin: o, direction: d } = this.ray.ray, low = this.foot !== null
    // The finger stops at the first ground or house; nobody behind that is meant.
    const hit = this.eye.ground.cast(o, d, low ? 80 : 420, low); let who = -1, best = (hit?.far ?? 80) + 0.9
    this.town.crowd.list.forEach((a, i) => { if (!a.size || (low && (a.x - o.x) ** 2 + (a.z - o.z) ** 2 < 0.8)) return; const t = ((a.x - o.x) * d.x + (a.y + 0.9 - o.y) * d.y + (a.z - o.z) * d.z); if (t < 0.4 || t > best) return; const px = o.x + d.x * t - a.x, py = o.y + d.y * t - a.y - 0.85, pz = o.z + d.z * t - a.z; if (Math.hypot(px, pz) < 0.42 + t * 0.006 && Math.abs(py) < 1) { best = t; who = i } })
    if (who >= 0) return { actor: { kind: this.town.crowd.list[who]!.kind, index: who } }
    if (low) {
      // The deck one stands on, or another boat close enough to step onto.
      const m = new T.Matrix4(), r = new T.Ray(), p = new T.Vector3(), mine = this.eye.aboard; let far = Math.min(hit?.far ?? 45, 45), boat = -1
      if (mine !== null) { const b = this.boats[mine]!, d = foredeck(b.v.kind, b.v.load); r.copy(this.ray.ray).applyMatrix4(m.copy(b.group.matrixWorld).invert()); if (r.intersectPlane(new T.Plane(UP, -d.y(this.eye.deck.z)), p) && this.room(mine, p)) return { deck: { x: p.x, z: p.z } } }
      this.boats.forEach((b, i) => { if (b.v.kind === 'skiff' || i === mine || !b.group.visible) return; const { L, B, D } = BOATS[b.v.kind]; r.copy(this.ray.ray).applyMatrix4(m.copy(b.group.matrixWorld).invert()); if (!r.intersectBox(new T.Box3(new T.Vector3(-B / 2, 0, -L / 2), new T.Vector3(B / 2, D + 1.6, L / 2)), p)) return; const t = p.distanceTo(r.origin); if (t < far) { far = t; boat = i } })
      if (boat >= 0) return { boat }
    }
    return { ground: hit ? { x: hit.x, z: hit.z } : undefined }
  }
  whereIs(i: number): { x: number; y: number; z: number } { const a = this.town.crowd.list[i]!; return { x: a.x, y: a.y + 2, z: a.z } }
  boatAt(i: number): T.Vector3 { return this.boats[i]!.group.position }
  dispose(): void { this.trash.forEach(t => t.dispose()); this.town.crowd.dispose(); this.truss.dispose(); this.press.dispose(); this.mirror.dispose(); this.sun.dispose(); this.look.uNoise.value?.dispose(); this.look.uLamps.value?.dispose() }
}
