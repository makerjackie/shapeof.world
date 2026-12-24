/**
 * Water molecules in ordinary ice (ice Ih), in ångströms: oxygens 2.76 apart, each holding four others at 109.5 degrees.
 * Seen along the axis they line up in six-sided rings. Two hydrogens sit close to each oxygen and one on every bond.
 */
import * as T from 'three'
import type { Pose } from './ice'
import { dice } from './life'
import { SKY } from './light'

export const BOND = 2.76, SIDE = BOND * Math.sqrt(8 / 3), LAYER = (BOND * 4) / 3
export type Site = { i: number; j: number; n: number; /** 0 or 1: which of the two places in a cell. */ b: 0 | 1 }
/** Where a site is. 0, 0 is the middle of a ring. */
export const placeOf = ({ i, j, n, b }: Site) => {
  const s = (b - 2) / 3, u = i + s, v = j + s, high = (b === 0) === ((n & 1) === 0) ? 1 : -1
  return [SIDE * (u + v / 2), (SIDE * v * Math.sqrt(3)) / 2, n * LAYER + (high * BOND) / 6] as const
}
/** The four molecules a site can hold on to: three in its own sheet, one in the next. */
export function hands({ i, j, n, b }: Site): Site[] {
  const c = (b ^ 1) as 0 | 1, up = (b === 0) === ((n & 1) === 0) ? 1 : -1, s = b ? 1 : -1
  return [{ i, j, n, b: c }, { i: i + s, j, n, b: c }, { i, j: j + s, n, b: c }, { i, j, n: n + up, b }]
}
const id = (s: Site) => `${s.i},${s.j},${s.n},${s.b}`
const coin = (a: number, b: number, c: number) => { let h = Math.imul(a + 71, 374761393) ^ Math.imul(b + 19, 668265263) ^ Math.imul(c + 7, 2147483647); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) & 1 }
/** Which two of the four hands reach out with a hydrogen. Every molecule gives two and takes two, and every bond carries exactly one. */
export function gives({ i, j, n, b }: Site): [boolean, boolean, boolean, boolean] {
  // Bonds 0 and 1 form zigzag chains along i; each chain points one way or the other. Bond 2 and the bond to the next sheet settle the rest.
  const chain = coin(0, j, n), across = b ? j : j - 1, third = coin(i, across, 3) ^ (n & 1)
  const zero = chain ^ b, one = zero ^ 1, two = third ^ b
  return [zero === 1, one === 1, two === 1, two === 0]
}

const RINGS = 24
export class Net {
  readonly scene = new T.Scene()
  readonly sites: Site[] = []
  /** Molecules on their way. */
  private flying: Array<{ site: Site; at: number; from: T.Vector3; over: T.Vector3 }> = []
  private taken = new Map<string, number>()
  private open = new Map<string, Site>()
  private mesh: T.InstancedMesh
  private look: T.ShaderMaterial
  private born: Float32Array
  private roll = dice(77)
  time = 0
  thrown = 0
  readonly room: number
  constructor(rings: number, readonly sheets: number, light: boolean) {
    this.room = light ? 1500 : 3200
    const quad = new T.PlaneGeometry(2, 2); this.born = new Float32Array(this.room)
    this.look = new T.ShaderMaterial({
      uniforms: { uSun: { value: new T.Vector3(0.12, -0.06, -1).normalize() }, uDusk: { value: 1 }, uTurn: { value: new T.Matrix3() }, uEye: { value: new T.Vector3() }, uLens: { value: new T.Vector2() }, uMiddle: { value: new T.Vector2() }, uUnit: { value: 0.05 }, uTime: { value: 0 }, uShow: { value: 1 }, uShake: { value: 0.05 }, uTop: { value: (sheets - 1) * LAYER + BOND / 6 }, uRing: { value: 0 } },
      vertexShader: /* glsl */`uniform mat3 uTurn; uniform vec3 uEye; uniform vec2 uLens, uMiddle; uniform float uUnit, uTime, uShake, uTop, uRing;
attribute vec4 aHands; attribute float aKind; varying vec3 vRay, vCenter, vB0, vB1, vB2, vB3; varying vec4 vHands; varying float vSize, vLow, vRing;
void main() {
  vec3 at = instanceMatrix[3].xyz; vLow = clamp((uTop - at.z) / 4.6, 0., 2.); vRing = uRing * step(length(at.xy), 2.9) * step(uTop - 1.2, at.z) * step(at.z, uTop + .2);
  float ph = dot(at, vec3(1.7, 2.3, 3.1)); at += uShake * vec3(sin(uTime * 5.1 + ph), sin(uTime * 4.3 + ph * 1.7), sin(uTime * 4.7 + ph * 2.1));
  vec3 c = uTurn * at * uUnit; c.z -= uEye.z; vSize = uUnit * instanceMatrix[0].x; float r = 1.6 * vSize;
  // A square facing the viewer, big enough for the oxygen, its hydrogens and its four hands.
  vec3 f = normalize(c), x = normalize(cross(vec3(0., 1., 0.), f)), y = cross(f, x); vec3 p = c + (x * position.x + y * position.y) * r * 1.1;
  vRay = p; vCenter = c; vHands = aHands; float k = sign(aKind), s = abs(aKind) > 1.5 ? -1. : 1.;
  vB0 = uTurn * vec3(s * .816497, s * .471405, -k / 3.); vB1 = uTurn * vec3(s * -.816497, s * .471405, -k / 3.); vB2 = uTurn * vec3(0., s * -.942809, -k / 3.); vB3 = uTurn * vec3(0., 0., k);
  gl_Position = vec4((p.xy / -p.z) / uLens + uMiddle, 0., 1.); gl_Position.z = clamp((-c.z - r - .05) / 60., 0., 1.) * 2. - 1.;
}`,
      fragmentShader: /* glsl */`${SKY}
uniform float uShow; varying vec3 vRay, vCenter, vB0, vB1, vB2, vB3; varying vec4 vHands; varying float vSize, vLow, vRing;
void ball(vec3 rd, vec3 c, float r, float what, inout float t, inout vec3 n, inout float kind) { float b = dot(rd, c), d = b * b - dot(c, c) + r * r; if (d < 0.) return; float h = b - sqrt(d); if (h < t) { t = h; n = (rd * h - c) / r; kind = what; } }
/** A hand: a thin rod from the molecule to half way to the next one. */
void rod(vec3 rd, vec3 a, vec3 d, float far, float r, inout float t, inout vec3 n, inout float kind) {
  vec3 oa = -a; float rdd = dot(rd, d), oad = dot(oa, d), k = 1. - rdd * rdd, h = dot(oa, rd) - oad * rdd, q = h * h - k * (dot(oa, oa) - oad * oad - r * r); if (q < 0. || k < 1e-5) return;
  float s = (-h - sqrt(q)) / k, y = oad + s * rdd; if (s < t && y > 0. && y < far) { t = s; n = (rd * s - a - d * y) / r; kind = 2.; }
}
float cover(vec3 n, vec3 b) { return 1. - .62 * smoothstep(.35, 1., dot(n, b)); }
void main() {
  vec3 rd = normalize(vRay), n = vec3(0.); float t = 1e6, kind = 0., ro = .9 * vSize, rh = .57 * vSize, reach = .98 * vSize, far = 1.38 * vSize, thin = .13 * vSize;
  ball(rd, vCenter, ro, 0., t, n, kind);
  if (vHands.x > .5) ball(rd, vCenter + vB0 * reach, rh, 1., t, n, kind); if (vHands.y > .5) ball(rd, vCenter + vB1 * reach, rh, 1., t, n, kind); if (vHands.z > .5) ball(rd, vCenter + vB2 * reach, rh, 1., t, n, kind); if (vHands.w > .5) ball(rd, vCenter + vB3 * reach, rh, 1., t, n, kind);
  rod(rd, vCenter, vB0, far, thin, t, n, kind); rod(rd, vCenter, vB1, far, thin, t, n, kind); rod(rd, vCenter, vB2, far, thin, t, n, kind); rod(rd, vCenter, vB3, far, thin, t, n, kind);
  if (t > 1e5) discard;
  // Coloured glass and pearl on a winter evening: cool light from above, the low sun behind.
  vec3 body = kind < .5 ? mix(vec3(.03, .21, .58), vec3(1., .36, .045), vRing) : kind < 1.5 ? vec3(.86, .88, .95) : mix(vec3(.55, .72, .95), vec3(1., .62, .25), vRing);
  float c = clamp(-dot(n, rd), 0., 1.), edge = 1. - c, shade = kind > 1.5 ? .8 : cover(n, vB0) * cover(n, vB1) * cover(n, vB2) * cover(n, vB3); shade *= mix(1., .42, clamp(vLow, 0., 1.));
  vec3 key = normalize(vec3(-.42, .74, .55)), low = normalize(vec3(.62, -.22, -.58)); float lit = clamp((dot(n, key) + .3) / 1.3, 0., 1.);
  vec3 light = body * (vec3(1.5, 1.62, 1.8) * lit * lit * shade + mix(vec3(.10, .10, .22), vec3(.30, .42, .70), n.y * .5 + .5) * shade);
  // Light that has gone through the ball comes out on the far side in its own colour. At the very outline it fades, or the edge would sparkle.
  float deep = mix(1., .4, clamp(vLow, 0., 1.)), calm = smoothstep(.02, .34, c), behind = clamp(dot(n, low) * .5 + .5, 0., 1.);
  vec3 through = kind < .5 ? mix(vec3(.16, .62, 1.25), vec3(1.6, .8, .2), vRing) : kind < 1.5 ? vec3(1.15, .92, .9) : body;
  light += through * behind * behind * deep * (.25 + .75 * edge) * .9; light += vec3(1.7, .85, .5) * edge * edge * clamp(dot(n, low), 0., 1.) * deep * calm;
  vec3 back = reflect(rd, n); light += (.03 + .4 * pow(edge, 4.) * calm) * sky(back) * shade; light += vec3(1., .98, .95) * (pow(clamp(dot(back, key), 0., 1.), 110.) * 2.6 + pow(clamp(dot(back, key), 0., 1.), 14.) * .1) * shade;
  light = mix(light, vec3(.035, .055, .15), clamp(vLow - .1, 0., 1.) * .42);
  float z = -(rd * t).z; gl_FragDepth = clamp(z / 60., 0., 1.); gl_FragColor = vec4(light, 1.) * uShow;
}`, transparent: true, blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, depthTest: true, depthWrite: true,  side: T.DoubleSide,
    })
    this.mesh = new T.InstancedMesh(quad, this.look, this.room); this.mesh.frustumCulled = false; this.mesh.count = 0
    quad.setAttribute('aHands', new T.InstancedBufferAttribute(new Float32Array(this.room * 4), 4)); quad.setAttribute('aKind', new T.InstancedBufferAttribute(new Float32Array(this.room), 1)); this.scene.add(this.mesh)
    for (let n = 0; n < sheets; n++) for (let i = -RINGS; i <= RINGS; i++) for (let j = -RINGS; j <= RINGS; j++) for (const b of [0, 1] as const) if (this.within({ i, j, n, b }, rings)) this.set({ i, j, n, b }, -9)
    this.write()
  }
  /** Inside a six-sided outline of so many rings around the middle of one ring of molecules. */
  private within(s: Site, rings: number) { const t = (s.b - 2) / 3, u = s.i + t, v = s.j + t; return Math.max(Math.abs(u), Math.abs(v), Math.abs(u + v)) < rings }
  private set(s: Site, when: number) {
    if (this.sites.length >= this.room) return; const key = id(s); this.taken.set(key, this.sites.length); this.open.delete(key); this.born[this.sites.length] = when; this.sites.push(s)
    for (const h of hands(s)) if (h.n >= 0 && h.n < this.sheets && !this.taken.has(id(h))) this.open.set(id(h), h)
  }
  /** Friends within reach: the ones it holds, and the ones they hold. */
  private friends(s: Site) { let k = 0; for (const h of hands(s)) { if (this.taken.has(id(h))) k += 1.5; for (const g of hands(h)) if (this.taken.has(id(g)) && id(g) !== id(s)) k += 0.5 } return k }
  get full() { return this.sites.length >= this.room - 4 }
  /** Throws one molecule at a place on the sheet. It slides along until it finds the spot with the most hands to hold. */
  throwAt(x: number, y: number) {
    if (this.full || !this.open.size) return
    let best: Site | null = null, top = -1e9; const out = Math.hypot(x, y)
    for (const s of this.open.values()) { const p = placeOf(s), v = this.friends(s) * 9 - Math.hypot(p[0] - x, p[1] - y) * 0.55 - Math.hypot(p[0], p[1]) * 0.35 + this.roll() * 0.6; if (v > top) { top = v; best = s } }
    if (!best) return
    const p = placeOf(best); this.set(best, this.time + 0.95); this.thrown++
    this.flying.push({ site: best, at: this.time, from: new T.Vector3(x + (x / (out || 1)) * 9 + (this.roll() - 0.5) * 8, y + (y / (out || 1)) * 9 + (this.roll() - 0.5) * 8, 30), over: new T.Vector3((x + p[0]) / 2, (y + p[1]) / 2, p[2] + 6) }); this.write()
  }
  private write() {
    const m = new T.Matrix4(), hand = this.mesh.geometry.getAttribute('aHands') as T.InstancedBufferAttribute, kind = this.mesh.geometry.getAttribute('aKind') as T.InstancedBufferAttribute
    for (let k = this.mesh.count; k < this.sites.length; k++) {
      const s = this.sites[k], p = placeOf(s), g = gives(s), high = (s.b === 0) === ((s.n & 1) === 0) ? 1 : -1
      m.makeTranslation(p[0], p[1], p[2]); this.mesh.setMatrixAt(k, m); kind.setX(k, high * (s.b + 1))
      hand.setXYZW(k, g[0] ? 1 : 0, g[1] ? 1 : 0, g[2] ? 1 : 0, g[3] ? 1 : 0)
    }
    this.mesh.count = this.sites.length; this.mesh.instanceMatrix.needsUpdate = true; hand.needsUpdate = true; kind.needsUpdate = true
  }
  draw(gl: T.WebGLRenderer, camera: T.Camera, pose: Pose, lens: T.Vector2, unit: number, show: number, delta: number, shake: number, ring: number) {
    this.time += delta; const u = this.look.uniforms, m = new T.Matrix4(), v = new T.Vector3()
    for (const f of this.flying) {
      const t = Math.min(1, (this.time - f.at) / 0.95), k = this.taken.get(id(f.site))!, p = placeOf(f.site), e = 1 - (1 - t) ** 2.2, a = (1 - e) ** 2, b = 2 * e * (1 - e), c = e * e
      v.set(f.from.x * a + f.over.x * b + p[0] * c, f.from.y * a + f.over.y * b + p[1] * c, f.from.z * a + f.over.z * b + p[2] * c); m.makeTranslation(v.x, v.y, v.z); this.mesh.setMatrixAt(k, m); this.mesh.instanceMatrix.needsUpdate = true
    }
    this.flying = this.flying.filter(f => this.time - f.at < 1)
    u.uTurn.value.copy(pose.turn); u.uEye.value.set(0, 0, pose.away); u.uLens.value.copy(lens); u.uMiddle.value.set(pose.x, pose.y); u.uUnit.value = unit; u.uTime.value = this.time; u.uShow.value = show; u.uShake.value = shake; u.uRing.value = ring; gl.render(this.scene, camera)
  }
  dispose() { this.mesh.geometry.dispose(); this.look.dispose(); this.mesh.dispose() }
}
