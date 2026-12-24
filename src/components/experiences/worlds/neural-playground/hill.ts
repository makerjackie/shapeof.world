/** Down the mountain in the fog. The sky shows what the network paints at the place where the walker stands. */
import * as T from 'three'
import type { Act, Page } from './act'
import { Brush, sheet } from './brush'
import { ground, inside, numbersAt, outside, openLand, START, Walker, type Land, type Spot } from './land'
import { WIDTH } from './net'
import { Fill, linear, smooth, type Stage } from './stage'
import type { Live, Theatre } from './theatre'
import { clamp, corners, ease, mix, type View } from './view'

/** Units on the picture for one length of the cut, half the map, and for a mean square error of 1. An error of 30% stands 3.2 units high. */
const S = 10, MAP = 13, UP = 36, ASPECT = 189 / 224
const noise = /* glsl */`float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float bumps(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y); }
float cloud(vec2 p) { float s = 0., k = .5; for (int i = 0; i < 4; i++) { s += k * bumps(p); p = p * 2.03 + 17.; k *= .5; } return s; }`
/** What the air does to anything seen through it. */
const air = /* glsl */`uniform vec3 uLamp; uniform float uFog, uTime; uniform sampler2D uTint;
vec3 mist(vec3 p) { vec3 t = textureLod(uTint, vec2(.5, .4), 0.).rgb; return mix(vec3(.022, .036, .064), t * t * .12, .22) * (1. + .5 * smoothstep(6., -10., p.z)); }
vec3 through(vec3 c, vec3 p, vec3 eye) {
  float d = distance(p, eye), near = distance(p.xz, uLamp.xz), low = exp(-max(0., p.y - .2) * .42), k = 1. - exp(-(d * .012 + d * low * .030) * mix(.45, 1., uFog));
  k = max(k, uFog * smoothstep(1.6, 6.5, near) * (.70 + .28 * low)); return mix(c, mist(p), clamp(k, 0., 1.)); }`

export class Hill implements Act {
  readonly scene = new T.Scene()
  readonly room = new Fill(/* glsl */`uniform float uWide; uniform vec3 uSpot; uniform sampler2D uTint; varying vec2 vUv; ${linear} float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() { vec3 c = mix(vec3(.012, .017, .032), vec3(.0016, .0022, .0052), smoothstep(.35, 1., vUv.y)); vec2 g = vUv * vec2(uWide, 1.) * 150., i = floor(g), f = fract(g) - .5; float h = hash(i); vec2 o = vec2(hash(i + 3.1), hash(i + 7.7)) - .5; c += vec3(.8, .9, 1.) * step(.987, h) * smoothstep(.16, .0, length(f - o * .7)) * (.15 + .85 * hash(i + 1.7)) * smoothstep(.45, .7, vUv.y); vec2 d = (vUv - uSpot.xy) * vec2(uWide, 1.) / uSpot.z; c += linear(textureLod(uTint, vec2(clamp(.5 + d.x * .3, .15, .85), .45), 0.).rgb) * .10 * exp(-dot(d, d) * 1.1); gl_FragColor = vec4(c, 1.); }`, { uWide: { value: 1.6 }, uSpot: { value: new T.Vector3(0.6, 0.8, 0.4) }, uTint: { value: null } })
  ready = false
  walker: Walker | null = null
  land: Land | null = null
  /** The visitor picked a place to set off from. */
  onPlace: () => void = () => {}
  private shared = { uLamp: { value: new T.Vector3() }, uFog: { value: 1 }, uTime: { value: 0 }, uTint: { value: null as T.Texture | null }, uHeights: { value: null as T.Texture | null }, uLit: { value: 1 } }
  private brush: Brush | null = null
  private paint: T.WebGLRenderTarget | null = null
  private tint: T.WebGLRenderTarget | null = null
  private numbers = new Float32Array(0)
  private figure = new T.Group()
  private steps: T.Points | null = null
  private sheets: T.Mesh[] = []
  private asked = false
  private closed = false
  private clock = 0
  private hop = 1
  private from: Spot = START
  private wait = 0
  private painted = ''
  private fall = 0
  private trash: { dispose(): void }[] = []
  constructor(private stage: Stage, private theatre: Theatre, private url: string) {}
  enter(_: Live, page: Page) {
    if (this.asked) return; this.asked = true
    void Promise.all([fetch(this.url).then(a => a.ok ? a.arrayBuffer() : Promise.reject(new Error('hill'))), this.theatre.engine()]).then(([data, engine]) => { if (this.closed) return; this.land = openLand(data); this.walker = new Walker(this.land, engine); this.build(page.light); this.ready = true; this.onPlace() }).catch(() => { this.asked = false })
  }
  leave() {}
  private y(s: Spot) { const p = inside(this.land!, s); return ground(this.land!, p.x, p.y) * UP }
  private at(s: Spot) { const p = inside(this.land!, s); return new T.Vector3(-p.x * MAP, this.y(s), -p.y * MAP) }

  private build(light: boolean) {
    const land = this.land!, gl = this.stage.gl, n = light ? 200 : 320, keep = <X extends { dispose(): void }>(x: X) => { this.trash.push(x); return x }
    this.brush = new Brush(gl, WIDTH); this.paint = keep(sheet(gl, 189, 224)); this.tint = keep(sheet(gl, 4, 4)); this.shared.uTint.value = this.room.material.uniforms.uTint.value = this.tint.texture
    const wide = blurred(land), half = new Uint16Array(land.heights.length * 2); land.heights.forEach((h, i) => { half[2 * i] = T.DataUtils.toHalfFloat(h); half[2 * i + 1] = T.DataUtils.toHalfFloat(wide[i]) }); const map = keep(new T.DataTexture(half, land.size, land.size, T.RGFormat, T.HalfFloatType)); map.minFilter = map.magFilter = T.LinearFilter; map.needsUpdate = true; this.shared.uHeights.value = map
    // The ground.
    const g = keep(new T.PlaneGeometry(2, 2, n - 1, n - 1)), p = g.getAttribute('position') as T.BufferAttribute; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = -p.getY(i); p.setXYZ(i, x * MAP, ground(land, -x, -y) * UP, y * MAP) }
    const rock = keep(new T.ShaderMaterial({ uniforms: this.shared, vertexShader: /* glsl */`varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`, defines: { SHADE: light ? 7 : 14 }, fragmentShader: /* glsl */`uniform sampler2D uHeights; uniform float uLit; varying vec3 vP; ${noise} ${linear} ${smooth} ${air}
vec2 on(vec2 p) { return .5 - p / ${(2 * MAP).toFixed(1)}; }
float high(vec2 p) { return smoothly(uHeights, on(p)).r * ${UP.toFixed(1)}; }
void main() {
  vec2 q = vP.xz; float e = .055, h = high(q); vec3 n = normalize(vec3(high(q - vec2(e, 0.)) - high(q + vec2(e, 0.)), 2. * e, high(q - vec2(0., e)) - high(q + vec2(0., e))));
  float rough = cloud(q * 5.) - .47, fine = cloud(q * 19.) - .47; vec3 m = normalize(n + vec3(rough * .5 + fine * .45, 0., (cloud(q * 5. + 9.) - .47) * .5 + (cloud(q * 19. + 5.) - .47) * .45));
  // Snow lies where it is high and not too steep.
  float snow = smoothstep(.40, .72, n.y + rough * .35 + fine * .12) * smoothstep(1.2, 3.4, h + rough * 2.); vec3 base = mix(mix(vec3(.030, .036, .047), vec3(.075, .070, .068), smoothstep(-.2, .3, rough + fine * .5)), vec3(.62, .68, .78), snow);
  vec3 eye = cameraPosition, moon = normalize(vec3(-.62, .46, -.30)); float l = clamp(dot(m, moon), 0., 1.), soft = clamp(dot(n, moon) * .5 + .5, 0., 1.), lit = 1.;
  // Ridges throw their shadow over the valleys.
  for (int i = 1; i <= SHADE; i++) { float t = .12 * float(i) * (1. + .10 * float(i)); vec3 r = vec3(q.x, h + .03, q.y) + moon * t; lit = min(lit, 1. + (r.y - textureLod(uHeights, on(r.xz), 0.).r * ${UP.toFixed(1)}) / (.05 * t + .02) * .5); } l *= clamp(lit, 0., 1.);
  float open_ = clamp(1. - (textureLod(uHeights, on(q), 0.).g * ${UP.toFixed(1)} - h) * .55, .18, 1.25);
  vec3 c = base * (vec3(.50, .66, 1.) * (l * 1.05 + .055 * soft * open_));
  // The picture in the sky lights the slopes that face it, each side with its own colours.
  vec3 s = linear(textureLod(uTint, vec2(clamp(q.x / 14. + .5, .1, .9), .45), 0.).rgb); c += base * s * (.95 * clamp(dot(m, normalize(vec3(.12, .42, -.9))), 0., 1.) + .05) * open_;
  vec3 to = uLamp + vec3(0., .55, 0.) - vP; float d = length(to); c += base * vec3(1., .52, .18) * uLit * (.25 + .75 * clamp(dot(m, to / d), 0., 1.)) * 5.2 / (1. + d * d * 1.9) * 1.5;
  // A line for every 2% of error.
  float k = sqrt(max(h, 0.) / ${UP.toFixed(1)}) / .02, w = fwidth(k), line = (1. - smoothstep(w * .6, w * 1.6, abs(fract(k - .5) - .5))) * smoothstep(.6, .15, w); c += vec3(.55, .75, 1.) * line * (.018 + .10 * exp(-d * d * .10));
  vec2 b = abs(q) / ${MAP.toFixed(1)}; gl_FragColor = vec4(through(c, vP, eye), smoothstep(.99, .80, max(b.x, b.y)));
}`, transparent: true })), hill = new T.Mesh(g, rock); hill.frustumCulled = false; this.scene.add(hill)
    // The sky: the picture as it is painted here, melting into the night.
    const canvas = new T.Mesh(keep(new T.PlaneGeometry(1, 1)), keep(new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uPaint: { value: this.paint.texture } }, vertexShader: /* glsl */`varying vec2 vUv; void main() { vUv = vec2(uv.x, 1. - uv.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`, fragmentShader: /* glsl */`uniform sampler2D uPaint; varying vec2 vUv; ${linear} ${smooth}
void main() { float m = smoothstep(1.02, .74, length((vUv - vec2(.52, .56)) / vec2(.5, .56))) * smoothstep(0., .06, vUv.y); gl_FragColor = vec4(linear(smoothly(uPaint, vUv).rgb) * .95, m); }` }))); canvas.name = 'sky'; canvas.renderOrder = -1; this.scene.add(canvas); this.sky = canvas
    // Banks of fog between the ridges. They thin out where the ground comes near, so no edge shows.
    const plane = keep(new T.PlaneGeometry(2 * MAP * 1.3, 2 * MAP * 1.3)); plane.rotateX(-Math.PI / 2)
    for (let i = 0; i < (light ? 4 : 7); i++) { const h = mix(0.5, 4.6, i / (light ? 3 : 6)), m = keep(new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: { ...this.shared, uAt: { value: i } }, vertexShader: /* glsl */`varying vec3 vP; void main() { vP = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`, fragmentShader: /* glsl */`uniform sampler2D uHeights; uniform float uAt; varying vec3 vP; ${noise} ${air}
void main() { vec2 uv = .5 - vP.xz / ${(2 * MAP).toFixed(1)}; float h = textureLod(uHeights, uv, 0.).r * ${UP.toFixed(1)}, out_ = max(abs(uv.x - .5), abs(uv.y - .5)); float c = cloud(vP.xz * .23 + vec2(uTime * .035 * (1. + .2 * uAt), uAt * 7.3)); float a = smoothstep(.34, .74, c) * smoothstep(.02, .9, vP.y - h) * smoothstep(.74, .5, out_);
  float near = distance(vP.xz, uLamp.xz); a *= mix(1., smoothstep(.8, 4.5, near), uFog) * mix(.10, .92, uFog) * smoothstep(1.5, 4., distance(vP, cameraPosition)); gl_FragColor = vec4(mist(vP) * (1.1 + .8 * c) + vec3(1., .5, .2) * .05 * exp(-near * near * .14), a); }` })), s = new T.Mesh(plane, m); s.position.y = h; s.renderOrder = 5 + i; s.frustumCulled = false; this.sheets.push(s); this.scene.add(s) }
    // The walker, with a lantern.
    const dark = keep(new T.MeshBasicMaterial({ color: new T.Color(0.05, 0.035, 0.03) })), coat = keep(new T.MeshBasicMaterial({ color: new T.Color(0.42, 0.075, 0.04) })), flame = keep(new T.MeshBasicMaterial({ color: new T.Color(6, 3.4, 1.3) })), add = (geo: T.BufferGeometry, mat: T.Material, x: number, y: number, z: number) => { const m = new T.Mesh(keep(geo), mat); m.position.set(x, y, z); this.figure.add(m); return m }
    add(new T.ConeGeometry(0.115, 0.34, 10), coat, 0, 0.24, 0); add(new T.SphereGeometry(0.062, 12, 10), keep(new T.MeshBasicMaterial({ color: new T.Color(0.55, 0.36, 0.24) })), 0, 0.45, 0); add(new T.ConeGeometry(0.075, 0.09, 10), coat, 0, 0.51, 0); add(new T.CylinderGeometry(0.018, 0.018, 0.12, 6), dark, 0.035, 0.05, 0); add(new T.CylinderGeometry(0.018, 0.018, 0.12, 6), dark, -0.035, 0.05, 0)
    const pole = add(new T.CylinderGeometry(0.008, 0.008, 0.3, 5), dark, 0.13, 0.46, 0.05); pole.rotation.z = -0.9; add(new T.SphereGeometry(0.045, 12, 10), flame, 0.25, 0.46, 0.05)
    const halo = keep(new T.SpriteMaterial({ map: keep(glow()), color: new T.Color(1.5, 0.75, 0.28), blending: T.AdditiveBlending, depthWrite: false, transparent: true })), h = new T.Sprite(halo); h.scale.setScalar(2.1); h.position.set(0.25, 0.46, 0.05); h.renderOrder = 20; this.figure.add(h); this.figure.scale.setScalar(1.25); this.scene.add(this.figure)
    // Footprints.
    const spots = keep(new T.BufferGeometry()); spots.setAttribute('position', new T.BufferAttribute(new Float32Array(3 * 4000), 3).setUsage(T.DynamicDrawUsage)); spots.setAttribute('size', new T.BufferAttribute(new Float32Array(4000), 1).setUsage(T.DynamicDrawUsage)); spots.setDrawRange(0, 0)
    this.steps = new T.Points(spots, keep(new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { uScale: { value: 1 } }, vertexShader: /* glsl */`attribute float size; uniform float uScale; varying float vS; void main() { vS = size; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_PointSize = max(1.5, size * uScale / gl_Position.w); }`, fragmentShader: /* glsl */`varying float vS; void main() { float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vec3(1., .58, .2) * smoothstep(1., .1, d) * (vS > .09 ? 2.2 : .8), 1.); }` }))); this.steps.frustumCulled = false; this.steps.renderOrder = 15; this.scene.add(this.steps)
  }
  private sky: T.Mesh | null = null

  /** Sets off again, from here or from somewhere else. */
  again(spot?: Spot) { const w = this.walker; if (!w) return; w.set(spot ?? w.start); this.hop = 1; this.from = w.spot; this.wait = 0.6; this.fall = 0; this.trace() }
  private trace() {
    const g = this.steps!.geometry, p = g.getAttribute('position') as T.BufferAttribute, s = g.getAttribute('size') as T.BufferAttribute, t = this.walker!.trail; let n = 0
    const put = (v: T.Vector3, size: number) => { if (n < 4000) { p.setXYZ(n, v.x, v.y + 0.035, v.z); s.setX(n++, size) } }
    t.forEach((m, i) => { const b = this.at(m.spot); if (i) { const a = this.at(t[i - 1].spot), far = Math.hypot(a.x - b.x, a.z - b.z), k = Math.min(30, Math.floor(far / 0.14)); for (let j = 1; j < k; j++) { const u = j / k; put(this.arc(t[i - 1].spot, m.spot, u), 0.045) } } put(b, 0.13) })
    p.needsUpdate = s.needsUpdate = true; g.setDrawRange(0, n)
  }
  /** A step from one place to another: along the ground when short, through the air when long. */
  private arc(a: Spot, b: Spot, u: number) { const s = { a: mix(a.a, b.a, u), b: mix(a.b, b.b, u) }, v = this.at(s), far = Math.hypot(b.a - a.a, b.b - a.b) * S; v.y = Math.max(v.y, mix(this.y(a), this.y(b), u) + Math.sin(Math.PI * u) * Math.min(2.4, far * 0.24)); return v }

  step(delta: number, live: Live, page: Page, stage: Stage) {
    const w = this.walker, land = this.land; if (!w || !land || !this.brush) return true
    this.clock += live.still ? 0 : delta; stage.glowing = 0.14; const rate = 10 ** live.stride
    if (live.still && w.fate === 'walking' && live.playing) { while (w.fate === 'walking') w.step(rate); this.from = w.spot; this.hop = 1; this.trace() }
    const last = w.trail.at(-2)?.spot ?? w.spot, far = Math.hypot(w.spot.a - last.a, w.spot.b - last.b), pace = clamp(0.1 + far * 1.5, 0.11, 0.5)
    if (this.hop < 1) { this.hop = Math.min(1, this.hop + delta / pace); if (this.hop >= 1) { this.trace(); this.wait = clamp(far * 0.6, 0.015, 0.14) } }
    else if (w.fate === 'walking' && live.playing) { this.wait -= delta; if (this.wait <= 0) { this.from = w.spot; w.step(rate); this.hop = 0 } }
    const u = ease(this.hop), here = { a: mix(this.from.a, w.spot.a, u), b: mix(this.from.b, w.spot.b, u) }, p = this.hop < 1 ? this.arc(this.from, w.spot, u) : this.at(w.spot)
    if (w.fate === 'gone' && this.hop >= 1) { this.fall = Math.min(3, this.fall + delta); p.y -= 6 * this.fall * this.fall }
    this.figure.position.copy(p); this.figure.visible = this.fall < 2; this.shared.uLamp.value.lerp(p, live.still ? 1 : 1 - Math.exp(-9 * delta)); this.shared.uLit.value = clamp(1 - this.fall) * (1 + 0.06 * Math.sin(this.clock * 9) + 0.04 * Math.sin(this.clock * 23))
    const clear = w.fate !== 'walking' && this.hop >= 1 ? 0.12 : 1; this.shared.uFog.value = live.still ? clear : mix(this.shared.uFog.value, clear, 1 - Math.exp(-1.1 * delta)); this.shared.uTime.value = this.clock
    const spot = w.fate === 'gone' ? { a: clamp(here.a, land.middle.a - 1.35, land.middle.a + 1.35), b: clamp(here.b, land.middle.b - 1.35, land.middle.b + 1.35) } : here, key = `${spot.a.toFixed(5)} ${spot.b.toFixed(5)}`
    if (key !== this.painted) { this.painted = key; this.numbers = numbersAt(land, spot, this.numbers.length ? this.numbers : undefined); this.brush.load(this.numbers); this.brush.paint(this.paint!); this.brush.paint(this.tint!) }
const n = page.narrow, tall = n ? 12.6 : 12.4; this.sky!.scale.set(tall * ASPECT, tall, 1); this.sky!.position.set(n ? 0.6 : 2.9, n ? 8.6 : 8.2, -16); this.room.material.uniforms.uWide.value = page.wide / page.tall
    const seen = this.sky!.position.clone().project(this.theatre.camera), top = this.sky!.position.clone().setY(this.sky!.position.y + tall / 2).project(this.theatre.camera); (this.room.material.uniforms.uSpot.value as T.Vector3).set(seen.x / 2 + 0.5, seen.y / 2 + 0.5, Math.max(0.05, (top.y - seen.y) / 2));
    (this.steps!.material as T.ShaderMaterial).uniforms.uScale.value = page.tall * 1.9 * stage.gl.getPixelRatio(); return true
  }
  view(_: Live, page: Page): View {
    const n = page.narrow, f = page.free
    // The valley, the wall behind it that the walker comes down, and the picture in the sky.
    if (page.bare) return n ? { points: [new T.Vector3(0.7, -0.6, -2.2), new T.Vector3(-2.7, 2, -4.7), new T.Vector3(4, 2, -4.7), new T.Vector3(0.6, 14.6, -16)], yaw: 0, pitch: 17, fov: 56, room: [0, 1, 0.1, 0.94] } : { points: [new T.Vector3(1, -0.9, -2.2), new T.Vector3(-2.6, 2, -4.7), new T.Vector3(4.8, 2, -4.7), new T.Vector3(2.9, 14.4, -16)], yaw: -4, pitch: 15, fov: 50, room: [0.12, 0.88, 0.03, 0.97] }
    return n ? { points: [new T.Vector3(0.7, -0.6, -2.6), new T.Vector3(-3.1, 2, -4.7), new T.Vector3(4.4, 2, -4.7), new T.Vector3(0.6, 14.4, -16)], yaw: 0, pitch: 19, fov: 58, room: [0.0, 1.0, f.top, f.bottom], turn: [-0.5, 0.5, -0.14, 0.55] }
      : { points: [new T.Vector3(1, -0.9, -1.9), new T.Vector3(-6.4, 2, -4.7), new T.Vector3(7.4, 2, -4.7), new T.Vector3(2.9, 13.9, -16)], yaw: -4, pitch: 19, fov: 56, room: [0.17, 1.13, 0.075, 0.83], turn: [-0.6, 0.6, -0.16, 0.6] }
  }
  /** Where a ray from the eye meets the ground. */
  private meet(ray: T.Ray): Spot | null {
    const p = new T.Vector3(), land = this.land; if (!land) return null; let before = 0
    for (let t = 0.5; t < 60; t += 0.12) { ray.at(t, p); const x = -p.x / MAP, y = -p.z / MAP; if (Math.abs(x) < 1 && Math.abs(y) < 1 && p.y < ground(land, x, y) * UP) { let a = before, b = t; for (let k = 0; k < 9; k++) { const m = (a + b) / 2; ray.at(m, p); if (p.y < ground(land, -p.x / MAP, -p.z / MAP) * UP) b = m; else a = m } ray.at(b, p); return outside(land, -p.x / MAP, -p.z / MAP) } before = t } return null
  }
  lift(ray: T.Ray, _: Live, moved: number) { if (moved > 7) return; const s = this.meet(ray); if (s) { this.again(s); this.onPlace() } }
  cursor(ray: T.Ray) { return this.meet(ray) ? 'pointer' : null }
  dispose() { this.closed = true; this.trash.forEach(t => t.dispose()); this.brush?.dispose(); this.room.dispose() }
}
/** The ground as seen from far off: what a place is like compared with its surroundings. */
function blurred(land: Land) {
  const n = land.size, r = 7, pass = (from: Float32Array, step: number, other: number) => { const to = new Float32Array(from.length); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let s = 0; for (let k = -r; k <= r; k++) s += from[j * other + clamp(i + k, 0, n - 1) * step]; to[j * other + i * step] = s / (2 * r + 1) } return to }
  return pass(pass(land.heights, 1, n), n, 1)
}
/** A soft round light. */
function glow() { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!, r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,.75)'); r.addColorStop(0.18, 'rgba(255,255,255,.26)'); r.addColorStop(0.5, 'rgba(255,255,255,.055)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new T.CanvasTexture(c) }
