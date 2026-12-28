/** The house itself: baked light, live sun, and a few materials worth looking at closely. Geometry comes from tools/building.py. */
import * as T from 'three'
import type { BuildingData } from './data'
import { INK } from './light'
import { lightGLSL, SUN, toneGLSL, type Uniforms } from './light'

const vertexGLSL = /* glsl */`
in vec3 tone; in vec2 kind; in vec3 tint; in vec2 patch_;
#ifdef LIFT
in vec3 place;
#endif
out vec3 vP, vN, vC, vT; out vec2 vL; flat out ivec2 vK; out float vH;
void main() {
  vP = position; vH = 0.; if (int(kind.x + .5) == 8 && vP.y < -10.) vP.y = -70.; // the ground has no end
#ifdef LIFT
  vP.xy += place.xy; vH = position.y;
#endif
  vN = normal; vC = pow(tone, vec3(2.2)); vT = tint * 2.; vL = patch_; vK = ivec2(kind + .5);
  gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
}`
const fragmentGLSL = /* glsl */`precision highp float; precision highp int; precision highp sampler2DShadow;
${lightGLSL} ${toneGLSL}
uniform sampler2D uBaked;
in vec3 vP, vN, vC, vT; in vec2 vL; flat in ivec2 vK; in float vH; out vec4 pixel;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float line_(float v, float w) { float d = abs(fract(v - .5) - .5), a = fwidth(v); return (1. - smoothstep(w, w + a * 1.3, d)) * clamp(w / max(a, 1e-5) * 2.2, 0., 1.); }
/** What a polished floor shows: the bright windows behind, and any lift standing there. */
vec3 mirror(vec3 p, vec3 r, float base) {
  vec3 c = vec3(0.); if (r.z > -.02) return c;
  if (abs(p.x) < 5.1) {
    float s = (-3.95 - p.z) / r.z; if (s < 0.) return c; vec3 h = p + r * s; c = vec3(.05, .085, .07);
    for (int i = 0; i < 3; i++) { float x = abs(h.x - float(i - 1) * 2.9); c = mix(c, CAR * 1.5 * uCars[i].z, smoothstep(1.02, .86, x) * smoothstep(-.02, .1, h.y - uCars[i].x) * smoothstep(2.4, 2.2, h.y - uCars[i].x)); }
    return c;
  }
  float s = (-6. - p.z) / r.z; vec3 h = p + r * s; float y = h.y - base, sill = base < 1. ? .35 : .82, w = abs(fract((abs(h.x) - 5.) / 2.2) - .5);
  return mix(vec3(.34, .28, .22), vec3(1.25, 1.12, .92), smoothstep(sill - .05, sill + .05, y) * smoothstep(.44, .40, w));
}
void main() {
  vec3 n = normalize(vN), v = normalize(cameraPosition - vP), c = vC; int m = vK.x, f = vK.y;
  if (m == 5) { pixel = vec4(vec3(.110, .157, .145) + .012 * noise(vP.xy * 1.7), 1.); return; }
  if (m == 8) { // the ground, cut
    float g = noise(vP.xy * vec2(.5, 7.)) * .6 + noise(vP.xy * vec2(2.3, 21.)) * .4, deep = smoothstep(-.4, -7., vP.y); vec2 q = vP.xy / vec2(.62, .5), id = floor(q), o = fract(q) - .5 - (vec2(hash(id), hash(id + 4.)) - .5) * .5;
    float r = .10 + .16 * hash(id + 8.), stone = step(.80 + deep * .1, hash(id + 2.)) * smoothstep(r, r - .05, length(o * vec2(1., 1.25)));
    vec3 e = mix(vec3(.24, .145, .095), vec3(.085, .055, .042), deep) * (.86 + g * .28); pixel = vec4(develop(mix(e, e * 1.7 + .02, stone * .7)), 1.); return;
  }
  bool leaf = m == 7; if (!gl_FrontFacing) { if (!leaf) discard; n = -n; }
  vec2 baked = pow(vec2(texture(uBaked, vec2(vL.x, vL.y * .5 + .5)).r, texture(uBaked, vec2(vL.x, vL.y * .5)).r), vec2(2.2)) * vec2(2., 3.);
  float base = f == 0 ? 0. : 5. + 3.6 * float(f - 1), gloss = 0.; vec3 shine = vec3(0.);
#ifdef LIFT
  if (m == 6) { pixel = vec4(1., .93, .78, 1.); return; }
  if (m == 10) shine = CAR * .25 * pow(1. - abs(dot(n, v)), 2.);
  pixel = vec4(develop(c * (CAR * baked.y * 1.25 + vec3(.05, .045, .04) + shine)), 1.); return;
#else
  if (m == 6) { float on = f > 7 ? 1. : lampsAt(vP.x, f); pixel = vec4(develop(mix(vec3(.55, .52, .46), vec3(2.6, 2.05, 1.35), on)), 1.); return; }
  if (m == 9) { // inside a shaft: dark, until a lift comes by
    int i = clamp(int(vP.x / 2.9 + 1.5), 0, 2); float d = max(0., abs(vP.y - uCars[i].x - 1.2) - 1.1), g = exp(-d * .85) * .85 + exp(-d * .22) * .10;
    float brick = line_(vP.y / .30, .035) * .3;
    pixel = vec4(develop(c * (1. - brick) * (vec3(.030, .036, .036) + CAR * g * uCars[i].z * (n.y > .5 ? .5 : 1.) * .9)), 1.); return;
  }
  if (m == 1) { // glazed tiles, upright
    vec2 q = vP.xy / vec2(.115, .345); if (abs(n.x) > .5) q.x = vP.z / .115; vec2 id = floor(q); float h = hash(id), joint = max(line_(q.x, .035), line_(q.y, .012)), far = clamp(fwidth(q.x) * 1.4, 0., 1.);
    c *= mix(.80 + h * .42, 1., far * .75); c = mix(c, c * vec3(.86, 1.04, 1.10), hash(id + 9.) * .6 * (1. - far)); c = mix(c, c * .45, joint * .8);
    vec2 e = (fract(q) - .5) * vec2(.10, .05) + (vec2(hash(id + 3.), hash(id + 5.)) - .5) * .10 * (1. - far); vec3 r = reflect(-v, normalize(n + vec3(e, 0.)));
    shine = mix(vec3(.95, .80, .62), vec3(.55, .72, .80), smoothstep(-.12, .22, r.y)) * (.045 + .30 * pow(1. - max(0., dot(n, v)), 4.)) * (1. - joint) * (1. + 1.4 * smoothstep(.02, .09, e.y + e.x * .4));
  } else if (m == 2 && n.y > .9) { float p = vP.z / .16, id = floor(p), l = vP.x / 1.9 + hash(vec2(id, 1.)) * 7.; c *= .86 + .28 * hash(vec2(id, floor(l))); c *= 1. - .35 * max(line_(p, .03), line_(l, .003)); gloss = .5; }
  else if (m == 2) c *= .93 + .14 * noise(vec2(vP.x * 3. + vP.y * .6, vP.y * 26. + vP.z * 9.));
  else if (m == 3) { vec2 q = n.y > .5 ? vP.xz : vP.xy; float k = 1. - clamp(fwidth(q.x) * 26., 0., 1.), s = hash(floor(q * 34.)); c *= 1. + k * (s > .9 ? -.42 : s < .1 ? .16 : 0.); if (n.y > .5) { c *= 1. - .22 * max(line_(q.x / 1.45, .004), line_(q.y / 1.45, .004)); gloss = 1.; } }
  else if (m == 4) { vec2 q = floor(vP.xz / .5); c *= .92 + .12 * mod(q.x + q.y, 2.) + .05 * hash(q); }
  else if (m == 10) { vec3 r = reflect(-v, n); shine = c * (mix(vec3(1., .8, .55), vec3(.7, .85, .95), smoothstep(-.1, .5, r.y)) * (.35 + .5 * smoothstep(.0, .8, abs(r.x) + r.y))) ; c *= .62; }
  else if (m == 11) { c *= .95 + .1 * noise(vP.xz * 2.); c *= 1. - .12 * max(line_(vP.x / 1.2, .008), line_(vP.z / 1.2, .008)); }
  vec3 light = vT * baked.x * 1.22 + LAMP * baked.y * (f > 7 ? (f == 8 && abs(vP.x) < 5.3 ? .8 : 0.) : lampsAt(vP.x, f)) * 1.15;
  float d = dot(n, uSunAt);
  if (leaf) { float s = sunlit(vP, n * sign(d)); light += uSunLight * abs(d) * s * (d > 0. ? .9 : .75); if (d < 0.) c *= vec3(1.15, 1.2, .7); }
  else if (d > 0.) light += uSunLight * d * sunlit(vP, n);
  light += spill(vP, n);
  if (gloss > 0. && n.y > .9) { vec3 r = reflect(-v, normalize(n + vec3((noise(vP.xz * vec2(9., 3.)) - .5) * .012, 0., 0.))); float k = .04 + .96 * pow(1. - max(0., dot(n, v)), 5.); shine += mirror(vP, r, base) * k * gloss * .85; }
  pixel = vec4(develop(c * light + shine), 1.);
#endif
}`

/** Light that hangs in the lobby air, bay by bay. */
function beams() {
  const at: number[] = [], uv: number[] = [], index: number[] = [], [sx, sy, sz] = SUN.toArray()
  const slice = (x: number, y0: number, y1: number, strong: number) => {
    // Down to the floor, or to the side of the lift core.
    const reach = (y: number) => { const down = (y - .02) / -sy, core = (-5 - x) / sx, z = -6 + core * sz; return x < -5 && z < -3.9 ? Math.min(down, core) : x < -5 ? down : Math.min(down, (11.5 - x) / sx) }
    const i = at.length / 3, a = reach(y0), b = reach(y1)
    for (const [y, s] of [[y0, 0], [y1, 0], [y1, b], [y0, a]]) at.push(x + sx * s, y + sy * s, -6 + sz * s)
    uv.push(0, 0, strong, 1, 0, strong, 1, b / 12, strong, 0, a / 12, strong); index.push(i, i + 1, i + 2, i, i + 2, i + 3)
  }
  // Two panes to a window, and the dark of the frame between them.
  for (const [from, strong] of [[-11.6, 1], [5, .55]]) for (let k = 0; k < 3; k++) for (const pane of [.30, 1.18]) for (let j = 0; j < 2; j++) { const x = from + k * 2.2 + pane + .36 * j; slice(x, .42, 4.05, strong) }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(at, 3)); g.setAttribute('uv3', new T.Float32BufferAttribute(uv, 3)); g.setIndex(index); return g
}

export class Building {
  readonly solid: T.Mesh; readonly lifts: T.Mesh; readonly beams: T.Mesh; readonly shadow: T.Mesh; readonly place: T.InstancedBufferAttribute
  private bin: { dispose(): void }[] = []
  constructor(data: BuildingData, baked: T.Texture, shared: Uniforms) {
    const uniforms = { ...shared, uBaked: { value: baked } }
    const share = (g: T.BufferGeometry, from: number, to: number) => {
      const v = (k: number) => k * 4
      const cut = <A extends T.TypedArray>(a: A, n: number) => a.slice(v(from) * n, v(to) * n) as A
      g.setAttribute('position', new T.BufferAttribute(cut(data.position, 3), 3)); g.setAttribute('normal', new T.BufferAttribute(cut(data.normal, 4), 4, true)); g.setAttribute('tone', new T.BufferAttribute(cut(data.color, 4), 4, true))
      g.setAttribute('patch_', new T.BufferAttribute(cut(data.uv, 2), 2, true)); g.setAttribute('kind', new T.BufferAttribute(cut(data.kind, 2), 2)); g.setAttribute('tint', new T.BufferAttribute(cut(data.tint, 4), 4, true))
      const index = new Uint32Array((to - from) * 6); for (let i = 0; i < index.length; i++) index[i] = data.index[from * 6 + i] - from * 4
      g.setIndex(new T.BufferAttribute(index, 1)); this.bin.push(g); return g
    }
    const material = (lift: boolean) => { const m = new T.ShaderMaterial({ glslVersion: T.GLSL3, uniforms, vertexShader: vertexGLSL, fragmentShader: fragmentGLSL, side: T.DoubleSide, defines: lift ? { LIFT: 1 } : {} }); this.bin.push(m); return m }
    this.solid = new T.Mesh(share(new T.BufferGeometry(), 0, data.car), material(false))
    const g = share(new T.InstancedBufferGeometry(), data.car, data.quads) as T.InstancedBufferGeometry; this.place = new T.InstancedBufferAttribute(new Float32Array(9), 3).setUsage(T.DynamicDrawUsage); g.setAttribute('place', this.place); g.instanceCount = 3
    this.lifts = new T.Mesh(g, material(true)); this.lifts.frustumCulled = this.solid.frustumCulled = false
    this.shadow = new T.Mesh(this.solid.geometry, new T.MeshBasicMaterial({ side: T.DoubleSide })); this.shadow.frustumCulled = false; this.bin.push(this.shadow.material as T.Material)
    // What the house stands on, cut like everything else.
    const under = new T.BufferGeometry(), corners: number[] = [], bar = (x0: number, x1: number, y0: number, y1: number) => corners.push(x0, y0, .02, x1, y0, .02, x1, y1, .02, x0, y0, .02, x1, y1, .02, x0, y1, .02)
    bar(-11.9, 11.9, -.95, -.4); bar(-11.7, 11.7, -.5, -.03); for (const x of [-11.2, -7.6, -4.35, -1.45, 1.45, 4.35, 7.6, 11.2]) { bar(x - .3, x + .3, -9.5, -.9); bar(x - .55, x + .55, -1.5, -.9) }
    under.setAttribute('position', new T.Float32BufferAttribute(corners, 3)); this.solid.add(new T.Mesh(under, new T.MeshBasicMaterial({ color: new T.Color().setRGB(...INK) }))); this.bin.push(under)
    this.beams = new T.Mesh(beams(), new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { uTime: shared.uTime }, vertexShader: 'attribute vec3 uv3; varying vec3 vU, vP; void main() { vU = uv3; vP = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }', fragmentShader: `varying vec3 vU, vP; uniform float uTime;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      void main() { float e = smoothstep(0., .10, vU.x) * smoothstep(1., .90, vU.x), far = 1. - smoothstep(.0, 1.05, vU.y);
        // Everything that lies along one ray has the same q, so the light of all the windows falls into the same slanting streaks.
        float q = vP.y + vP.x * .45, ray = smoothstep(.36, .66, noise(vec2(q * 2.1, uTime * .05))) * (.7 + .3 * noise(vec2(q * 9., 4.))), dust = .75 + .5 * noise(vP.xy * vec2(1.1, 1.6) + vec2(uTime * .06, -uTime * .02));
        gl_FragColor = vec4(vec3(1., .76, .47) * e * (.30 + .70 * far) * (.12 + .88 * ray) * dust * vU.z * .085, 1.); }` })); this.beams.renderOrder = 6; this.bin.push(this.beams.geometry, this.beams.material as T.Material)
    // The lobby's tall windows hold back a little of the bright street, or the sunbeams would drown in it.
    const glass = new T.BufferGeometry(), pane = (x0: number, x1: number) => [x0, .3, -6.3, x1, .3, -6.3, x1, 4.4, -6.3, x0, .3, -6.3, x1, 4.4, -6.3, x0, 4.4, -6.3]; glass.setAttribute('position', new T.Float32BufferAttribute([...pane(-11.8, -5.05), ...pane(5.05, 11.8)], 3))
    const window_ = new T.Mesh(glass, new T.MeshBasicMaterial({ color: new T.Color().setRGB(.40, .40, .34), transparent: true, opacity: .42, depthWrite: false })); window_.renderOrder = 1; this.solid.add(window_); this.bin.push(glass, window_.material as T.Material)
  }
  dispose() { this.bin.forEach(x => x.dispose()) }
}
