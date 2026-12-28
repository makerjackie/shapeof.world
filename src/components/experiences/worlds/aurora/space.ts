/**
 * The Earth and its magnetic field in the wind from the Sun. Units are Earth radii; x points to the Sun, z along the
 * magnetic axis. Field lines come from the T89 model (tools/bake_field.py). The wind is a drawing: it flows around a
 * smooth obstacle whose nose sits where satellites found it.
 */
import * as T from 'three'
import { clamp, mix, smooth } from './air'
import { toMagneticGlsl } from './curtain'
import { edgeAt, lean, noseAt, ringWidth, sunAt, toGeographic, upAt } from './place'
import type { Eye } from './pull'
import { adding } from './stage'

const LINES = 36, POINTS = 48
export type Around = { yaw: number; pitch: number; zoom: number }
export type SpaceNow = { time: number; kp: number; /** 0 from the side, 1 from above the pole. */ pole: number; seconds: number; hand: Around; /** Middle of the free part of the picture, in half pictures. */ at: { x: number; y: number }; narrow: boolean; /** 0 the wind and the field are out of sight and everything has its true size, 1 the drawing for this distance. */ out?: number }

const grain = /* glsl */`uniform sampler2D uNoise; float wave(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return textureLod(uNoise, (i + f + .5) / 256., 0.).r; }`
/** Near the planet everything is drawn larger, so that a ball 1/20 of the picture wide can be seen. */
const swell = /* glsl */`uniform float uSwell; vec3 swell(vec3 p) { float r = length(p); return p * (1. + uSwell * exp(-max(r - 1., 0.) / 2.2)); }`
const lineGlsl = /* glsl */`
precision highp float; precision highp sampler2D;
uniform sampler2D uLines; uniform float uKp, uNose; ${swell}
vec3 raw(int line, int i) { float k = uKp / 9. * 2.; int a = int(min(floor(k), 1.)); vec3 p = mix(texelFetch(uLines, ivec2(i, line + a * ${LINES}), 0).xyz, texelFetch(uLines, ivec2(i, line + (a + 1) * ${LINES}), 0).xyz, clamp(k - float(a), 0., 1.));
  // The model keeps the day side at its quiet size; the wind presses it in.
  float r = length(p), day = smoothstep(-16., 7., p.x); return p * mix(1., uNose / 10.8, day * smoothstep(1., 10., r)); }`

export class Space {
  readonly camera = new T.PerspectiveCamera(32, 1.6, 0.1, 400)
  private scene = new T.Scene()
  private globe = new T.Group()
  private things: Array<{ dispose(): void }> = []
  private uniforms

  constructor(field: ArrayBuffer, noise: T.Texture, stars: T.BufferGeometry | null, light: boolean) {
    const raw = new Int16Array(field), data = new Float32Array(LINES * 3 * POINTS * 4)
    for (let i = 0; i < raw.length / 3; i++) data.set([raw[i * 3] / 400, raw[i * 3 + 1] / 400, raw[i * 3 + 2] / 400, 1], i * 4)
    const lines = new T.DataTexture(data, POINTS, LINES * 3, T.RGBAFormat, T.FloatType); lines.needsUpdate = true
    const blank = new T.DataTexture(new Uint8Array([10, 14, 24, 255]), 1, 1); blank.needsUpdate = true
    this.uniforms = { uLines: { value: lines }, uNoise: { value: noise }, uKp: { value: 2 }, uNose: { value: 10 }, uSwell: { value: 0.9 }, uTime: { value: 0 }, uDay: { value: blank as T.Texture }, uNight: { value: blank as T.Texture }, uSun: { value: new T.Vector3(1, 0, 0) }, uTurn: { value: new T.Vector2(1, 0) }, uGeo: { value: new T.Matrix3().fromArray(toGeographic) }, uEdge: { value: 62 }, uWide: { value: 9 }, uSize: { value: new T.Vector2(1, 1) }, uDot: { value: 1 }, uWind: { value: 1 }, uSky: { value: new T.Matrix3() } }
    this.things.push(lines, blank)
    this.earth(); this.lines(); this.wind(light ? 1500 : 3000); this.inflow(light ? 500 : 1000); this.shield()
    if (stars) this.far(stars)
  }
  private make(vertexShader: string, fragmentShader: string, extra: T.ShaderMaterialParameters = {}) { const m = new T.ShaderMaterial({ uniforms: this.uniforms, vertexShader, fragmentShader, ...extra }); this.things.push(m); return m }
  private add(o: T.Mesh | T.Points | T.LineSegments, order: number, to: T.Object3D = this.scene) { o.frustumCulled = false; o.renderOrder = order; this.things.push(o.geometry); to.add(o) }
  picture(name: 'uDay' | 'uNight', map: T.Texture) { map.wrapS = T.RepeatWrapping; map.anisotropy = 8; this.uniforms[name].value = map; this.things.push(map) }

  private far(stars: T.BufferGeometry) {
    const m = this.make(`attribute vec4 look; uniform mat3 uSky; uniform float uDot; varying vec3 vColour; void main() { vec4 p = viewMatrix * vec4((uSky * position) * 200., 0.); p.w = 1.; gl_Position = projectionMatrix * p; float power = pow(2.512, 2. - look.w); gl_PointSize = uDot * clamp(1.2 + power, 1.4, 4.5); vColour = look.rgb * min(power * .5 + .03, 3.); }`, 'varying vec3 vColour; void main() { float r = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vColour * exp(-r * r * 3.) * step(r, 1.), 1.); }', { ...adding, depthTest: false, depthWrite: false })
    const p = new T.Points(stars, m); p.frustumCulled = false; p.renderOrder = -5; this.scene.add(p)  // The shape belongs to sky.ts.
  }

  private earth() {
    const ball = new T.SphereGeometry(1, 128, 96); ball.rotateX(Math.PI / 2)
    const common = `varying vec3 vN, vView; ${swell} void main() { vN = normalize(position); vec3 p = swell(position); vec4 q = viewMatrix * modelMatrix * vec4(p, 1.); vView = (inverse(viewMatrix) * vec4(-normalize(q.xyz), 0.)).xyz; gl_Position = projectionMatrix * q; }`
    this.add(new T.Mesh(ball, this.make(common, `precision highp float; varying vec3 vN, vView; uniform sampler2D uDay, uNight; uniform float uWind; uniform vec3 uSun; uniform vec2 uTurn; uniform mat3 uGeo;
void main() {
  vec3 n = normalize(vN), g = uGeo * vec3(n.x * uTurn.x - n.y * uTurn.y, n.x * uTurn.y + n.y * uTurn.x, n.z);
  vec2 at = vec2(atan(g.y, g.x) / 6.2831853 + .5, asin(clamp(g.z, -1., 1.)) / 3.14159265 + .5), gx = dFdx(at), gy = dFdy(at); gx.x -= floor(gx.x + .5); gy.x -= floor(gy.x + .5);
  vec3 day = textureGrad(uDay, at, gx, gy).rgb; day *= day; float town = textureGrad(uNight, at, gx, gy).r; town *= town;
  float sun = dot(n, uSun), lit = smoothstep(-.1, .2, sun), view = max(0., dot(n, normalize(vView))), rim = pow(1. - view, 3.);
  vec3 c = day * (max(0., sun) * mix(.42, 1.15, uWind) * lit + vec3(.045, .06, .095)) + vec3(.0015, .003, .008) + vec3(1.4, .86, .42) * town * (1. - lit) * 1.2;
  gl_FragColor = vec4(c * (1. - .5 * rim) + mix(vec3(.006, .014, .04), vec3(.20, .40, .85), lit) * rim * .9, 1.);
}`)), 0, this.globe)
    // The ring of light, on three thin shells: green low, a paler one above it, red on top.
    ;[[1.017, 1, 0], [1.027, 0.4, 0.12], [1.042, 0, 0.75]].forEach(([r, green, red], i) => {
      const shell = new T.SphereGeometry(r, 160, 120); shell.rotateX(Math.PI / 2)
      this.add(new T.Mesh(shell, this.make(common, `precision highp float; varying vec3 vN, vView; ${grain} ${toMagneticGlsl()} uniform vec2 uTurn; uniform vec3 uSun; uniform float uEdge, uWide, uTime, uKp;
void main() {
  vec3 n = normalize(vN); vec2 m = vec2(n.x * uTurn.x - n.y * uTurn.y, n.x * uTurn.y + n.y * uTurn.x), c = n.z > 0. ? toMagnetic(m) : m * .995;
  float lat = degrees(acos(clamp(length(c), 0., 1.))), hour = atan(c.y, c.x) - atan(-uTurn.y, -uTurn.x), t = uTime;
  float night = exp(-pow(sin(hour * .5) * 1.15, 2.)), x = (lat - uEdge - ${lean.toFixed(1)} * (1. - cos(hour))) / uWide, power = .35 + .75 * uKp / 9.;
  if (x < -.8 || x > 1.8) discard;
  float a = atan(c.y, c.x) * 57.3, light = 0.;
  for (int i = 0; i < 4; i++) {
    float k = float(i), at = .12 + .24 * k + .34 * (wave(vec2(a / 23. + k * 7.7, t * .10 + k)) - .5) + .16 * (wave(vec2(a / 6.3 + k * 3.1, t * .22)) - .5) + .07 * (wave(vec2(a / 1.9 + k, t * .5)) - .5), w = .045 + .03 * k * .5;
    light += exp(-pow((x - at) / w, 2.)) * (.25 + 1.2 * pow(wave(vec2(a / 4.1 - t * .3 + k * 11., t * .16)), 2.)) * (.45 + .9 * wave(vec2(a / .42 + k * 5., t * .8)));
  }
  float veil = exp(-pow((x - .42) / .46, 2.)) * (.55 + .7 * wave(vec2(a / 7., x * 3. + t * .05)));
  float view = abs(dot(n, normalize(vView))), slant = min(1. / max(view, .22), 3.), day = 1. - .72 * smoothstep(-.05, .3, dot(n, uSun));
  float g = (light * 1.1 + veil * .34) * ${green.toFixed(2)}, r = (exp(-pow((x - .22) / .5, 2.)) * .8 + light * .15) * ${red.toFixed(2)};
  gl_FragColor = vec4((vec3(.07, 1., .24) * g + vec3(1., .06, .12) * r * (.3 + .9 * uKp / 9.)) * (.16 + .84 * night) * power * slant * day, 1.);
}`, { ...adding, depthWrite: false, side: T.DoubleSide })), 3 + i, this.globe)
    })
    this.scene.add(this.globe)
  }

  private lines() {
    const at: number[] = [], index: number[] = []
    for (let half = 0; half < 2; half++) for (let l = 0; l < LINES; l++) for (let i = 0; i < POINTS; i++) {
      const k = at.length / 4; at.push(l, i, -1, half, l, i, 1, half); if (i < POINTS - 1) index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2)
    }
    const g = new T.BufferGeometry(); g.setAttribute('at', new T.Float32BufferAttribute(at, 4)); g.setAttribute('position', new T.Float32BufferAttribute(new Float32Array((at.length / 4) * 3), 3)); g.setIndex(index)
    this.add(new T.Mesh(g, this.make(`${lineGlsl} attribute vec4 at; uniform vec2 uSize; uniform float uDot, uTime, uWind; varying float vSide, vLight; varying vec3 vTint;
vec3 spot(int i) { vec3 p = swell(raw(int(at.x), clamp(i, 0, ${POINTS - 1}))); if (at.w > .5) p.z = -p.z; return p; }
void main() {
  int i = int(at.y); vec3 p = spot(i); vec4 a = projectionMatrix * viewMatrix * vec4(p, 1.), b = projectionMatrix * viewMatrix * vec4(spot(i + 1), 1.), c = projectionMatrix * viewMatrix * vec4(spot(i - 1), 1.);
  vec2 d = normalize((b.xy / b.w - c.xy / c.w) * uSize + 1e-5); a.xy += vec2(-d.y, d.x) * at.z * uDot * 1.5 / uSize * 2. * a.w;
  gl_Position = a; vSide = at.z; float r = length(p), tail = smoothstep(-4., -16., p.x);
  vLight = (.12 + .5 * exp(-r / 5.) + .14 * tail) * smoothstep(58., 30., r) * (at.x < 16. ? 1. : .5) * mix(.12 * smoothstep(.6, 3.5, length(p.xy)), 1., uWind); vTint = mix(vec3(.30, .58, 1.), vec3(.62, .5, 1.), tail);
}`, 'varying float vSide, vLight; varying vec3 vTint; void main() { gl_FragColor = vec4(vTint * vLight * exp(-vSide * vSide * 2.4) * 1.5, 1.); }', { ...adding, depthWrite: false, side: T.DoubleSide })), 2)
  }

  /** Streaks carried past the obstacle: far from it they fly straight, near it they are pushed aside, slower and hotter. */
  private wind(count: number) {
    let s = 5; const roll = () => { s = (s * 48271) % 2147483647; return s / 2147483647 }, seed: number[] = [], tail: number[] = []
    for (let i = 0; i < count; i++) { const v = [Math.sqrt(roll()), (roll() < 0.5 ? 1 : 3) * 1.5708 + (roll() - 0.5) * 1.5, roll(), roll()]; seed.push(...v, ...v); tail.push(0, 1) }
    const g = new T.BufferGeometry(); g.setAttribute('seed', new T.Float32BufferAttribute(seed, 4)); g.setAttribute('tail', new T.Float32BufferAttribute(tail, 1)); g.setAttribute('position', new T.Float32BufferAttribute(new Float32Array(count * 6), 3))
    this.add(new T.LineSegments(g, this.make(`precision highp float; attribute vec4 seed; attribute float tail; uniform float uTime, uNose, uKp, uWind; varying vec3 vColour;
void main() {
  float life = fract(seed.z + uTime * (.045 + .05 * uKp / 9.) * (.85 + .3 * seed.w)), run = 92. * life + tail * -(.45 + .9 * uKp / 9.), x = 40. - run, b = seed.x * 27.;
  float away = max(0., uNose * 1.24 - x), wall = 2.35 * uNose * away / (1. + away / 46.), r = sqrt(b * b + wall);
  vec3 p = vec3(x, cos(seed.y) * r, sin(seed.y) * r); float gap = r - sqrt(wall), sheath = smoothstep(uNose * 1.2, uNose * .8, x) * exp(-gap / 3.2) * step(.001, away);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
  float ends = smoothstep(0., .08, life) * smoothstep(1., .75, life), much = step(seed.w, .35 + .65 * uKp / 9.);
  vColour = mix(vec3(1., .62, .26), vec3(1., .86, .62), sheath) * (.16 + .5 * sheath + .14 * uKp / 9.) * ends * much * (1. - tail) * uWind * 1.7;
}`, 'varying vec3 vColour; void main() { gl_FragColor = vec4(vColour, 1.); }', { ...adding, depthWrite: false })), 1)
  }

  /** Electrons shot back from the tail, along the field lines, down to the ring. */
  private inflow(count: number) {
    let s = 9; const roll = () => { s = (s * 48271) % 2147483647; return s / 2147483647 }, night = [2, 3, 3, 4, 4, 5, 17, 32], seed: number[] = [], line: number[] = []
    for (let i = 0; i < count; i++) { line.push(night[Math.floor(roll() * night.length)], roll() < 0.62 ? 0 : 1); seed.push(roll(), roll(), roll(), roll()) }
    const g = new T.BufferGeometry(); g.setAttribute('seed', new T.Float32BufferAttribute(seed, 4)); g.setAttribute('line', new T.Float32BufferAttribute(line, 2)); g.setAttribute('position', new T.Float32BufferAttribute(new Float32Array(count * 3), 3))
    this.add(new T.Points(g, this.make(`${lineGlsl} attribute vec4 seed; attribute vec2 line; uniform float uTime, uDot, uWind; varying vec3 vColour;
void main() {
  float life = fract(seed.x + uTime * (.085 + .06 * uKp / 9.) * (.8 + .4 * seed.y)), k = (1. - life) * ${POINTS - 1}. * .93; int i = int(k); vec3 p = mix(raw(int(line.x), i), raw(int(line.x), i + 1), fract(k));
  float a = (seed.z - .5) * .9; p.xy = mat2(cos(a), sin(a), -sin(a), cos(a)) * p.xy; if (line.y > .5) p.z = -p.z; p = swell(p);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); float near = smoothstep(9., 1.6, length(p));
  gl_PointSize = uDot * (2.2 + 1.6 * seed.w); float ends = smoothstep(0., .12, life), much = step(seed.w, .22 + .78 * uKp / 9.);
  vColour = mix(vec3(.75, .62, 1.), vec3(.35, 1., .55), near) * (.35 + 1.1 * near) * ends * much * (.6 + .9 * uKp / 9.) * mix(.25, 1., uWind);
}`, 'varying vec3 vColour; void main() { float r = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vColour * exp(-r * r * 3.) * step(r, 1.), 1.); }', { ...adding, depthWrite: false })), 4)
  }

  /** The edge of the magnetic field, where the wind is turned aside. */
  private shield() {
    const g = new T.CylinderGeometry(1, 1, 1, 72, 60, true)
    this.add(new T.Mesh(g, this.make(`precision highp float; uniform float uNose; varying vec3 vN, vView; varying float vFade;
vec3 on(float a, float t) { float away = t * t * 52., wall = 2.25 * uNose * away / (1. + away / 46.); return vec3(uNose - away, cos(a) * sqrt(wall), sin(a) * sqrt(wall)); }
void main() { float a = uv.x * 6.2831853, t = max(uv.y, .002); vec3 p = on(a, t), u = on(a + .02, t) - on(a - .02, t), v = on(a, t + .004) - on(a, t - .002); vN = normalize(cross(u, v)); vec4 q = viewMatrix * vec4(p, 1.); vView = (inverse(viewMatrix) * vec4(-normalize(q.xyz), 0.)).xyz; vFade = smoothstep(1., .35, t); gl_Position = projectionMatrix * q; }`,
    'varying vec3 vN, vView; varying float vFade; uniform float uWind; void main() { float k = pow(1. - abs(dot(normalize(vN), normalize(vView))), 2.6); gl_FragColor = vec4(vec3(.20, .42, 1.) * k * .20 * vFade * uWind, 1.); }', { ...adding, depthWrite: false, side: T.DoubleSide })), 1)
  }

  /** Where a town is in this frame, or null when it is round the far side. */
  town(lat: number, lon: number, out: T.Vector3) {
    const m = upAt(lat, lon), t = this.uniforms.uTurn.value; out.set(m.x * t.x + m.y * t.y, -m.x * t.y + m.y * t.x, m.z).multiplyScalar(1 + this.uniforms.uSwell.value)
    const seen = out.clone().normalize().dot(this.camera.position.clone().sub(out).normalize()) > 0.12
    out.project(this.camera); return seen
  }

  /** From the drawing's frame, which keeps the Sun on x, to the Earth's magnetic one, and back. */
  private spin(v: T.Vector3, by: number) { const { x, y } = v; return v.set(x * Math.cos(by) - y * Math.sin(by), x * Math.sin(by) + y * Math.cos(by), v.z) }
  /** Where the eye comes to rest, and the point it looks at, in the magnetic frame of the Earth. */
  rest(now: SpaceNow): { eye: Eye; look: T.Vector3 } {
    const { way } = sunAt(now.time), turn = Math.atan2(way.y, way.x), { at, look, fov } = this.stand(now), eye = this.spin(at, turn), goal = this.spin(look, turn)
    return { eye: { at: eye, ahead: goal.clone().sub(eye).normalize(), up: new T.Vector3(0, 0, 1), fov }, look: goal }
  }
  private stand(now: SpaceNow) {
    const k = now.pole, h = now.hand, e = k * k * (3 - 2 * k), yaw = mix(Math.PI / 2 - 0.22, Math.PI - 0.34, e) + h.yaw, pitch = clamp(mix(0.2, 1.16, e) + h.pitch, -1.45, 1.5), far = Math.exp(mix(Math.log(now.narrow ? 74 : 54), Math.log(now.narrow ? 8.3 : 4.9), e)) / h.zoom, look = new T.Vector3(mix(now.narrow ? -1 : -4, 0, e), 0, 0)
    return { at: new T.Vector3(Math.cos(yaw) * Math.cos(pitch), Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch)).multiplyScalar(far).add(look), look, far, fov: 32 }
  }

  /** Sets everything for one moment and returns the scene ready to draw. `from` is an eye on its way out, in the magnetic frame of the Earth. */
  aim(now: SpaceNow, width: number, height: number, from?: Eye) {
    const u = this.uniforms, sun = sunAt(now.time), turn = Math.atan2(sun.way.y, sun.way.x), k = now.pole, c = this.camera, out = now.out ?? 1
    u.uKp.value = now.kp; u.uNose.value = noseAt(now.kp); u.uEdge.value = edgeAt(now.kp); u.uWide.value = ringWidth(now.kp); u.uTime.value = now.seconds; u.uSwell.value = 0.9 * (1 - k) * smooth(0.1, 0.9, out); u.uWind.value = (1 - k) * out
    u.uTurn.value.set(Math.cos(turn), Math.sin(turn)); u.uSun.value.set(Math.hypot(sun.way.x, sun.way.y), 0, sun.way.z).normalize(); u.uSize.value.set(width, height); u.uDot.value = Math.max(1, height / 900) * 1.1
    // Stars: from the sky's frame to the magnetic one, then to the frame that keeps the Sun on x.
    const a = (sun.turn * Math.PI) / 180, geo = new T.Matrix3().set(Math.cos(a), Math.sin(a), 0, -Math.sin(a), Math.cos(a), 0, 0, 0, 1)
    u.uSky.value.set(Math.cos(turn), Math.sin(turn), 0, -Math.sin(turn), Math.cos(turn), 0, 0, 0, 1).multiply(u.uGeo.value.clone().transpose()).multiply(geo)
    const s = this.stand(now), far = from ? from.at.length() : s.far
    c.fov = from?.fov ?? s.fov; c.aspect = width / height; c.up.set(0, 0, 1)
    if (from) { c.position.copy(this.spin(from.at.clone(), -turn)); c.up.copy(this.spin(from.up.clone(), -turn)); c.lookAt(this.spin(from.ahead.clone(), -turn).add(c.position)) } else { c.position.copy(s.at); c.lookAt(s.look) }
    c.near = Math.min(far * 0.02, Math.max(0.004, (far - 1) * 0.15)); c.far = far + 260; c.setViewOffset(width, height, (-now.at.x * width) / 2, (now.at.y * height) / 2, width, height); c.updateMatrixWorld()
  }
  draw(gl: T.WebGLRenderer) { gl.render(this.scene, this.camera) }
  dispose() { this.things.forEach(t => t.dispose()) }
}
