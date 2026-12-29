/**
 * Four generators of one grid on one floor: 80, 48, 20 and 12 magnets, so they turn at 75, 125, 300 and 500 rpm, and in
 * every one a hundred magnets go by each second. Under a lamp that flashes 50 times a second they all seem to stand
 * still. When a power station drops out they slip back together, by as much as the model in model.ts says, in real time.
 * The big one is the machine at the Three Gorges; the others are the same machine made smaller, to show the idea.
 */
import * as T from 'three'
import { FINISH, HASH, type Place, type Size } from './load'
import { type Beat as Moment, beatAt, clockLate, loseMachines, MAINS_HZ, TAU } from './model'
import { Blur, draw, type Plant } from './Plant'

const FLOOR = 3.2
/** Magnets, size against the big one, where it stands. */
const WHEELS = [{ poles: 80, size: 1, x: 0, y: 0 }, { poles: 48, size: .70, x: 20.2, y: -10.6 }, { poles: 20, size: .37, x: 5.4, y: -18.0 }, { poles: 12, size: .27, x: -6.4, y: -15.8 }] as const
export const LOST = 3000
export type BeatNow = { hz: number; late: number; extra: number; t: number; strobe: boolean; tripped: boolean }

const floorPaint = `varying vec3 vAt; uniform vec3 uEye; uniform sampler2D uHall; uniform vec4 uPits[4]; ${FINISH}${HASH}
vec3 bright(vec3 c) { c *= c; return c / max(1. - c, .004); }
float line(float x, float wide) { float f = fwidth(x), d = abs(fract(x - .5) - .5); return smoothstep(wide + f, wide, d) * clamp(.35 / max(f, 1e-4), 0., 1.); }
void main() {
  vec3 v = normalize(vAt - uEye), n = vec3(0., 0., 1.), base = vec3(.20, .245, .235); float ring = 0., dark = 1.;
  for (int i = 0; i < 4; i++) { float e = length(vAt.xy - uPits[i].xy) - uPits[i].z; if (e < 0.) discard; ring = max(ring, smoothstep(.10, .07, abs(e - .32))); dark *= 1. - .35 * exp(-e * 1.6); }
  float tile = max(line(vAt.x / 2.4, .004), line(vAt.y / 2.4, .004)); base *= (1. - .4 * tile) * (.90 + .2 * cloud(vAt.xy * .7)); base = mix(base, vec3(.75, .42, .03), ring);
  float far = length(vAt.xy - vec2(5., -7.)); vec3 light = mix(vec3(1.15, .92, .72), vec3(.42, .46, .62), smoothstep(4., 44., far)) * dark * (.80 + .28 * cloud(vAt.xy * .09));
  float rough = .22 + .14 * cloud(vAt.xy * 2.); vec3 r = reflect(v, n), around = bright(textureLod(uHall, vec2(.5 + atan(r.x, r.y) / ${TAU}, .5 + asin(clamp(r.z, -1., 1.)) / ${Math.PI}), rough * 7.).rgb);
  vec3 c = base * light + around * (.04 + .9 * pow(1. - abs(dot(n, v)), 5.)) * dark; c *= smoothstep(64., 26., far) * .92 + .08; gl_FragColor = vec4(finish(c * 1.12, gl_FragCoord.xy), 1.);
}`
const pitPaint = `varying vec3 vAt; uniform vec3 uEye; ${FINISH}${HASH}
void main() { float deep = (${FLOOR.toFixed(1)} - vAt.z); vec3 c = vec3(.40, .385, .36) * (.8 + .3 * cloud(vec2(atan(vAt.y, vAt.x) * 14., vAt.z))) * mix(vec3(.95, .78, .62), vec3(.05, .055, .07), smoothstep(0., 4.2, deep)); gl_FragColor = vec4(finish(c, gl_FragCoord.xy), 1.); }`
const plain = 'varying vec3 vAt; void main() { vAt = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.); }'

export class Beat implements Place {
  readonly camera = new T.PerspectiveCamera(40, 1, 1, 300); strobe = false
  readonly now: BeatNow = { hz: MAINS_HZ, late: 0, extra: 0, t: -1, strobe: false, tripped: false }
  /** Frequency over the first minute, for the little graph. */
  readonly run: readonly Moment[] = loseMachines(LOST, 91)
  private scene = new T.Scene(); private built = false; private junk: { dispose(): void }[] = []; private turning: { material: T.ShaderMaterial; wheel: number }[] = []; private blur = new Blur(); private angles = [0, 0, 0, 0]; private spread = 1; private sink = 0; private t = -1; private look = new T.Vector2(); private lean = new T.Vector2(); private aim = { yaw: 0, lift: 0, near: 1 }; private at = { yaw: 0, lift: 0, near: 1 }
  constructor(private readonly plant: Plant) {}
  private own<G extends { dispose(): void }>(g: G) { this.junk.push(g); return g }
  private build() {
    this.built = true; const shared = { ...this.plant.shared, uPhase: { value: 0 }, uPits: { value: WHEELS.map(w => new T.Vector4(w.x, w.y, 12.2 * w.size, 0)) } }, get = (n: string) => this.plant.pieces.get(n)!
    WHEELS.forEach((w, i) => {
      // Fewer magnets are wider ones, so the wheel that carries them is smaller.
      const spot = new T.Vector4(w.x, w.y, FLOOR - FLOOR * w.size, w.size), g = 80 / w.poles, reach = w.poles === 80 ? 1 : (9.37 - .345 * g) / 9.0, turned = new T.Vector3(1, 0, reach), arms = w.poles > 40 ? 16 : w.poles > 16 ? 10 : 8
      const add = (name: string, o: Parameters<typeof draw>[2], turns: boolean) => { const m = draw(get(name), shared, { spot, ...o }); this.own(m.geometry); this.own(m.material); this.scene.add(m); if (turns) this.turning.push({ material: m.material, wheel: i }) }
      add('pole', { count: w.poles, kind: 1, grow: new T.Vector3(g, 9.37, 1) }, true); add('rim', { grow: turned }, true); add('arm', { count: arms, grow: turned }, true); add('hub', { grow: turned }, true)
      add('crown', { count: 60, kind: 1, whole: true }, false); if (i === 0) add('hoops', { count: 2, kind: 1, whole: true }, false); add('frame', { count: 20, kind: 1, whole: true }, false)
      const wall = new T.Mesh(this.own(new T.CylinderGeometry(12.2 * w.size, 12.2 * w.size, 5.5 * w.size, 96, 6, true).rotateX(Math.PI / 2)), this.own(new T.ShaderMaterial({ vertexShader: plain, fragmentShader: pitPaint, uniforms: shared, side: T.BackSide, toneMapped: false }))); wall.position.set(w.x, w.y, FLOOR - 2.75 * w.size); this.scene.add(wall)
      const walk = new T.Mesh(this.own(new T.RingGeometry(9.45 * w.size, 12.2 * w.size, 96, 1)), this.own(new T.ShaderMaterial({ vertexShader: plain, fragmentShader: `varying vec3 vAt; ${FINISH} void main() { gl_FragColor = vec4(finish(vec3(.060, .058, .056), gl_FragCoord.xy), 1.); }`, toneMapped: false }))); walk.position.set(w.x, w.y, FLOOR - (FLOOR - 1.7) * w.size); this.scene.add(walk)
      for (const r of [12.42]) for (const z of [1.08, .55]) { const bar = new T.Mesh(this.own(new T.TorusGeometry(r * w.size, .028, 6, 120)), this.rail(shared)); bar.position.set(w.x, w.y, FLOOR + z); this.scene.add(bar) }
      const posts = Math.round(40 * w.size), rod = this.own(new T.CylinderGeometry(.024, .024, 1.08, 6).rotateX(Math.PI / 2)), all = new T.InstancedMesh(rod, this.rail(shared, true), posts), m4 = new T.Matrix4(); for (let k = 0; k < posts; k++) all.setMatrixAt(k, m4.makeTranslation(w.x + 12.42 * w.size * Math.cos(TAU * k / posts), w.y + 12.42 * w.size * Math.sin(TAU * k / posts), FLOOR + .54)); all.frustumCulled = false; this.scene.add(all)
    })
    const floor = new T.Mesh(this.own(new T.PlaneGeometry(150, 110).translate(0, -31, FLOOR + .01)), this.own(new T.ShaderMaterial({ vertexShader: plain, fragmentShader: floorPaint, uniforms: shared, toneMapped: false }))); this.scene.add(floor)
    const far = draw(get('far'), shared); this.own(far.geometry); this.own(far.material); this.scene.add(far)
    for (const [name, x, y, turn] of [['lean', 10.4, -8.6, 2.3], ['stand', 11.6, -5.6, 1.9], ['point', -10.2, -8.6, 2.2], ['stand', 0.6, -12.4, -2.8], ['stand', 11.2, -18.4, .9], ['lean', -9.9, -17.6, 1.1], ['stand', 14.2, 3.4, 1.2]] as const) { const m = draw(get(name), shared, { spot: new T.Vector4(x, y, FLOOR, 1) }); m.material.uniforms.uTurn.value = turn; this.own(m.geometry); this.own(m.material); this.scene.add(m) }
  }
  private rail(shared: Record<string, { value: unknown }>, many = false) { return this.own(new T.ShaderMaterial({ vertexShader: `varying vec3 vUp; void main() { ${many ? 'mat4 m = modelMatrix * instanceMatrix;' : 'mat4 m = modelMatrix;'} vUp = mat3(m) * normal; gl_Position = projectionMatrix * viewMatrix * m * vec4(position, 1.); }`, fragmentShader: `varying vec3 vUp; ${FINISH} void main() { vec3 n = normalize(vUp); vec3 c = vec3(.80, .40, .02) * (vec3(.85, .68, .5) * (.4 + .6 * max(0., dot(n, normalize(vec3(-.5, -.6, .7))))) + .12); gl_FragColor = vec4(finish(c, gl_FragCoord.xy), 1.); }`, uniforms: shared, toneMapped: false })) }
  ready() { return this.plant.ready() }
  get failed() { return this.plant.failed }
  dispose() { for (const j of this.junk) j.dispose(); this.blur.dispose() }
  point(x: number, y: number) { this.look.set(x, y) }
  turn(x: number, y: number) { this.aim.yaw = Math.max(-.7, Math.min(.7, this.aim.yaw + x)); this.aim.lift = Math.max(-.38, Math.min(.42, this.aim.lift + y)) }
  closer(by: number) { this.aim.near = Math.max(.45, Math.min(1.3, this.aim.near * Math.exp(-by))) }
  private size: Size = { width: 1, height: 1, dpr: 1, tall: false }
  /** Middle of a wheel on the page, in CSS pixels. */
  where(i: number) { const w = WHEELS[i], p = new T.Vector3(w.x, w.y, FLOOR + 1.2 * w.size).project(this.camera); return { x: Math.max(48, Math.min(this.size.width - 48, (p.x * .5 + .5) * this.size.width)), y: (.5 - p.y * .5) * this.size.height, seen: p.z < 1 && Math.abs(p.x) < .97 && Math.abs(p.y) < .97 } }
  trip() { this.t = 0 }
  settle() { this.t = -1 }

  frame(gl: T.WebGLRenderer, size: Size, dt: number) {
    this.size = size; if (!this.ready()) return
    if (!this.built) this.build()
    if (this.t >= 0) this.t = Math.min(90, this.t + dt)
    const m = this.t >= 0 ? beatAt(this.run, this.t) : null, slip = m ? m.slip : 0; Object.assign(this.now, { hz: m ? m.hz : MAINS_HZ, late: clockLate(slip), extra: m ? m.extra : 0, t: this.t, strobe: this.strobe, tripped: this.t >= 0 })
    const k = 1 - Math.exp(-8 * dt), a = this.aim, b = this.at; b.yaw += (a.yaw - b.yaw) * k; b.lift += (a.lift - b.lift) * k; b.near += (a.near - b.near) * k; this.lean.lerp(this.look, 1 - Math.exp(-3 * dt)); this.sink += ((this.strobe ? 2.8 : 0) - this.sink) * (1 - Math.exp(-3 * dt))
    const v = size.tall ? { az: -.62, el: .90, far: 80, to: [3.0, 1.4 - this.sink, 1], fov: 44 } : { az: -.30, el: .76, far: 57, to: [-1.8, -7.6, 1], fov: 41 }, az = v.az + b.yaw + this.lean.x * .03, el = v.el + b.lift - this.lean.y * .02, far = v.far * b.near, c = this.camera
    c.up.set(0, 0, 1); c.position.set(v.to[0] + far * Math.cos(el) * Math.sin(az), v.to[1] - far * Math.cos(el) * Math.cos(az), v.to[2] + far * Math.sin(el)); c.lookAt(v.to[0], v.to[1], v.to[2]); c.fov = v.fov; c.aspect = size.width / size.height; c.updateProjectionMatrix(); c.updateMatrixWorld(); (this.plant.shared.uEye.value as T.Vector3).copy(c.position)
    // What the wheels turn in one frame. Under the flashing lamp only what they have slipped is left.
    this.spread = this.strobe ? Math.max(0, this.spread - dt * 2.2) : Math.min(1, this.spread + dt * 1.6); const frame = Math.max(dt, 1 / 120)
    const set = (ago: number) => { for (const { material, wheel } of this.turning) { const pairs = WHEELS[wheel].poles / 2; material.uniforms.uTurn.value = this.angles[wheel] * (this.spread > 0 ? 1 : 0) + TAU * slip / pairs - ago * this.spread * TAU * MAINS_HZ / pairs * frame } }
    // Between the two, the wheels coast to the nearest place where every magnet lies on the mark of another.
    WHEELS.forEach((w, i) => { const pairs = w.poles / 2, pitch = TAU / pairs; this.angles[i] = this.strobe ? this.angles[i] * Math.exp(-6 * dt) : (this.angles[i] + TAU * MAINS_HZ / pairs * dt * this.spread) % pitch })
    if (this.spread > 0) this.blur.draw(gl, size, this.scene, c, set, this.strobe ? 4 : 10); else { this.blur.steps = 0; set(0); gl.render(this.scene, c) }
  }
}
export const WHEEL_FACTS = WHEELS.map(w => ({ poles: w.poles, rpm: 6000 / w.poles }))
