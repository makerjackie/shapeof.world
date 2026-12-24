/** Leaving the Earth: the launch, dropping the first stage, one turn around the planet and the burn toward the Moon. */
import * as T from 'three'
import { Near, pose, type Act, type Moment, type Tools } from './act'
import { fallingIce, Smoke, thinFlame, type Puff } from './fire'
import { clamp, dice, ease, glide, mix, RAD, read, vec } from './math'
import { h } from './mission'
import { setLook, lookGlsl, lookUniforms, PICTURES } from './planets'
import { buildPad, joints, type PartId, type Rocket } from './rocket'
import { Fill } from './stage'
import { overEarth, setBodies, shipAt, sunAt, type Spot } from './where'

const ALL: PartId[] = ['s1', 'ring', 's2', 'cone', 's3', 'unit', 'shroud', 'lm', 'sm', 'cm', 'les']
/** The lunar module is out of sight until the shroud opens. */
const CLOSED = ALL.filter(x => x !== 'lm')
/** Puts the ship back together, showing only these parts. */
export function assemble(r: Rocket, show: readonly PartId[]) {
  for (const id of ALL) { const p = r.parts[id]; p.visible = show.includes(id); p.position.set(0, id === 'lm' ? joints.shroud + 0.5 : joints[id === 's1' ? 's1' : id], 0); p.quaternion.identity() }
  r.petals.forEach((p, i) => { const a = (i + 0.5) * 90 * RAD; p.visible = true; p.rotation.set(0, a, 0); p.position.set(Math.sin(a) * 3, 1.9, Math.cos(a) * 3) }); r.root.position.set(0, 0, 0); r.root.quaternion.identity(); r.root.visible = true; r.legs(false)
}

/** Height of the rocket above the pad. */
const lift = (t: number) => Math.max(0, t - 0.3) ** 2

export class PadAct implements Act {
  readonly near: Near
  private pad: ReturnType<typeof buildPad>
  private smoke: Smoke
  private burst: Smoke
  private ice: ReturnType<typeof fallingIce>
  private fire = new T.PointLight(0xff8a3a, 0, 0, 1.4)
  private sky: Fill
  private look = lookUniforms()
  private sunWay = vec(0.14, 0.595, 0.79).normalize()
  private groundMesh: T.Mesh
  constructor(private t: Tools) {
    const { store } = t; this.near = new Near(62, store.light ? 1024 : 2048); this.near.camera.far = 30000; const { scene } = this.near
    this.pad = buildPad(store.ship); scene.add(this.pad.root); this.pad.root.traverse(o => { o.castShadow = o.receiveShadow = true })
    const roll = dice(4), list: Puff[] = [], n = store.light ? 210 : 330
    // The pit throws the smoke out on two sides; some boils up around the platform.
    for (let i = 0; i < n; i++) {
      const birth = -6.4 + (i / n) * 21 + roll() * 0.4, side = i % 2 ? 1 : -1, round = i % 6 === 0, a = roll() * 6.28, speed = mix(70, 128, roll()) * (birth < 1 ? 1 : 1.2)
      list.push(round ? { birth: birth + 4, life: 24, from: [Math.sin(a) * 16, -13, Math.cos(a) * 16], push: [Math.sin(a) * 34, 4 + roll() * 6, Math.cos(a) * 34], drag: 0.7, rise: 1.2 + roll(), size: 4, grow: 4.6, thick: 0.7 } : { birth, life: 30, from: [(roll() - 0.5) * 16, -13, side * 27], push: [(roll() - 0.5) * 40, 4 + roll() * 17, side * speed], drag: 0.52, rise: 1.6 + roll() * 2.2, size: 5 + roll() * 3, grow: 6 + roll() * 2.6, thick: 0.95 })
    }
    this.smoke = new Smoke(list, store.puffs.texture, [0.88, 0.85, 0.81]); this.smoke.look.uSun.value.copy(this.sunWay); this.smoke.look.uSunlight.value.set(1.55, 1.45, 1.3); this.smoke.look.uSky.value.set(0.36, 0.44, 0.56); this.smoke.mesh.position.set(0, 0, 0); scene.add(this.smoke.mesh)
    // The first breath of fire rolls up around the engines before the draught pulls it down.
    const breath = Array.from({ length: 190 }, (_, i): Puff => { const a = roll() * 6.28, r = 2.6 + roll() * 4.2, late = i / 190, up = 1 - late * 0.75; return { birth: -6.8 + late * 5.6 + roll() * 0.3, life: 1.1 + roll() * 1.1, from: [Math.sin(a) * r, -2.8, Math.cos(a) * r], push: [Math.sin(a) * 8, (4 + roll() * 11) * up, Math.cos(a) * 8], drag: 1.6, rise: 0.8, size: 1 + roll() * 1.1, grow: 2.2 + roll() * 1.5, thick: 1 } })
    this.burst = new Smoke(breath, store.puffs.texture, [1, 1, 1]); this.burst.look.uGlow.value = 2.8; this.burst.mesh.renderOrder = 6; scene.add(this.burst.mesh)
    this.ice = fallingIce(store.light ? 900 : 1700); (this.ice.material as T.ShaderMaterial).uniforms.uSun.value.copy(this.sunWay); scene.add(this.ice); this.fire.position.set(0, -9, 0); scene.add(this.fire)
    this.near.sun.intensity = 3.3; this.near.fill.color.set(0x86aee6); this.near.fill.groundColor.set(0x7d7a68); this.near.fill.intensity = 0.8
    scene.environment = store.surroundings('pad', [0.1, 0.22, 0.5], [0.5, 0.62, 0.78], [0.2, 0.2, 0.16], this.sunWay); scene.environmentIntensity = 0.5
    const g = new T.CircleGeometry(16000, 64); g.rotateX(-Math.PI / 2); const m = new T.ShaderMaterial({ uniforms: { uSun: { value: this.sunWay }, uFire: { value: 0 } }, vertexShader: 'varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: /* glsl */`varying vec3 vP; uniform float uFire; float h(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); } float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + vec2(1.)), f.x), f.y); }
void main() { vec2 p = vP.xz; float r = length(p), far = length(vP - cameraPosition), k = n(p / 210.) * .6 + n(p / 61.) * .3 + n(p / 17.) * .1; vec3 bush = mix(vec3(.035, .06, .022), vec3(.12, .13, .055), n(p / 9.) * .5 + n(p / 33.) * .5), water = vec3(.11, .19, .29); float shore = smoothstep(.5, .54, k + smoothstep(1500., 4200., p.y) * .4); vec3 c = mix(bush, water, shore * smoothstep(240., 330., r)); c = mix(vec3(.42, .40, .36) * (.85 + .3 * n(p * .4)), c, smoothstep(118., 126., max(abs(p.x), abs(p.y) * .8))); c += vec3(1., .42, .1) * uFire * exp(-r / 60.) * .5; c = mix(c, vec3(.50, .64, .80), 1. - exp(-far / 7200.)); gl_FragColor = vec4(c, 1.); }` })
    this.groundMesh = new T.Mesh(g, m); this.groundMesh.position.y = -14.6; scene.add(this.groundMesh)
    this.sky = new Fill(/* glsl */`precision highp float; varying vec2 vUv; ${lookGlsl} uniform vec3 uSun; uniform sampler2D uGrain; float w(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return textureLod(uGrain, (i + f + .5) / 256., 0.).r; }
void main() { vec3 d = rayAt(vUv); float y = max(d.y, 0.), s = max(dot(d, uSun), 0.); vec3 c = mix(vec3(.52, .66, .82), vec3(.055, .165, .42), pow(y, .5)); c += vec3(1., .9, .7) * (pow(s, 7.) * .16 + pow(s, 90.) * .5) + vec3(60.) * smoothstep(.99985, .99995, s);
  vec2 p = d.xz / (y + .12) * 1.5; float v = 0., a = .5; vec2 q = p * vec2(1., 2.6); for (int i = 0; i < 5; i++) { v += a * w(q); q = mat2(1.7, .9, -.9, 1.7) * q + 3.1; a *= .52; } c = mix(c, vec3(.90, .93, .97), smoothstep(.46, .9, v) * .5 * smoothstep(0., .16, y)); gl_FragColor = vec4(c, 1.); }`, { ...this.look, uSun: { value: this.sunWay }, uGrain: { value: store.noise } })
  }
  get ready() { return !!this.t.store.rocket }
  frame(m: Moment) {
    const { store, stage } = this.t, r = store.rocket; if (!r) return
    const { scene, camera } = this.near, t = m.get, up = lift(t), power = ease(-6.9, -4.2, t), flick = 0.93 + 0.07 * Math.sin(m.alive * 47) * Math.sin(m.alive * 31); stage.exposure = 0.95; stage.glowing = 1
    assemble(r, CLOSED); if (r.root.parent !== scene) scene.add(r.root); if (store.flame.mesh.parent !== r.root) r.root.add(store.flame.mesh)
    r.root.position.y = up; r.root.position.x = -Math.min(1.6, Math.max(0, t - 1.7) * 0.2)
    // Arms let go just before and at first motion, then swing clear.
    this.pad.arms.forEach((a, i) => { const go = [-12, -11, 0.2, 0.3, 0.5, 0.6, 0.8, 1, -20][i]; a.rotation.y = -ease(go, go + 4.4, t) * 1.9 })
    // Three views: under the engines, up at the frost, and from the side, where the fire shows between the two walls of smoke.
    const cut = m.at < 9.4 ? 0 : m.at < 14.6 ? 1 : 2, k = cut === 0 ? m.at / 9.4 : cut === 1 ? (m.at - 9.4) / 5.2 : (m.at - 14.6) / 9.4, n = m.narrow, shake = (cut === 0 ? 0.03 : cut === 1 ? 0.06 : 0) * power * (m.calm ? 0 : 1), jolt = vec(Math.sin(m.alive * 71) + Math.sin(m.alive * 43), Math.sin(m.alive * 83 + 1) + Math.sin(m.alive * 37), 0).multiplyScalar(shake)
    this.near.shift.set(n ? 0 : cut === 2 ? 0.06 : 0.2, n ? -0.06 : 0)
    if (cut === 0) { const e = ease(0, 1, k); this.near.aim(vec(mix(-20, -25, e), mix(-0.2, 2.2, e), mix(9.5, 13, e)).add(jolt), vec(0, mix(3.4, 6.4, e), 0), vec(0, 1, 0), n ? 50 : 50, m, 0.55) }
    else if (cut === 1) this.near.aim(vec(-24, 40, 14).add(jolt), vec(0, mix(41, 32, ease(0, 1, k)), 0), vec(0, 1, 0), n ? 50 : 56, m, 0.5)
    else { const y = up + 26; this.near.aim(vec(-560, 4, 120), vec(0, mix(y * 0.62 + 22, y * 0.72 + 6, k), n ? 0 : -18), vec(0, 1, 0), n ? 30 : 27, m, 0.5) }
    camera.near = cut === 2 ? 4 : 0.5; this.near.lens()
    const long = mix(15.5, 170, ease(4, 80, up)); store.flame.set(camera, m.alive, power * flick, Math.max(15.5, Math.min(long, up + 13 + long * ease(60, 160, up))), ease(3, 30, up))
    this.fire.position.set(0, up - 9, 0); this.fire.intensity = power * 900 * flick; this.near.light(this.sunWay, vec(0, cut === 0 ? 14 : cut === 1 ? 40 : up + 40, 0)); this.burst.look.uTime.value = t; this.burst.mesh.visible = t > -7 && t < 0
    const s = this.smoke.look; s.uTime.value = t; s.uFire.value.set(0, up * 0.55 - 13, 0, power * 3.4 * flick); const ice = (this.ice.material as T.ShaderMaterial).uniforms; ice.uTime.value = t; ice.uFire.value = power * 2; ice.uGrowth.value = cut === 2 ? 0 : cut === 1 ? 0.7 : 1; ((this.groundMesh.material as T.ShaderMaterial).uniforms.uFire as T.IUniform<number>).value = power * ease(120, 0, up)
    setLook(this.look, camera, this.near.shift); this.sky.draw(stage.gl); this.near.draw(stage)
  }
  leave() { const f = this.t.store.flame.mesh; f.removeFromParent() }
  dispose() { this.pad.dispose(); for (const s of [this.smoke, this.burst]) { s.mesh.geometry.dispose(); s.mesh.material.dispose() } this.ice.geometry.dispose(); (this.ice.material as T.Material).dispose(); this.sky.dispose(); this.groundMesh.geometry.dispose(); (this.groundMesh.material as T.Material).dispose() }
}

/** Scenes high above the Earth share the way they light the ship and draw the planet. */
abstract class SpaceAct implements Act {
  readonly near: Near
  constructor(protected t: Tools, reach = 34) { this.near = new Near(reach, t.store.light ? 1024 : 2048); this.near.camera.far = 6000; this.near.sun.intensity = 4.1 }
  protected get maps() { const { store, planets } = this.t, u = planets.uniforms; const day = store.picture(PICTURES.day), night = store.picture(PICTURES.night), clouds = store.cloudMap(); if (day && u.uDay.value !== day) planets.picture('uDay', day); if (night && u.uNight.value !== night) planets.picture('uNight', night); if (clouds && u.uClouds.value !== clouds) planets.picture('uClouds', clouds); return !!day && !!clouds }
  protected patch(name: 'florida' | 'canary' | null) { const { store, planets } = this.t, u = planets.uniforms, map = name ? store.patchMap(name) : null; u.uPatchOn.value = map ? 1 : 0; if (!name || !map) return !name; if (u.uPatch.value !== map) planets.picture('uPatch', map); u.uBox.value.set(name === 'florida' ? -85.2 : -22, 24, 1 / 10.25, 1 / 9); return true }
  get ready() { return !!this.t.store.rocket && this.maps }
  /** `eye` is where the scene's zero lies; the camera may stand some metres away from it. */
  protected space(m: Moment, eye: T.Vector3, up: T.Vector3, light = 1) {
    const { planets, bodies, stage, store } = this.t, n = this.near; setBodies(bodies, m.get, eye); n.light(bodies.sun, vec()); void up
    // Light thrown back by the sunlit Earth below.
    const down = bodies.earth.clone().normalize(), day = clamp(-down.dot(bodies.sun) * 0.9 + 0.25), size = clamp((6371 / bodies.earth.length()) ** 2); n.fill.position.copy(down).negate(); n.fill.color.setRGB(0.01, 0.012, 0.018); n.fill.groundColor.setRGB(0.55, 0.72, 1); n.fill.intensity = 1.9 * day * size * light + 0.05
    n.scene.environment = store.surroundings('space', [0.004, 0.005, 0.008], [0.03, 0.04, 0.06], [0.28, 0.36, 0.5]); n.scene.environmentIntensity = 0.12 + 0.8 * day * size; n.scene.environmentRotation.setFromQuaternion(new T.Quaternion().setFromUnitVectors(vec(0, 1, 0), down.clone().negate()))
    planets.uniforms.uGround.value = 0; planets.uniforms.uCorona.value = 0; stage.exposure = 0.95; stage.glowing = 1; planets.starlight = 0
  }
  protected sky() { const { planets, bodies, stage } = this.t; planets.draw(stage.gl, this.near.camera, this.near.shift, bodies) }
  abstract frame(m: Moment): void
  dispose() { this.near.scene.clear() }
}
const seat = (r: Rocket, scene: T.Scene) => { if (r.root.parent !== scene) scene.add(r.root) }

export class StageAct extends SpaceAct {
  private jets = [0, 1, 2, 3, 4].map(() => thinFlame([0.5, 0.66, 1], 0.95, 26, 6, 0.85))
  private tower = thinFlame([1, 0.62, 0.3], 0.2, 14, 3, 5)
  private group = new T.Group()
  private smoke: Smoke
  private bits: T.InstancedMesh
  constructor(t: Tools) {
    super(t, 56); this.jets.forEach((j, i) => { const a = (i * 90 + 45) * RAD, r = i ? 2.67 : 0; j.position.set(Math.cos(a) * r, joints.s2 - 3.4, Math.sin(a) * r); this.group.add(j) }); this.near.scene.add(this.group, this.tower); this.near.camera.far = 9000
    const roll = dice(8), list: Puff[] = Array.from({ length: 70 }, (_, i) => { const a = (Math.floor(roll() * 4) * 90 + 45 + (roll() - 0.5) * 24) * RAD; return { birth: 162.1 + (i / 70) * 0.75, life: 2.4, from: [Math.cos(a) * 5.6, 9 + roll() * 4, Math.sin(a) * 5.6], push: [Math.cos(a) * 34, 60 + roll() * 60, Math.sin(a) * 34], drag: 1.3, rise: 0, size: 1.6, grow: 8, thick: 0.4 } as Puff })
    this.smoke = new Smoke(list, t.store.puffs.texture, [0.95, 0.93, 0.9]); this.near.scene.add(this.smoke.mesh)
    this.bits = new T.InstancedMesh(new T.TetrahedronGeometry(0.16, 0), new T.MeshStandardMaterial({ color: 0xf2f6fa, roughness: 0.6 }), 240); this.bits.frustumCulled = false; this.near.scene.add(this.bits)
  }
  get ready() { return super.ready && this.patch('florida') }
  frame(m: Moment) {
    const { store, planets } = this.t, r = store.rocket; if (!r) return
    this.patch('florida'); const t = m.get, second = m.at >= 9.5, e = t - 162.3, p = this.track(t), climb = 19 * RAD, ahead = p.east.clone().multiplyScalar(Math.sin(75.4 * RAD)).addScaledVector(p.north, Math.cos(75.4 * RAD)), nose = ahead.clone().multiplyScalar(Math.cos(climb)).addScaledVector(p.up, Math.sin(climb)).normalize(), side = ahead.clone().cross(p.up)
    this.space(m, p.at, p.up); assemble(r, second && t > 197.9 + 1.6 ? CLOSED.filter(x => x !== 's1' && x !== 'les') : second ? CLOSED.filter(x => x !== 's1') : CLOSED); seat(r, this.near.scene); pose(r.root, nose, p.up); const middle = joints.s2; r.root.position.copy(nose).multiplyScalar(-middle)
    const gone = e > 0 ? 1.6 * e + 5.2 * e * e : 0; r.parts.s1.position.y = -gone; r.parts.s1.rotation.set(0.012 * Math.max(0, e) ** 1.5, 0, 0.018 * Math.max(0, e) ** 1.5)
    const f = t - 192.3, ring = f > 0 ? 1.2 * f + 4.6 * f * f : 0; r.parts.ring.position.y = joints.ring - ring; r.parts.ring.rotation.set(0.02 * Math.max(0, f), 0, 0.03 * Math.max(0, f))
    const k = t - 197.9, away = k > 0 ? 2 * k + 45 * k * k : 0; r.parts.les.position.y = joints.les + away; this.tower.visible = second && k > -0.05 && k < 2; (this.tower.material as T.ShaderMaterial).uniforms.uPower.value = 1
    this.tower.quaternion.copy(r.root.quaternion); this.tower.position.copy(r.root.position).addScaledVector(nose, joints.les + 2.4 + away)
    const burn = ease(164, 166.4, t); this.group.position.copy(r.root.position); this.group.quaternion.copy(r.root.quaternion); for (const j of this.jets) { const u = (j.material as T.ShaderMaterial).uniforms; u.uPower.value = burn; u.uTime.value = m.alive }
    this.smoke.mesh.visible = !second && e < 3.4; this.smoke.mesh.position.copy(r.root.position); this.smoke.mesh.quaternion.copy(r.root.quaternion); this.smoke.look.uTime.value = t; this.smoke.look.uSun.value.copy(this.t.bodies.sun); this.smoke.look.uSunlight.value.set(1.6, 1.55, 1.45); this.smoke.look.uSky.value.set(0.1, 0.15, 0.24)
    // Flakes of frost and foil drift away with the parts.
    const roll = dice(77), base = new T.Matrix4().compose(r.root.position, r.root.quaternion, vec(1, 1, 1)), spin = new T.Matrix4(), since = second ? f : e; this.bits.visible = since > 0; for (let i = 0; i < 240; i++) { const a = roll() * 6.28, s = 0.4 + roll() * 1.9, y = (second ? joints.ring + roll() * 5 : joints.ring - roll() * 2) - (2 + roll() * 7) * since * since * 0.75; spin.compose(vec(Math.cos(a) * (5.1 + s * since * 3), y, Math.sin(a) * (5.1 + s * since * 3)), new T.Quaternion().setFromEuler(new T.Euler(a * 3 + since * s * 6, since * 4 * s, a)), vec(1, 1, 1).multiplyScalar(0.4 + roll() * 1.4)); this.bits.setMatrixAt(i, base.clone().multiply(spin)) } this.bits.instanceMatrix.needsUpdate = true
    const n = m.narrow, u = second ? (m.at - 9.5) / 9.5 : m.at / 9.5, east = nose, eye = vec(), look = vec()
    if (!second) { eye.copy(east).multiplyScalar(mix(26, 20, u)).addScaledVector(side, mix(-21, -25, u)).addScaledVector(p.up, mix(15, 19, u)); look.copy(east).multiplyScalar(mix(-9, -34, ease(0.3, 1, u))) }
    else { eye.copy(east).multiplyScalar(mix(-31, -36, u)).addScaledVector(side, mix(15, 19, u)).addScaledVector(p.up, mix(9, 5.5, u)); look.copy(east).multiplyScalar(mix(6, 15, u)) }
    this.near.shift.set(n ? 0 : 0.14, n ? -0.04 : 0); this.near.aim(eye, look, p.up, second ? 50 : 54, m); planets.starlight = 0; this.sky(); this.near.draw(this.t.stage)
  }
  /** Where the rocket was during these seconds. */
  private track(t: number): Spot { return overEarth(t, 28.7 + (t - 162) * 0.0062, -79.68 + (t - 162) * 0.0275, read([[135, 43.9], [161.6, 66.1], [192, 91], [200, 96]], t)) }
  dispose() { super.dispose(); for (const j of [...this.jets, this.tower]) { j.geometry.dispose(); (j.material as T.Material).dispose() } this.smoke.mesh.geometry.dispose(); this.smoke.mesh.material.dispose(); this.bits.geometry.dispose(); (this.bits.material as T.Material).dispose() }
}

/** The parking orbit: tilted 32.5 degrees, 88 minutes a turn, at its most northern point when the engine stopped. */
export function parking(get: number) { const u = (90 + (get - 699) * (360 / (88.2 * 60))) * RAD, tilt = 32.52 * RAD, lat = Math.asin(Math.sin(tilt) * Math.sin(u)) / RAD, lon = -53.4 - 90 + Math.atan2(Math.cos(tilt) * Math.sin(u), Math.cos(u)) / RAD - ((get - 699) * 15.041) / 3600; return { lat, lon } }
const STACK: PartId[] = ['s3', 'unit', 'shroud', 'lm', 'sm', 'cm']

const SHUT = STACK.filter(x => x !== 'lm')

export class OrbitAct extends SpaceAct {
  get ready() { return super.ready && this.patch('canary') }
  frame(m: Moment) {
    const { store } = this.t, r = store.rocket; if (!r) return
    this.patch('canary'); const now = parking(m.get), next = parking(m.get + 5), p = overEarth(m.get, now.lat, now.lon, 186), q = overEarth(m.get, next.lat, next.lon, 186), ahead = q.at.clone().sub(p.at).normalize(), side = ahead.clone().cross(p.up).normalize()
    this.space(m, p.at, p.up); assemble(r, SHUT); seat(r, this.near.scene); pose(r.root, ahead, side); r.root.position.copy(ahead).multiplyScalar(-(joints.s3 + 15))
    const u = m.at / 15, n = m.narrow; this.near.shift.set(n ? 0 : 0.16, n ? 0.02 : 0.02)
    this.near.aim(ahead.clone().multiplyScalar(mix(-38, -27, u)).addScaledVector(side, mix(-17, -30, u)).addScaledVector(p.up, mix(19, 14, u)), ahead.clone().multiplyScalar(5).addScaledVector(p.up, -3), p.up, 46, m); this.sky(); this.near.draw(this.t.stage)
  }
}

export class BurnAct extends SpaceAct {
  private jet = thinFlame([0.46, 0.62, 1], 0.95, 34, 7, 1.6)
  constructor(t: Tools) { super(t, 34); this.near.scene.add(this.jet) }
  frame(m: Moment) {
    const { store, planets } = this.t, r = store.rocket; if (!r) return
    this.patch(null); const n = m.narrow, u = m.at < 12 ? m.at / 12 : (m.at - 12) / 12; seat(r, this.near.scene)
    if (m.at < 12) {
      // From night into sunrise over the Pacific.
      const at = (t: number) => { const f = [[h(2, 44, 16), 5.04, 172.55, 196], [h(2, 47, 10), 7.2, 183.3, 226], [h(2, 50, 3), 9.52, 194.39, 321], [h(2, 50, 13), 9.98, 195.16, 334], [h(2, 51), 12.1, 199, 420]]; return overEarth(t, glide(f, t, 1), glide(f, t, 2), glide(f, t, 3)) }
      const p = at(m.get), ahead = at(m.get + 4).at.sub(p.at).normalize(), side = ahead.clone().cross(p.up).normalize(); this.space(m, p.at, p.up); const lit = sunlit(p.at, this.t.bodies.sun); this.near.sun.intensity = 4.1 * lit; this.near.sun.color.setRGB(1, mix(0.45, 0.96, lit), mix(0.2, 0.9, lit)); this.near.fill.intensity += 0.12
      assemble(r, SHUT); pose(r.root, ahead, side); r.root.position.copy(ahead).multiplyScalar(-(joints.s3 + 12)); this.jet.visible = true; this.jet.quaternion.copy(r.root.quaternion); this.jet.position.copy(ahead).multiplyScalar(-15.6); const j = (this.jet.material as T.ShaderMaterial).uniforms; j.uPower.value = m.get < h(2, 50, 3) ? 1 : 0; j.uTime.value = m.alive
      this.near.shift.set(n ? 0 : 0.15, n ? -0.02 : -0.05); this.near.aim(ahead.clone().multiplyScalar(mix(-46, -40, u)).addScaledVector(side, mix(13, 19, u)).addScaledVector(p.up, mix(7, 10, u)), ahead.clone().multiplyScalar(2), p.up, 48, m); planets.starlight = 0.5 * (1 - lit); planets.uniforms.uNightGain.value = 1.3
    } else {
      // Turning round to fetch the lunar module.
      const p = shipAt(m.get), out = p.clone().normalize(), ahead = shipAt(m.get + 30).sub(p).normalize(), sun = sunAt(m.get), side = ahead.clone().cross(out).normalize(); this.space(m, p, out); this.near.sun.intensity = 4.1; this.near.sun.color.set(0xfff6ea); this.jet.visible = false; assemble(r, STACK)
      const nose = side.clone().multiplyScalar(0.72).addScaledVector(out, 0.55).addScaledVector(sun, 0.2).normalize(), face = sun.clone(); pose(r.root, nose, face); r.root.position.copy(nose).multiplyScalar(-(joints.shroud + 8))
      const s = m.at - 12, open = ease(0.7, 3.4, s), off = glide([[0.7, 0], [3.6, 9], [5.2, 13.5], [8, 13.5], [12, 0.0]], s), turn = ease(3.4, 7.8, s) * Math.PI
      r.petals.forEach((q, i) => { const a = (i + 0.5) * 90 * RAD, d = open * 5 + Math.max(0, s - 1.4) * 6; q.rotation.set(open * 1.25 + s * 0.12, a, 0, 'YXZ'); q.position.set(Math.sin(a) * (3 + d * 0.9), 1.9 + d * 0.42, Math.cos(a) * (3 + d * 0.9)); q.visible = s < 9 })
      // The nose of the command module ends on the hatch in the roof of the lunar module.
      const cs = [r.parts.sm, r.parts.cm], middle = joints.sm + 3.4 + off, back = joints.shroud + 0.5 + 7.05 + (joints.cm + 3.12 - (joints.sm + 3.4)), y = mix(middle, back + off * 0.98, ease(3.4, 7.8, s)); for (const c of cs) { const own = (c === r.parts.sm ? joints.sm : joints.cm) - (joints.sm + 3.4); c.position.set(0, y + own * Math.cos(turn), own * Math.sin(turn)); c.rotation.set(turn, 0, 0) }
      const eye = nose.clone().multiplyScalar(mix(15, 17, u)).addScaledVector(face, 26).addScaledVector(out, 17).addScaledVector(side, mix(-12, -5, u)); this.near.shift.set(n ? 0 : 0.17, n ? -0.03 : 0); this.near.aim(eye, nose.clone().multiplyScalar(4.5), nose, 46, m); planets.starlight = 0
    }
    this.sky(); this.near.draw(this.t.stage)
  }
  dispose() { super.dispose(); this.jet.geometry.dispose(); (this.jet.material as T.Material).dispose() }
}
/** 0 in the shadow of the Earth, 1 in full sunlight, reddened between by the air. */
export function sunlit(at: T.Vector3, sun: T.Vector3) { const b = at.dot(sun); if (b > 0) return 1; const miss = Math.sqrt(Math.max(0, at.lengthSq() - b * b)); return clamp((miss - 6374) / 45) }

export class CoastAct extends SpaceAct {
  frame(m: Moment) {
    const { store, planets } = this.t, r = store.rocket; if (!r) return
    this.patch(null); const p = shipAt(m.get), out = p.clone().normalize(), sun = sunAt(m.get); this.space(m, p, out); assemble(r, ['lm', 'sm', 'cm']); seat(r, this.near.scene); joined(r)
    // Broadside to the Sun, turning slowly so no side gets too hot.
    const north = vec(0, 0, 1), axis = sun.clone().cross(out).normalize(); if (axis.z < 0) axis.negate(); const roll = m.at * 0.22 + 0.6, face = sun.clone().applyAxisAngle(axis, roll); pose(r.root, axis, face); r.root.position.copy(axis).multiplyScalar(-MID)
    const side = out.clone().cross(axis).normalize(), n = m.narrow, u = m.at / 17; this.near.shift.set(n ? 0 : 0.22, n ? -0.02 : 0)
    // Looking home past the ship.
    this.near.aim(out.clone().multiplyScalar(26).addScaledVector(side, mix(n ? 5 : 9, n ? 3 : 7, u)).addScaledVector(axis, mix(-2, 3, u)), side.clone().multiplyScalar(n ? 1.5 : 3.4).addScaledVector(axis, n ? 3 : 0.6), north, 34, m); planets.starlight = 0.16; this.sky(); this.near.draw(this.t.stage)
  }
}
/** The two ships nose to nose, as they flew to the Moon. Zero is at the first stage's foot; the middle of the pair is at MID. */
export const MID = 104
export function joined(r: Rocket) { const y = MID - 0.2; r.parts.lm.position.set(0, y - 7.05, 0); r.parts.cm.position.set(0, y + 3.12, 0); r.parts.cm.rotation.set(Math.PI, 0, 0); r.parts.sm.position.set(0, y + 3.12 + (joints.cm - joints.sm), 0); r.parts.sm.rotation.set(Math.PI, 0, 0) }
