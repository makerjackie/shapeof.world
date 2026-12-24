/** The chromosomes: 92 copies, each one a thread that starts out long, thin and tangled and ends up as a short thick rod. */
import * as T from 'three'
import { lens, optics } from './glass'
import { HOOK, type Chain } from './mitosis'
import type { Moment } from './life'

const WIDE = 20
/** Knobbly skin: packed loops, as seen in electron microscope pictures of chromosomes. One tile, 2.2 µm across. */
function skin(size = 256) {
  let s = 5; const rand = () => (s = (s * 16807) % 2147483647) / 2147483647, h = new Float32Array(size * size)
  for (const [count, low, high, tall] of [[260, 0.045, 0.085, 1], [1500, 0.016, 0.034, 0.45]]) for (let i = 0; i < count; i++) {
    const x = rand() * size, y = rand() * size, r = (low + rand() * (high - low)) * size, flat = 0.75 + rand() * 0.5
    for (let v = Math.floor(y - r); v <= y + r; v++) for (let u = Math.floor(x - r); u <= x + r; u++) { const d = (((u - x) * flat) ** 2 + ((v - y) / flat) ** 2) / (r * r); if (d >= 1) continue; const at = ((v + size) % size) * size + (u + size) % size, k = Math.sqrt(1 - d) * tall * (r / size / high); if (tall === 1) h[at] = Math.max(h[at], k); else h[at] += k * 0.22 }
  }
  const data = new Uint8Array(size * size * 4); for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const g = (u: number, v: number) => h[((y + v + size) % size) * size + (x + u + size) % size], i = (y * size + x) * 4; data[i] = Math.min(255, g(0, 0) * 205); data[i + 1] = 128 + Math.max(-127, Math.min(127, (g(1, 0) - g(-1, 0)) * 420)); data[i + 2] = 128 + Math.max(-127, Math.min(127, (g(0, 1) - g(0, -1)) * 420)); data[i + 3] = 255 }
  const t = new T.DataTexture(data, size, size, T.RGBAFormat); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t
}
const floats = (w: number, h: number) => { const data = new Float32Array(w * h * 4), texture = new T.DataTexture(data, w, h, T.RGBAFormat, T.FloatType); return { data, texture } }

/** One hue for each kind of chromosome, from amber through coral and rose to violet. Its two partners share it. */
export function dye(kind: number, out = new T.Color()) { const k = (kind * 0.618034 + 0.12) % 1, stops = [[0.075, 0.95, 0.66], [0.025, 0.95, 0.68], [0.965, 0.88, 0.70], [0.90, 0.70, 0.68], [0.79, 0.68, 0.72]], at = k * 4, i = Math.min(3, Math.floor(at)), f = at - i, a = stops[i], b = stops[i + 1]; let from = a[0], to = b[0]; if (from - to < -0.5) from += 1; if (to - from < -0.5) to += 1; return out.setHSL((from + (to - from) * f) % 1, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f, T.SRGBColorSpace) }

export class Yarn {
  readonly group = new T.Group()
  readonly beads = floats(WIDE, 92); private sides = floats(WIDE, 92); private marks = floats(92, 2)
  /** 0 a loose ball of thread, 1 packed. */
  readonly own = { uBeads: { value: this.beads.texture }, uSides: { value: this.sides.texture }, uMarks: { value: this.marks.texture }, uSkin: { value: skin() }, uPack: { value: 1 }, uSwell: { value: 1 }, uDim: { value: 0 } }
  readonly chains: Chain[]
  private normals: Float32Array; private things: { dispose(): void }[] = []
  /** Where each chromosome is, and which are to be marked out. */
  readonly hooks: Float32Array = this.marks.data

  constructor(chains: Chain[], fine: boolean) {
    this.chains = chains; this.normals = new Float32Array(92 * 3).fill(0.577)
    const rings = fine ? 150 : 96, round = fine ? 12 : 8, caps = 5, rows = rings + caps * 2 + 1, at = new Float32Array(rows * (round + 1) * 3), index: number[] = []
    for (let i = 0, k = 0; i < rows; i++) for (let j = 0; j <= round; j++, k += 3) { const c = i < caps ? i / caps - 1 : i > rings + caps ? (i - rings - caps) / caps : 0; at[k] = Math.min(1, Math.max(0, (i - caps) / rings)); at[k + 1] = j / round; at[k + 2] = c; if (i < rows - 1 && j < round) { const a = i * (round + 1) + j, b = a + round + 1; index.push(a, a + 1, b, a + 1, b + 1, b) } }
    const tube = new T.InstancedBufferGeometry(); tube.setIndex(index); tube.setAttribute('position', new T.BufferAttribute(at, 3)); tube.instanceCount = 92
    const about = new Float32Array(92 * 4), hue = new Float32Array(92 * 3), c = new T.Color(); chains.forEach((n, i) => { about.set([i, n.count, n.waist, n.chromosome * 7.13 % 6.28], i * 4); dye(n.kind, c); hue.set([c.r, c.g, c.b], i * 3) })
    tube.setAttribute('aChain', new T.InstancedBufferAttribute(about, 4)); tube.setAttribute('aHue', new T.InstancedBufferAttribute(hue, 3))
    const look = new T.ShaderMaterial({ glslVersion: T.GLSL3, uniforms: { ...lens, ...this.own }, vertexShader: /* glsl */`${optics}
in vec4 aChain; in vec3 aHue; uniform sampler2D uBeads, uSides, uSkin; uniform float uPack, uSwell; out vec3 vN, vAt, vHue, vT, vB; out vec2 vSkin; out float vShare, vRow, vNear, vMine;
vec3 bead(float i) { return texelFetch(uBeads, ivec2(int(clamp(i, 0., aChain.y - 1.)), int(aChain.x)), 0).xyz; }
vec3 side(float i) { return texelFetch(uSides, ivec2(int(clamp(i, 0., aChain.y - 1.)), int(aChain.x)), 0).xyz; }
vec3 spine(float u) {
  float i = clamp(floor(u), 0., aChain.y - 2.), f = u - i; vec3 a = bead(i), b = bead(i + 1.), z = i < .5 ? a * 2. - b : bead(i - 1.), c = i > aChain.y - 2.5 ? b * 2. - a : bead(i + 2.);
  return .5 * (2. * a + (b - z) * f + (2. * z - 5. * a + 4. * b - c) * f * f + (3. * a - z - 3. * b + c) * f * f * f);
}
// While it is loose, the thread wanders far off the line that it will become.
vec3 thread(float u, vec3 n, vec3 b, vec3 t) {
  float loose = 1. - uPack, s = aChain.w + aChain.x * 1.7, wide = loose * (.55 + .4 * loose);
  vec3 way = vec3(sin(u * 4.1 + s * 3.) + .55 * sin(u * 9.3 + s * 5.), cos(u * 4.7 + s * 2.) + .55 * cos(u * 8.1 + s * 7.), .8 * sin(u * 5.9 + s));
  return spine(u) + (n * way.x + b * way.y + t * way.z) * wide;
}
void main() {
  float n = aChain.y, u = position.x * (n - 1.), i = clamp(floor(u), 0., n - 2.), f = u - i; vec3 t0 = normalize(spine(min(u + .1, n - 1.)) - spine(max(u - .1, 0.)));
  vec3 s = mix(side(i), side(i + 1.), f); s = normalize(s - t0 * dot(s, t0)); vec3 b0 = cross(t0, s);
  vec3 p = thread(u, s, b0, t0), t = normalize(thread(u + .06, s, b0, t0) - thread(u - .06, s, b0, t0)); s = normalize(s - t * dot(s, t)); vec3 b = cross(t, s);
  float r = mix(.10, .345, smoothstep(.0, 1., uPack)) * uSwell, near = abs(u - aChain.z) , waist = 1. - .34 * uPack * exp(-near * near * 2.2);
  float cap = position.z, angle = position.y * 6.28318; r *= waist * sqrt(max(0., 1. - cap * cap)); p += t * cap * mix(.10, .33, uPack) * uSwell;
  vec2 skin = vec2(u * .25 + aChain.x * .37 + cap * .15, position.y + aChain.x * .21); float bump = textureLod(uSkin, skin, 1.).r; vec3 out0 = s * cos(angle) + b * sin(angle);
  p += out0 * (r + (bump - .45) * .12 * uPack * (1. - cap * cap) * uSwell); vec4 at = modelViewMatrix * vec4(p, 1.);
  vN = normalMatrix * normalize(out0 * max(.02, sqrt(1. - cap * cap)) + t * cap); vT = normalMatrix * t; vB = normalMatrix * cross(out0, t); vAt = at.xyz; vHue = aHue; vSkin = skin; vShare = u / (n - 1.); vRow = aChain.x; vNear = near; vMine = texelFetch(uBeads, ivec2(0, int(aChain.x)), 0).w; gl_Position = projectionMatrix * at;
}`, fragmentShader: /* glsl */`uniform sampler2D uSkin; uniform float uPack, uDim; in vec3 vN, vAt, vHue, vT, vB; in vec2 vSkin; in float vShare, vRow, vNear, vMine; out vec4 oColour;
void main() {
  vec3 bump = texture(uSkin, vSkin).rgb, n = normalize(vN), v = normalize(-vAt); vec2 g = (bump.gb - .5) * 2.; n = normalize(n - (normalize(vT) * g.x + normalize(vB) * g.y) * mix(.25, .95, uPack));
  float nv = clamp(dot(n, v), 0., 1.), key = clamp(dot(n, normalize(vec3(-.45, .75, .5))) * .62 + .38, 0., 1.), back = clamp(dot(n, normalize(vec3(.7, .25, -.75))), 0., 1.), high = pow(clamp(dot(n, normalize(vec3(-.35, .8, 1.1))), 0., 1.), 26.);
  float rim = pow(1. - nv, 3.), deep = smoothstep(.08, .75, bump.r);
  vec3 c = pow(vHue, vec3(1.35)) * mix(vec3(.55, .30, .62), vec3(1.), deep);
  vec3 lit = c * (.10 + key * key * 1.05) + c * vec3(1.1, .7, 1.) * (1. - nv) * .22;
  lit += rim * vec3(.62, .72, 1.05) * .55 + back * rim * vec3(1., .75, .6) * .8 + high * vec3(1., .86, .78) * .26 * deep;
  // The thread itself is paler than the packed rod.
  lit = mix(lit * 1.25 + vHue * .05, lit, uPack);
  // Those that are already in place step back a little while others are still to be caught.
  lit = mix(lit, mix(vec3(dot(lit, vec3(.3, .5, .2))) * vec3(.62, .62, .95), lit, .55) * .55, uDim * (1. - vMine)); lit *= 1. + uDim * vMine * .22;
  oColour = vec4(lit, 1.);
}` })
    const mesh = new T.Mesh(tube, look); mesh.frustumCulled = false; this.group.add(mesh); this.things.push(tube, look)

    // Hooks: a small plate on the outside of each waist. Red while nothing holds it, pale gold once it is pulled tight.
    const plate = new T.SphereGeometry(1, 16, 12), hook = new T.InstancedBufferGeometry(); hook.setIndex(plate.index); hook.setAttribute('position', plate.getAttribute('position')); hook.instanceCount = 92; hook.setAttribute('aId', new T.InstancedBufferAttribute(new Float32Array(92).map((_, i) => i), 1))
    const seen = new T.ShaderMaterial({ glslVersion: T.GLSL3, uniforms: { ...lens, ...this.own }, vertexShader: /* glsl */`${optics} in float aId; uniform sampler2D uMarks; uniform float uPack; out vec3 vN; out float vState, vRow;
void main() { vec4 a = texelFetch(uMarks, ivec2(int(aId), 0), 0), b = texelFetch(uMarks, ivec2(int(aId), 1), 0); vec3 d = normalize(b.xyz), e = normalize(cross(d, vec3(.13, .9, .3))), g = cross(d, e); vec3 p = position * vec3(.25, .25, .11) * smoothstep(.45, .95, uPack) * (1. + .35 * step(a.w, .5)); vec4 at = modelViewMatrix * vec4(a.xyz + e * p.x + g * p.y + d * p.z, 1.); vN = normalMatrix * normalize(e * position.x + g * position.y + d * position.z * 2.); vState = b.w; vRow = aId; gl_Position = projectionMatrix * at; }`, fragmentShader: /* glsl */`uniform float uTime; in vec3 vN; in float vState, vRow; out vec4 oColour;
void main() { float l = .55 + .45 * clamp(normalize(vN).z, 0., 1.), beat = .8 + .2 * sin(uTime * 5. + vRow); vec3 c = vState < .5 ? vec3(2.6, .22, .16) * beat : mix(vec3(1.9, .62, .18), vec3(1.55, 1.42, .82), clamp(vState - 1., 0., 1.)); oColour = vec4(c * l, 1.); }` })
    const hooks = new T.Mesh(hook, seen); hooks.frustumCulled = false; this.group.add(hooks); this.things.push(plate, hook, seen)
  }

  /** Lays the threads where the moment says. */
  set(m: Moment, mine?: ReadonlySet<number>) {
    const { chains, normals, beads, sides, marks } = this, { at } = m
    for (let i = 0; i < 92; i++) {
      const c = chains[i], o = i * WIDE * 4; beads.data[o + 3] = mine?.has(c.chromosome) ? 1 : 0; for (let k = 0; k < c.count; k++) { const j = (c.start + k) * 3, q = o + k * 4; beads.data[q] = at[j]; beads.data[q + 1] = at[j + 1]; beads.data[q + 2] = at[j + 2] }
      // The side of the thread is carried along it, and kept from one moment to the next, so that the skin does not swim.
      const w = c.waist, dir = (k: number) => { const a = Math.max(0, k - 1), b = Math.min(c.count - 1, k + 1), x = beads.data[o + b * 4] - beads.data[o + a * 4], y = beads.data[o + b * 4 + 1] - beads.data[o + a * 4 + 1], z = beads.data[o + b * 4 + 2] - beads.data[o + a * 4 + 2], n = Math.hypot(x, y, z) || 1; return [x / n, y / n, z / n] }
      const put = (k: number, from: number[]) => { const t = dir(k), d = from[0] * t[0] + from[1] * t[1] + from[2] * t[2]; let x = from[0] - t[0] * d, y = from[1] - t[1] * d, z = from[2] - t[2] * d, n = Math.hypot(x, y, z); if (n < 0.05) { x = t[1]; y = -t[0]; z = 0.01; n = Math.hypot(x, y, z) } const r = [x / n, y / n, z / n], q = o + k * 4; sides.data[q] = r[0]; sides.data[q + 1] = r[1]; sides.data[q + 2] = r[2]; return r }
      const mid = put(w, [normals[i * 3], normals[i * 3 + 1], normals[i * 3 + 2]]); normals.set(mid, i * 3); let r = mid; for (let k = w + 1; k < c.count; k++) r = put(k, r); r = mid; for (let k = w - 1; k >= 0; k--) r = put(k, r)
    }
    for (let i = 0; i < 92; i++) {
      const c = chains[i], j = (c.start + c.waist) * 3, e = chains[i ^ 1], k = (e.start + e.waist) * 3, away = m.since > m.parts[c.chromosome] + 40; let x = at[j] - at[k], y = at[j + 1] - at[k + 1], z = at[j + 2] - at[k + 2]; const gap = Math.hypot(x, y, z) || 1; x /= gap; y /= gap; z /= gap
      if (away) { x = Math.sign(at[j]) || 1; y = z = 0 } const a = m.held[i * 2], b = m.held[i * 2 + 1], n = a + b
      marks.data.set([at[j] + x * HOOK, at[j + 1] + y * HOOK, at[j + 2] + z * HOOK, n], i * 4); marks.data.set([x, y, z, n === 0 ? 0 : 1 + Math.min(1, m.since > 0 ? 1 : Math.max(0, gap - 0.42) / 0.22)], (92 + i) * 4)
    }
    beads.texture.needsUpdate = sides.texture.needsUpdate = marks.texture.needsUpdate = true
  }
  dispose() { this.things.forEach(t => t.dispose()); [this.beads, this.sides, this.marks].forEach(t => t.texture.dispose()); this.own.uSkin.value.dispose() }
}
