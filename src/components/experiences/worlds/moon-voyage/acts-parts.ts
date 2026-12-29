/** The rocket on the floor of a dark hall, taken apart from the bottom up. What is dropped stays standing behind. */
import * as T from 'three'
import { Near, upright, type Act, type Moment, type Tools } from './act'
import { Kit, type Look } from './kit'
import { clamp, ease, mix, RAD, vec } from './math'
import { lookGlsl, lookUniforms, setLook } from './planets'
import { joints, type PartId, type Rocket } from './rocket'
import { Fill } from './stage'

export const pieces = ['s1', 's2', 's3', 'lm', 'sm', 'cm'] as const
export type PieceId = (typeof pieces)[number]
const belongs: Record<PieceId, readonly PartId[]> = { s1: ['s1', 'ring'], s2: ['s2', 'cone'], s3: ['s3', 'unit', 'shroud'], lm: ['lm'], sm: ['sm'], cm: ['cm'] }
/** Stops along the slider: the whole rocket, then one piece after another at the bottom. */
export const STOPS = pieces.length
/** Slider place (0 to 1) to a stop with a fraction; it rests a while at every stop. */
export function stopAt(strip: number) { const x = clamp(strip) * STOPS, i = Math.min(STOPS - 1, Math.floor(x)); return i + ease(0.4, 1, x - i) }

/** How far each engine or shield hangs below its piece's joint. */
const hang: Record<PieceId, number> = { s1: 0, s2: 3.35, s3: 3.55, lm: 0, sm: 2.88, cm: 0.3 }
const foot: Record<PieceId, number> = { s1: 0, s2: joints.s2, s3: joints.s3, lm: joints.shroud + 0.5, sm: joints.sm, cm: joints.cm }
/** Where the dropped pieces stand, in metres. */
const parked: Record<PieceId, readonly [number, number]> = { s1: [-25, -58], s2: [-3, -52], s3: [7, -44], lm: [6, -13], sm: [-6.2, -11], cm: [0, 0] }
type Pose = { x: number; y: number; z: number; flip: number }
/** Where a piece is at a whole-numbered stop. On a phone the words stand above the ship, where the tall stages would reach into them: only the one just dropped stays, older ones have moved out of the picture. */
function poseAt(id: PieceId, stop: number, phone: boolean): Pose {
  const j = pieces.indexOf(id), low = Math.max(0, stop - 1)
  if (j < low) { const [x, z] = parked[id]; return { x: x + (phone && j < low - 1 ? (x < 0 ? -150 : 150) : 0), y: hang[id], z, flip: 0 } }
  // The lunar module stands on its own legs; the ship sits head down on its roof, as they flew.
  if (low === 3 && id !== 'lm') { const roof = 7.05; return { x: 0, y: roof + 3.12 + (id === 'sm' ? joints.cm - joints.sm : 0), z: 0, flip: 1 } }
  const base = pieces[low]; return { x: 0, y: foot[id] - foot[base] + hang[base], z: 0, flip: 0 }
}
/** Height of what is still standing at each stop, and how far the eye must see. */
const tall = [110, 110, 66, 41, 18.4, 11, 3.9]
/** Height of the picture in metres at each stop. */
const seen = { desk: [147, 70, 104, 65, 30, 18.5, 14], phone: [322, 310, 201, 125, 68, 35, 22] }

/** A person 1.8 m tall in a white suit, for size. */
function person() {
  const k = new Kit(), suit: Look = [0.72, 0.72, 0.7, 0, 0.8, 0], dark: Look = [0.05, 0.05, 0.055, 0, 0.6, 0], visor: Look = [0.9, 0.55, 0.15, 1, 0.2, 0]
  const ball = (look: Look, r: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) => k.add(look, new T.SphereGeometry(r, 18, 14), new T.Matrix4().makeTranslation(x, y, z).scale(vec(sx, sy, sz))), grey: Look = [0.3, 0.32, 0.36, 0, 0.7, 0]
  const limb = (a: T.Vector3, b: T.Vector3, r: number) => { k.rod(suit, a, b, r, 14); ball(suit, r * 1.02, b.x, b.y, b.z) }
  for (const s of [-1, 1]) {
    const hip = vec(s * 0.12, 0.92, 0), knee = vec(s * 0.15, 0.5, 0.05), heel = vec(s * 0.16, 0.16, 0), arm = vec(s * 0.27, 1.38, 0), elbow = vec(s * 0.38, 1.12, 0.03), hand = vec(s * 0.33, 0.93, 0.2)
    limb(hip, knee, 0.125); limb(knee, heel, 0.108); ball(suit, 0.12, arm.x, arm.y, arm.z); limb(arm, elbow, 0.092); limb(elbow, hand, 0.078); ball(grey, 0.085, hand.x, hand.y - 0.02, hand.z + 0.05); ball(grey, 0.13, s * 0.16, 0.07, 0.05, 0.85, 0.55, 1.35)
  }
  k.turned(suit, [[0.001, 0.8], [0.2, 0.83], [0.245, 0.95], [0.235, 1.1], [0.265, 1.3], [0.23, 1.44], [0.14, 1.51], [0.12, 1.53]], 24); k.box(suit, 0.46, 0.66, 0.24, 0, 1.24, -0.31); k.box(grey, 0.24, 0.16, 0.1, 0, 1.2, 0.27); k.turned(dark, [[0.15, 1.5], [0.165, 1.52], [0.15, 1.54]], 20)
  ball(suit, 0.17, 0, 1.655, -0.01); ball(visor, 0.152, 0, 1.655, 0.045); return k
}

export class PartsAct implements Act {
  readonly near: Near
  private floor: T.Mesh<T.CircleGeometry, T.ShaderMaterial>
  private back: Fill
  private look = lookUniforms()
  private people: T.Mesh[] = []
  private rim = new T.DirectionalLight(0x8fb6ff, 1.5)
  /** Stop with a fraction, set by the page. */
  stop = 0
  constructor(private t: Tools) {
    const { store } = t; this.near = new Near(60, store.light ? 1024 : 2048); const { scene } = this.near
    this.floor = new T.Mesh(new T.CircleGeometry(420, 72), new T.ShaderMaterial({ ...{ lights: true }, uniforms: T.UniformsUtils.merge([T.UniformsLib.lights, { uPool: { value: new T.Vector2(0, 40) } }]),
      vertexShader: '#include <common>\n#include <shadowmap_pars_vertex>\nvarying vec2 vAt; void main() { vAt = position.xy * vec2(1., -1.); vec3 transformedNormal = normalMatrix * vec3(0., 0., 1.); vec4 worldPosition = modelMatrix * vec4(position, 1.); gl_Position = projectionMatrix * viewMatrix * worldPosition;\n#include <shadowmap_vertex>\n}',
      fragmentShader: '#include <common>\n#include <packing>\n#include <lights_pars_begin>\n#include <shadowmap_pars_fragment>\n#include <shadowmask_pars_fragment>\nuniform vec2 uPool; varying vec2 vAt; void main() { float r = length(vAt) / uPool.y, k = exp(-r * r * .55); vec2 g = abs(fract(vAt / 10. - .5) - .5) / fwidth(vAt / 10.); float line = 1. - min(min(g.x, g.y), 1.); vec3 c = mix(vec3(.0055, .008, .013), vec3(.105, .12, .145), k) + vec3(.035, .045, .06) * line * k; c *= mix(.22, 1., getShadowMask()); gl_FragColor = vec4(mix(vec3(.033, .054, .094), c, exp(-r * r * .16)), 1.); }' }))
    this.floor.rotation.x = -Math.PI / 2; this.floor.receiveShadow = true; scene.add(this.floor)
    this.back = new Fill(`precision highp float; varying vec2 vUv; ${lookGlsl} void main() { vec3 d = rayAt(vUv); float y = max(d.y, 0.); vec3 c = mix(vec3(.013, .02, .034), vec3(.0035, .005, .009), smoothstep(0., .55, y)); c += vec3(.02, .034, .06) * exp(-y * 7.); gl_FragColor = vec4(c, 1.); }`, { ...this.look })
    for (let i = 0; i < 3; i++) { const m = person().mesh(store.ship); m.castShadow = m.receiveShadow = true; m.rotation.y = [0.5, -0.2, -0.7][i]; scene.add(m); this.people.push(m) }
    this.near.sun.color.set(0xfff1de); this.near.sun.intensity = 3.4; this.near.fill.color.set(0x7e9cc8); this.near.fill.groundColor.set(0x2a2f38); this.near.fill.intensity = 0.5; this.rim.position.set(-60, 50, -90); scene.add(this.rim)
    scene.environment = store.surroundings('hall', [0.22, 0.26, 0.32], [0.1, 0.12, 0.15], [0.05, 0.055, 0.065]); scene.environmentIntensity = 0.9
  }
  get ready() { return !!this.t.store.openRocket }
  /** Puts every part in its place for this stop. */
  private arrange(r: Rocket, s: number, phone: boolean) {
    const i = Math.min(STOPS - 1, Math.floor(s)), k = s - i, lift = Math.sin(Math.PI * clamp(k)) ** 2; r.root.position.set(0, 0, 0); r.root.quaternion.identity(); r.legs(s > 3.4)
    const turn = Math.PI / 2 + 0.32
    for (const [j, id] of pieces.entries()) {
      const a = poseAt(id, i, phone), b = poseAt(id, i + 1, phone), leaving = j === i - 1 && i > 0, way = leaving ? ease(0.18, 0.95, k) : ease(0.3, 1, k), up = leaving || j < i - 1 ? 0 : lift * (i ? Math.min(9, tall[i] * 0.12) : 0)
      const x = mix(a.x, b.x, way), y = mix(a.y, b.y, leaving ? ease(0, 0.3, k) : ease(0.55, 1, k)) + up, z = mix(a.z, b.z, way), flip = mix(a.flip, b.flip, ease(0.15, 0.85, k)) * Math.PI
      // A turn of the camera must not bring earlier stages back behind the text.
      const visible = !phone || j >= Math.floor(s) - 2
      for (const part of belongs[id]) { const p = r.parts[part], own = joints2(part) - foot[id]; p.visible = visible; p.position.set(x, y + own * Math.cos(flip), z + own * Math.sin(flip)); p.rotation.set(flip, turn, 0) }
    }
    // The escape tower goes first, on its way up.
    const les = r.parts.les, gone = ease(0, 1, clamp(s - 1)); les.visible = s < 1.98; les.position.set(gone * 26, joints.les + gone * gone * 90, 0); les.rotation.set(0, turn, -gone * 0.5)
  }
  frame(m: Moment) {
    const { store, stage } = this.t, r = store.openRocket; if (!r) return
    const { scene } = this.near, s = this.stop, i = Math.min(STOPS - 1, Math.floor(s)), k = s - i, n = m.narrow, along = (list: readonly number[], how: number) => Math.exp(mix(Math.log(list[i]), Math.log(list[i + 1]), how)), high = along(tall, ease(0.1, 1, k)); if (r.root.parent !== scene) scene.add(r.root); this.arrange(r, s, n)
    stage.exposure = 1; stage.glowing = 0.8
    // How many metres the picture is high at each stop; the floor lies just above the slider.
    const last = ease(5.1, 6, s), fov = 26, metres = along(n ? seen.phone : seen.desk, ease(0.05, 1, k)), dist = (metres * 0.5) / Math.tan(((n ? upright(fov, m.aspect) : fov) * RAD) / 2), side = Math.min(0.26, 0.12 + 0.14 * s), look = vec(0, metres * (n ? 0.24 : 0.29), 0)
    this.near.shift.set(n ? mix(0.04, -0.055, last) : mix(0.5, 0.22, ease(0, 1, s)), 0); this.near.aim(vec(Math.sin(side) * dist, mix(metres * 0.2 + 1.2, 2.1, last), Math.cos(side) * dist), look, vec(0, 1, 0), fov, m)
    const c = this.near.camera; if (c.position.y < 0.5) { c.position.y = 0.5; c.lookAt(look) } c.near = clamp(high * 0.05, 0.2, 4); c.far = 1400; this.near.lens()
    const reach = Math.max(12, high * 0.62) + last * 26, box = this.near.sun.shadow.camera; if (Math.abs(box.right - reach) > reach * 0.02) { box.left = box.bottom = -reach; box.right = box.top = reach; box.far = 700; box.updateProjectionMatrix() }
    const way = vec(0.62, 0.62, 0.56).normalize(); this.near.sun.target.position.set(0, high * 0.45, 0); this.near.sun.position.copy(this.near.sun.target.position).addScaledVector(way, 260); this.near.sun.target.updateMatrixWorld()
    const wideAt = [7, 7.6, 7, 5, 5.8, 3.6, 3.2], beside = mix(wideAt[i], wideAt[i + 1], k); this.people.forEach((p, j) => p.position.set(beside + j * 0.95 - (n ? last * (0.4 + j * 0.13) : 0), 0, 1.2 - j * 0.35))
    this.floor.material.uniforms.uPool.value.set(0, Math.max(20, high * 1.05))
    setLook(this.look, c, this.near.shift); this.back.draw(stage.gl); this.near.draw(stage)
  }
  leave() {}
  dispose() { this.floor.geometry.dispose(); this.floor.material.dispose(); this.back.dispose(); for (const p of this.people) p.geometry.dispose() }
}
const joints2 = (id: PartId) => id === 'lm' ? joints.shroud + 0.5 : joints[id]
