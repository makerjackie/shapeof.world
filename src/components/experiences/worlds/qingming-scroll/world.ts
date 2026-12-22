import * as T from 'three'
import { Truss } from './bridge'
import { BOATS } from './boats'
import { Builder, Kind, seeded } from './builder'
import { daylight } from './daylight'
import { blocked, deckHeight, footing, halfWidth, onBridge, RIVER, TURN, walkable } from './land'
import { ALL, FOUR, holds, standing, step, THREE as ROW3, type Body, type P, type Rows } from './model'
import { lampMap, look, noise, paint, twigTexture, waterMaterial } from './paint'
import { Press } from './press'
import { buildTown, groundPiece, vesselPiece, waterPiece, type Mover, type Town, type Vessel } from './town'
import { HUE } from './pieces'

/** Where the eye goes: a point, a bearing (0 looks north), a height angle and a distance. */
export type Shot = { at: readonly [number, number, number]; yaw: number; pitch: number; dist: number; fov: number; /** Screen shift of the subject, as a share of the picture. */ shift?: readonly [number, number]; sway?: number; near?: number; free?: number }
export type LabStage = 'off' | 'gap' | 'three' | 'four' | 'woven' | 'pull' | 'load'
export type LabReport = { settled: 'none' | 'held' | 'fell'; beams: boolean[] }
const UP = new T.Vector3(0, 1, 0), DEG = Math.PI / 180, ease = (t: number) => t * t * t * (t * (t * 6 - 15) + 10)

/** Animals need more room before they fill the view of someone on foot. */
const BIG = new Set<string>(['horse', 'rider', 'ox', 'camel', 'donkey'])
type Fly = { t: number; seconds: number; from: { at: T.Vector3; yaw: number; pitch: number; dist: number; fov: number } }
/** Everything that lives in the picture: town, light, people, boats, the bridge experiment and the camera. */
export class World {
  readonly scene = new T.Scene(); readonly camera = new T.PerspectiveCamera(30, 1, 0.3, 900); readonly look = look(); readonly town: Town
  private sun = new T.DirectionalLight('#fff', 4); private sky = new T.HemisphereLight('#fff', '#888', 1.5); private press: Press; private truss: Truss; private deck = new T.Group(); private blades = new T.Group(); private water: T.Mesh; private mirror: T.WebGLRenderTarget; private mirrorEye = new T.PerspectiveCamera(); private mirrorUniforms = { uMirror: { value: null as T.Texture | null }, uMirrorOn: { value: 1 }, uMirrorAt: { value: new T.Matrix4() } }
  private boats: { v: Vessel; group: T.Group; mast?: T.Object3D; s: number }[] = []; private rope!: T.InstancedMesh; private carts: { m: Mover; mesh: T.Mesh; s: number }[] = []; private lone: T.Mesh; private loneT = -1
  private trash: { dispose(): void }[] = []; private time = 0
  // Camera state.
  shot: Shot; private now = { at: new T.Vector3(), yaw: 0, pitch: 0, dist: 60, fov: 30 }; private fly: Fly | null = null; private nudge = { yaw: 0, pitch: 0, zoom: 1 }; private drift = 0; private shift = new T.Vector2(); private goal = new T.Vector2()
  /** On foot: position and where the eyes point. */
  foot: { x: number; z: number; yaw: number; pitch: number; y: number } | null = null; walkTo: { x: number; z: number } | null = null; stick = { x: 0, y: 0 }; keys = new Set<string>(); private bob = 0; aboard: number | null = null
  hour = 8.2; private hourNow = 8.2; private spread = { x: 0, z: 0, r: 0, goal: 700, soft: 40, speed: 1 }
  // The experiment.
  lab: LabStage = 'off'; private body: Body = standing(); private rows: Rows = ALL; private dropped = false; private labT = 0; private heavy = 0; report: LabReport = { settled: 'none', beams: [true, true, true, true, true] }; onReport: ((r: LabReport) => void) | null = null; glowBeam = -1
  constructor(private renderer: T.WebGLRenderer, signs: T.Texture, readonly quality: { rich: number; samples: number; mirror: number; shadow: number }, first: Shot) {
    const r = seeded(7), L = this.look; this.shot = first; this.jump(first)
    L.uNoise.value = noise(r); L.uSigns.value = signs; signs.colorSpace = T.NoColorSpace; signs.anisotropy = 8
    this.town = buildTown(quality.rich); L.uLamps.value = lampMap(this.town.lamps, L.uLampBox.value)
    const solid = paint(L), both = paint(L, { double: true }), folk = paint(L, { figure: true, double: true }); this.trash.push(solid, both, folk)
    const add = (g: T.BufferGeometry, m: T.Material, to: T.Object3D = this.scene, cast = true) => { const mesh = new T.Mesh(g, m); mesh.castShadow = cast; mesh.receiveShadow = true; to.add(mesh); this.trash.push(g); return mesh }
    for (const c of this.town.chunks) if (c.size) add(c.geometry(), both)
    add(this.town.deck.geometry(), both, this.deck); this.scene.add(this.deck)
    for (let x = -340; x < 292; x += 79) { const g = groundPiece(x, x + 79, quality.rich > 0.7 ? 1.97 : 2.633); add(g.geometry(), solid, this.scene, false) }
    for (const c of this.town.grass) if (c.size) add(c.geometry(), solid, this.blades, false); this.scene.add(this.blades)
    this.truss = new Truss(both, both); this.scene.add(this.truss.group)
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
    this.town.crowd.build(folk); this.scene.add(this.town.crowd.group)
    for (const v of this.town.vessels) {
      const group = new T.Group(); add(vesselPiece(v).geometry(), both, group); let mast: T.Object3D | undefined
      if (v.mast === 'tilt') { const b = new Builder(); b.ink(HUE.old); const H = 12.5; for (const i of [-1, 1]) b.tube([[i * 0.85, 0, 0], [i * 0.12, H, 0]], 0.13, 0.08, 6); for (let k = 1; k < 6; k++) { const q = k / 6; b.beam([-0.85 + 0.73 * q, H * q, 0], [0.85 - 0.73 * q, H * q, 0], 0.07) } mast = new T.Group(); mast.position.set(0, BOATS.grain.D * 0.62 + 0.1, -1); add(b.geometry(), both, mast); group.add(mast) }
      this.scene.add(group); this.boats.push({ v, group, mast, s: v.s })
    }
    { const b = new Builder(); b.ink(HUE.dark); b.beam([0, 0, -0.5], [0, 0, 0.5], 1); this.rope = new T.InstancedMesh(b.geometry(), solid, 16); this.rope.frustumCulled = false; this.scene.add(this.rope); this.trash.push(this.rope.geometry, this.rope) }
    for (const m of this.town.movers) { const b = new Builder(); m.build(b); this.carts.push({ m, mesh: add(b.geometry(), both), s: m.s }) }
    const wg = waterPiece(), wm = waterMaterial(L, this.mirrorUniforms); this.water = new T.Mesh(wg, wm); this.water.frustumCulled = false; this.scene.add(this.water); this.trash.push(wg, wm)
    this.mirror = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: 0 }); this.mirrorUniforms.uMirror.value = this.mirror.texture; this.mirrorUniforms.uMirrorOn.value = quality.mirror ? 1 : 0
    this.sun.castShadow = true; this.sun.shadow.mapSize.setScalar(quality.shadow); this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.06; this.sun.shadow.radius = 2.4; this.scene.add(this.sun, this.sun.target, this.sky)
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap; this.press = new Press(L, quality.samples)
    this.live(0)
  }
  resize(w: number, h: number, ratio: number): void { this.camera.aspect = w / h; this.press.size(w, h, ratio); this.mirror.setSize(Math.max(2, Math.round(w * ratio * this.quality.mirror)), Math.max(2, Math.round(h * ratio * this.quality.mirror))) }

  // ---- What the visitor asks for.
  /** Lets colour spread through the painting from a point, or draws it back in. */
  bloom(x: number, z: number, radius: number, soft = 40, speed = 1, from?: number): void { if (from !== undefined || (this.spread.r < 5)) { this.spread.x = x; this.spread.z = z } this.spread.goal = radius; this.spread.soft = soft; this.spread.speed = speed; this.spread.x = x; this.spread.z = z; if (from !== undefined) this.spread.r = from }
  go(shot: Shot, seconds = 3.2): void {
    if (this.foot || this.aboard !== null) { const dir = new T.Vector3(); this.camera.getWorldDirection(dir); this.now = { at: this.camera.position.clone().addScaledVector(dir, 12), yaw: Math.atan2(-dir.x, -dir.z), pitch: Math.asin(T.MathUtils.clamp(-dir.y, -1, 1)), dist: 12, fov: this.camera.fov } }
    this.foot = null; this.aboard = null; this.walkTo = null; this.shot = shot; this.nudge = { yaw: 0, pitch: 0, zoom: 1 }; this.drift = 0
    this.fly = seconds > 0 ? { t: 0, seconds, from: { at: this.now.at.clone(), yaw: this.now.yaw, pitch: this.now.pitch, dist: this.now.dist, fov: this.now.fov } } : null; if (!seconds) this.jump(shot)
  }
  private jump(s: Shot): void { this.now = { at: new T.Vector3(...s.at), yaw: s.yaw, pitch: s.pitch, dist: s.dist, fov: s.fov } }
  walk(x: number, z: number, yaw: number, pitch = 0): void { this.aboard = null; this.fly = null; this.walkTo = null; this.foot = { x, z, yaw, pitch, y: footing(x, z) + 1.58 } }
  ride(i: number): void { this.aboard = i; this.walkTo = null; const b = this.boats[i]!; this.foot = { x: 0, z: 0, yaw: b.group.rotation.y + Math.PI, pitch: 0.02, y: 0 } }
  /** A drag across the picture, in pixels. */
  turn(dx: number, dy: number, height: number): void {
    if (this.foot) { const k = this.camera.fov * DEG / height * 1.25; this.foot.yaw += dx * k; this.foot.pitch = T.MathUtils.clamp(this.foot.pitch + dy * k, -1.1, 1.1); return }
    const free = this.shot.free ?? 1.1; this.nudge.yaw = T.MathUtils.clamp(this.nudge.yaw - dx * 0.0042, -free, free); this.nudge.pitch = T.MathUtils.clamp(this.nudge.pitch + dy * 0.0032, 0.03 - this.shot.pitch, 1.35 - this.shot.pitch); this.drift = 9
  }
  zoom(f: number): void { if (this.foot) { this.camera.fov = T.MathUtils.clamp(this.camera.fov * f, 22, 74); return } this.nudge.zoom = T.MathUtils.clamp(this.nudge.zoom * f, 0.38, 1.9) }
  setLab(stage: LabStage): void { this.lab = stage; this.body = standing(); this.dropped = false; this.labT = 0; this.loneT = -1; this.report = { settled: 'none', beams: [true, true, true, true, true] }; this.rows = stage === 'three' ? { ...ALL, four: false } : stage === 'four' ? { ...ALL, three: false } : ALL; this.onReport?.(this.report) }
  /** Takes the props away. */
  release(): void { if (this.lab === 'gap') { this.loneT = 0; return } this.body = standing(); this.dropped = true; this.labT = 9; this.tell('none') }
  pull(i: number): void { const beams = this.report.beams.map((b, k) => k === i ? !b : b); this.report = { ...this.report, beams }; this.rows = { ...ALL, beams }; this.body = standing(); this.dropped = true; this.labT = 9; this.tell('none') }
  crowdOn(share: number): void { this.heavy = share }
  private tell(settled: LabReport['settled']): void { this.report = { ...this.report, settled }; this.onReport?.(this.report) }
  get focus(): T.Vector3 { return this.foot ? this.camera.position : this.now.at }

  // ---- Every frame.
  update(dt: number): void {
    this.time += dt; this.look.uTime.value = this.time
    this.hourNow = Math.abs(this.hour - this.hourNow) < 0.01 ? this.hour : T.MathUtils.damp(this.hourNow, this.hour, 2.2, dt); daylight(this.hourNow, this.look, this.sun, this.sky)
    const sp = this.spread; sp.r += T.MathUtils.clamp(sp.goal - sp.r, -190 * dt * sp.speed, (18 + sp.r * 0.55) * dt * sp.speed); this.look.uSpread.value.set(sp.x, sp.z, sp.r, sp.soft)
    this.live(dt); this.experiment(dt); this.see(dt); this.sunlight()
  }
  private live(dt: number): void {
    const { crowd, walkers } = this.town
    for (const w of walkers) {
      w.s += w.dir * w.speed * dt; const L = w.way.length; if (w.s > L - 1) w.s = 1; if (w.s < 1) w.s = L - 1
      const p = w.way.point(w.s, w.side), a = w.actor; a.x = p.x; a.z = p.z; a.y = footing(p.x, p.z); a.turn = Math.atan2(p.dx * w.dir, p.dz * w.dir); a.phase += w.speed * dt * 4.6; a.pace = 0.9
    }
    for (const c of this.carts) { c.s += c.m.dir * c.m.speed * dt; const L = c.m.way.length; if (c.s > L - 1) c.s = 1; if (c.s < 1) c.s = L - 1; const p = c.m.way.point(c.s, c.m.side), f = c.m.way.point(c.s + c.m.dir, c.m.side), y = footing(p.x, p.z); c.mesh.position.set(p.x, y, p.z); c.mesh.rotation.set(-Math.atan2(footing(f.x, f.z) - y, 1), Math.atan2(p.dx * c.m.dir, p.dz * c.m.dir), 0, 'YXZ') }
    const mid = RIVER.near(0, 0).s
    for (const b of this.boats) {
      b.s += b.v.speed * dt; if (b.v.speed < 0 && b.s < 60) b.s = b.v.tow ? mid - 34 : mid + 150; if (b.v.speed > 0 && b.s > mid + 150) b.s = 60
      const near = 1 - T.MathUtils.smoothstep(Math.abs(b.s - mid), 14, 44), p = RIVER.point(b.s, b.v.side * (1 - near * 0.7)), roll = b.v.seed; b.group.position.set(p.x, Math.sin(this.time * 0.8 + roll) * 0.05, p.z)
      // The boat before the bridge swings a little across the current: she is in trouble.
      const fuss = b.v.mast === 'tilt' ? near * 0.2 * Math.sin(this.time * 0.23 + 1) + near * 0.1 : 0
      b.group.rotation.set(Math.sin(this.time * 0.6 + roll) * 0.006, Math.atan2(-p.dx * b.v.turn, -p.dz * b.v.turn) + fuss, Math.sin(this.time * 0.9 + roll) * 0.014, 'YXZ')
      if (b.mast) b.mast.rotation.x = -1.42 * T.MathUtils.smoothstep(near, 0.02, 0.62); b.group.updateMatrixWorld()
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
    for (const a of crowd.list) { const o = onBridge(a.x, a.z), on = Math.abs(o.s) < 22 && Math.abs(o.t) < 6; if (on && !a.ride) a.size = bare || open ? 0 : this.lab === 'load' ? ((a.x * 7.3 + a.dress * 3.1 + 100) % 1 + 1) % 1 < this.heavy * 1.05 || a.pace === 0 ? 1 : 0 : 1; else if (a.size === 0) a.size = 1; if (this.foot && (a.x - this.camera.position.x) ** 2 + (a.z - this.camera.position.z) ** 2 < (BIG.has(a.kind) ? 7 : 1.7)) a.size = 0; if (bare && a.ride) a.size = Math.abs(o.s) < 40 && Math.hypot(a.x, a.z) < 44 ? 0 : 1 }
    this.rope.visible = !bare; for (const b of this.boats) b.group.visible = !(bare && Math.hypot(b.group.position.x, b.group.position.z) < 44); for (const c of this.carts) { const o = onBridge(c.mesh.position.x, c.mesh.position.z); c.mesh.visible = !((bare || open) && Math.abs(o.s) < 24 && Math.abs(o.t) < 8) && !(this.foot && c.mesh.position.distanceTo(this.camera.position) < 3.4) }
    crowd.update(this.camera.position, 46 + 70 * this.quality.rich + (this.foot ? 0 : this.now.dist), this.quality.rich > 0.7 ? 20 : 11)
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
  private see(dt: number): void {
    const cam = this.camera, s = this.shot, n = this.now
    if (this.foot) {
      const f = this.foot, look = this.keys, fwd = (look.has('w') ? 1 : 0) - (look.has('s') ? 1 : 0) - this.stick.y, side = (look.has('d') ? 1 : 0) - (look.has('a') ? 1 : 0) + this.stick.x; let vx = -Math.sin(f.yaw) * fwd + Math.cos(f.yaw) * side, vz = -Math.cos(f.yaw) * fwd - Math.sin(f.yaw) * side
      if (this.aboard !== null) { const b = this.boats[this.aboard]!, q = new T.Vector3(1.0, b.v.kind === 'passenger' ? 2.9 : 3.4, b.v.kind === 'passenger' ? 7.4 : 6.2).applyMatrix4(b.group.matrixWorld); cam.position.lerp(q, 1 - Math.exp(-dt * 5)) }
      else {
        if (vx || vz) this.walkTo = null; else if (this.walkTo) { const dx = this.walkTo.x - f.x, dz = this.walkTo.z - f.z, d = Math.hypot(dx, dz); if (d < 0.25) this.walkTo = null; else { vx = dx / d; vz = dz / d } }
        const l = Math.hypot(vx, vz); if (l > 0.05) {
          const v = (look.has('shift') ? 5.4 : 3) * Math.min(1, l) * dt, mx = vx / l * v, mz = vz / l * v, b = this.town.blocks
          if (walkable(b, f.x + mx, f.z + mz) || !walkable(b, f.x, f.z)) { f.x += mx; f.z += mz } else if (walkable(b, f.x + mx, f.z)) f.x += mx; else if (walkable(b, f.x, f.z + mz)) f.z += mz; else this.walkTo = null
          this.bob += dt * 7
        }
        f.y = T.MathUtils.damp(f.y, footing(f.x, f.z) + 1.58, 9, dt); cam.position.set(f.x, f.y + Math.sin(this.bob) * 0.022, f.z)
      }
      cam.rotation.set(f.pitch, f.yaw, 0, 'YXZ'); if (cam.fov < 22 || !this.walked) { cam.fov = cam.aspect < 0.8 ? 66 : 52; this.walked = true } this.goal.set(0, 0)
    } else {
      this.walked = false; this.drift = Math.max(0, this.drift - dt); const tall = cam.aspect < 0.9, wide = tall ? Math.min(2.1, 1.15 / cam.aspect) : 1, sway = (s.sway ?? 0.045) * Math.sin(this.time * 0.12)
      const aim = { yaw: s.yaw + this.nudge.yaw + sway, pitch: s.pitch + this.nudge.pitch, dist: s.dist * wide * this.nudge.zoom }
      if (this.fly) {
        const f = this.fly; f.t = Math.min(1, f.t + dt / f.seconds); const e = ease(f.t), hop = Math.min(1, f.from.at.distanceTo(new T.Vector3(...s.at)) / 160) * Math.sin(Math.PI * e)
        n.at.lerpVectors(f.from.at, new T.Vector3(...s.at), e); let dy = aim.yaw - f.from.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); n.yaw = f.from.yaw + dy * e; n.pitch = f.from.pitch + (aim.pitch - f.from.pitch) * e + hop * 0.12
        // Distance follows the width of the picture, so a change of lens does not lurch.
        const a = f.from.dist * Math.tan(f.from.fov * DEG / 2), b = aim.dist * Math.tan(s.fov * DEG / 2); n.fov = f.from.fov + (s.fov - f.from.fov) * e; n.dist = Math.exp(Math.log(a) + (Math.log(b) - Math.log(a)) * e) * (1 + hop * 0.5) / Math.tan(n.fov * DEG / 2); if (f.t === 1) this.fly = null
      } else { const k = 1 - Math.exp(-dt * 6); n.yaw += (aim.yaw - n.yaw) * k; n.pitch += (aim.pitch - n.pitch) * k; n.dist += (aim.dist - n.dist) * k; n.fov += (s.fov - n.fov) * k; n.at.lerp(new T.Vector3(...s.at), k) }
      cam.fov = n.fov; cam.position.set(n.at.x + Math.sin(n.yaw) * Math.cos(n.pitch) * n.dist, n.at.y + Math.sin(n.pitch) * n.dist, n.at.z + Math.cos(n.yaw) * Math.cos(n.pitch) * n.dist)
      const floor = Math.max(0.6, footing(cam.position.x, cam.position.z) + 0.5); if (cam.position.y < floor) cam.position.y = floor; cam.lookAt(n.at); this.goal.set(tall ? 0 : s.shift?.[0] ?? 0, tall ? 0.06 : s.shift?.[1] ?? 0)
    }
    this.shift.x = T.MathUtils.damp(this.shift.x, this.goal.x, 3, dt); this.shift.y = T.MathUtils.damp(this.shift.y, this.goal.y, 3, dt); cam.near = this.foot ? 0.15 : Math.max(0.3, n.dist * 0.03); cam.far = this.foot ? 620 : 520 + n.dist
    cam.setViewOffset(1000 * cam.aspect, 1000, -this.shift.x * 1000 * cam.aspect, -this.shift.y * 1000, 1000 * cam.aspect, 1000); cam.updateMatrixWorld()
  }
  private walked = false; private tick = 0
  private sunlight(): void {
    const at = this.foot ? this.camera.position : this.now.at, wide = this.foot ? 34 : T.MathUtils.clamp(this.now.dist * Math.tan(this.now.fov * DEG / 2) * Math.max(1, this.camera.aspect) * 1.5, 14, 105), c = this.sun.shadow.camera, texel = wide * 2 / this.quality.shadow
    const fx = this.foot ? at.x - Math.sin(this.foot.yaw) * wide * 0.7 : at.x, fz = this.foot ? at.z - Math.cos(this.foot.yaw) * wide * 0.7 : at.z
    this.sun.target.position.set(Math.round(fx / texel) * texel, 3, Math.round(fz / texel) * texel); this.sun.position.copy(this.sun.target.position).addScaledVector(this.look.uSun.value, 170); this.sun.target.updateMatrixWorld()
    if (Math.abs(c.right - wide) > 0.5) { c.left = c.bottom = -wide; c.right = c.top = wide; c.near = 20; c.far = 330; c.updateProjectionMatrix(); this.sun.shadow.normalBias = wide * 0.0022 }
  }
  render(): void {
    const r = this.renderer, cam = this.camera
    // Phones redraw shadows and reflections on alternate frames.
    const turns = this.quality.rich < 0.7; this.tick++; r.shadowMap.autoUpdate = !turns || this.tick % 2 === 0 || this.tick < 4
    if (this.quality.mirror && cam.position.y > 0 && (!turns || this.tick % 2 === 1 || this.tick < 4)) {
      // The same town seen from below the water.
      const m = this.mirrorEye, d = new T.Vector3(); cam.getWorldDirection(d); const up = new T.Vector3(0, 1, 0).applyQuaternion(cam.quaternion); m.position.set(cam.position.x, -cam.position.y, cam.position.z); m.up.set(up.x, -up.y, up.z); m.lookAt(cam.position.x + d.x, -cam.position.y - d.y, cam.position.z + d.z); m.projectionMatrix.copy(cam.projectionMatrix); m.updateMatrixWorld()
      this.mirrorUniforms.uMirrorAt.value.multiplyMatrices(m.projectionMatrix, m.matrixWorldInverse)
      const plane = new T.Plane(UP, 0.02).applyMatrix4(m.matrixWorldInverse), clip = new T.Vector4(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant), e = m.projectionMatrix.elements, q = new T.Vector4((Math.sign(clip.x) + e[8]!) / e[0]!, (Math.sign(clip.y) + e[9]!) / e[5]!, -1, (1 + e[10]!) / e[14]!); clip.multiplyScalar(2 / clip.dot(q)); e[2] = clip.x; e[6] = clip.y; e[10] = clip.z + 1 - 0.0005; e[14] = clip.w
      m.projectionMatrixInverse.copy(m.projectionMatrix).invert(); this.water.visible = false; const auto = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; this.blades.visible = false; r.setRenderTarget(this.mirror); r.setClearColor(0, 0); r.clear(); r.render(this.scene, m); r.shadowMap.autoUpdate = auto; this.water.visible = this.blades.visible = true
    }
    this.press.mix.uniforms.uMoon!.value = T.MathUtils.smoothstep(this.hourNow, 18.9, 20); this.press.mix.uniforms.uAir!.value = this.foot ? 1.1 : T.MathUtils.clamp(70 / this.now.dist, 0.2, 1); this.press.render(r, this.scene, cam, this.look.uNight.value)
  }
  /** For machines that still cannot keep up at the lowest sharpness: no reflections of the town, only of the sky. */
  relax(): void { this.quality.mirror = 0; this.mirrorUniforms.uMirrorOn.value = 0 }
  /** Is this place in the river? Kept for the boat landing. */
  wet(x: number, z: number): boolean { const n = RIVER.near(x, z); return n.d < halfWidth(n.s) && deckHeight(onBridge(x, z).s) < 3 }
  screen(x: number, y: number, z: number): { x: number; y: number; front: boolean; d: number } { const p = new T.Vector3(x, y, z), d = p.distanceTo(this.camera.position); p.project(this.camera); return { x: p.x * 0.5 + 0.5, y: 0.5 - p.y * 0.5, front: p.z < 1 && p.z > -1, d } }
  private ray = new T.Raycaster()
  /** Whoever stands under the finger, or the spot on the ground. */
  touch(nx: number, ny: number): { actor?: { kind: string; index: number }; ground?: { x: number; z: number } } {
    this.ray.setFromCamera(new T.Vector2(nx, ny), this.camera); const o = this.ray.ray.origin, d = this.ray.ray.direction; let who = -1, end = 0, ground: { x: number; z: number } | undefined
    // The finger stops at the first ground or house; nobody behind that is meant.
    const reach = this.foot ? 70 : this.now.dist * 2.2, stride = reach / 350, houses = this.town.blocks.filter(b => b.w > 6)
    for (end = 1; end < reach; end += stride) { const x = o.x + d.x * end, y = o.y + d.y * end, z = o.z + d.z * end; if (y < footing(x, z)) { ground = { x, z }; break } if (y < 5.4 && blocked(houses, x, z, 0)) break }
    let best = end + 0.9
    this.town.crowd.list.forEach((a, i) => { if (!a.size) return; const t = ((a.x - o.x) * d.x + (a.y + 0.9 - o.y) * d.y + (a.z - o.z) * d.z); if (t < 0.4 || t > best) return; const px = o.x + d.x * t - a.x, py = o.y + d.y * t - a.y - 0.85, pz = o.z + d.z * t - a.z; if (Math.hypot(px, pz) < 0.42 + t * 0.006 && Math.abs(py) < 1) { best = t; who = i } })
    if (who >= 0) return { actor: { kind: this.town.crowd.list[who]!.kind, index: who } }
    return { ground }
  }
  whereIs(i: number): { x: number; y: number; z: number } { const a = this.town.crowd.list[i]!; return { x: a.x, y: a.y + 2, z: a.z } }
  boatAt(i: number): T.Vector3 { return this.boats[i]!.group.position }
  dispose(): void { this.trash.forEach(t => t.dispose()); this.town.crowd.dispose(); this.truss.dispose(); this.press.dispose(); this.mirror.dispose(); this.sun.dispose(); this.look.uNoise.value?.dispose(); this.look.uLamps.value?.dispose() }
}
