/**
 * The ropes. A real spindle has about six thousand; a computer draws them all, a phone every third one.
 * Free ends grow and snap back at the measured rates; the ropes tied to hooks follow the chromosomes.
 */
import * as T from 'three'
import { lens, optics } from './glass'
import { FULL, ropes, type Mitosis } from './mitosis'

/** Counted in three HeLa cells: 4,884, 8,047 and 5,904. */
export const REAL_ROPES = 6000
const TIED = 92 * FULL, MINE = 8

export class Strings {
  readonly mesh: T.Mesh; readonly count: number
  private long: Float32Array; private grow: Uint8Array; private most: Float32Array; private kind: Float32Array; private attribute: T.InstancedBufferAttribute; private geometry = new T.InstancedBufferGeometry(); private look: T.ShaderMaterial
  readonly own = { uHalf: { value: 6 }, uPoleY: { value: 0 }, uUp: { value: 1 }, uSince: { value: -1e6 }, uGive: { value: 1 }, uMarks: { value: null as T.Texture | null }, uDrawn: { value: 1 }, uAster: { value: 1 }, uPick: { value: -1 }, uDim: { value: 0 }, /** The end of the visitor's own rope, and which pole it comes from; 0 when there is none. */ uHand: { value: new T.Vector4() } }

  constructor(marks: T.Texture, share: number, fine: boolean) {
    const free = Math.round((REAL_ROPES - TIED - MINE) * share) + MINE, count = this.count = TIED + free, segs = fine ? 22 : 16, at: number[] = [], index: number[] = []; this.own.uMarks.value = marks; this.own.uDrawn.value = share
    for (let i = 0; i <= segs; i++) { at.push(i / segs, -1, 0, i / segs, 1, 0); if (i < segs) { const a = i * 2; index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2) } }
    const g = this.geometry; g.setIndex(index); g.setAttribute('position', new T.Float32BufferAttribute(at, 3)); g.instanceCount = count
    let s = 11; const rand = () => (s = (s * 16807) % 2147483647) / 2147483647, seed = new Float32Array(count * 4), kind = this.kind = new Float32Array(count * 2); this.long = new Float32Array(count); this.grow = new Uint8Array(count).fill(1); this.most = new Float32Array(count)
    for (let i = 0; i < count; i++) {
      seed.set([rand(), rand(), rand(), rand()], i * 4)
      if (i < TIED) kind.set([0, i], i * 2)
      else if (i < TIED + MINE) kind.set([3, i], i * 2)
      else { const star = rand() < 0.24; kind.set([star ? 2 : 1, i % 2], i * 2); this.most[i] = star ? 9 : 12.6; this.long[i] = rand() * this.most[i] }
    }
    g.setAttribute('aSeed', new T.InstancedBufferAttribute(seed, 4)); g.setAttribute('aKind', new T.InstancedBufferAttribute(kind, 2)); this.attribute = new T.InstancedBufferAttribute(this.long, 1); this.attribute.setUsage(T.DynamicDrawUsage); g.setAttribute('aLong', this.attribute)
    this.look = new T.ShaderMaterial({ glslVersion: T.GLSL3, side: T.DoubleSide, transparent: true, depthTest: false, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.OneFactor, blendDstAlpha: T.OneMinusSrcAlphaFactor, uniforms: { ...lens, ...this.own }, vertexShader: /* glsl */`${optics}
in vec4 aSeed; in vec2 aKind; in float aLong; uniform sampler2D uMarks; uniform float uHalf, uPoleY, uUp, uSince, uGive, uDrawn, uAster, uPick, uDim; uniform vec4 uHand; out vec4 vColour; out float vAcross, vDepth, vSoft;
vec3 pole(float side) { return vec3(side * uHalf, uPoleY, 0.); }
vec3 ball(vec2 s) { float z = s.x * 2. - 1., a = s.y * 6.28318, r = sqrt(max(0., 1. - z * z)); return vec3(z, r * cos(a), r * sin(a)); }
vec3 tied(float k, vec3 from, vec3 to) {
  vec3 along = to - from; float bow = smoothstep(.8, 6., abs(along.x)), i = 1. - k; vec3 one = from + vec3(along.x * .30, along.yz * mix(.33, .80, bow)), two = to - vec3(along.x * .34, along.yz * mix(.33, .04, bow)); one.yz += (aSeed.zw - .5) * .5; two.yz += (aSeed.xy - .5) * .35;
  return from * i * i * i + one * 3. * i * i * k + two * 3. * i * k * k + to * k * k * k;
}
vec3 curve(float k) {
  if (aKind.x > 2.5) { vec3 from = pole(uHand.w) + ball(aSeed.xy) * .2, to = uHand.xyz + ball(aSeed.zw) * .07; return mix(from, to, k) + vec3(0., noise(vec3(k * 3., uTime * .8, aSeed.x * 40.)) - .5, noise(vec3(k * 3., uTime * .8, aSeed.y * 40.)) - .5) * .5 * sin(k * 3.1416); }
  if (aKind.x < .5) {
    float hook = floor(aKind.y / ${FULL}.), strand = aKind.y - hook * ${FULL}.; vec4 a = texelFetch(uMarks, ivec2(int(hook), 0), 0), b = texelFetch(uMarks, ivec2(int(hook), 1), 0); float left = floor(aLong + .001), side = strand < left ? -1. : 1.;
    return tied(k, pole(side) + ball(aSeed.xy) * vec3(.30, .34, .34), a.xyz + ball(aSeed.zw) * .13);
  }
  float side = aKind.y < .5 ? -1. : 1.; vec3 from = pole(side) + ball(aSeed.xy) * vec3(.35, .4, .4);
  float far = aLong;
  if (aKind.x < 1.5) {
    // Along the spindle, from one pole across the middle and on towards the other.
    float reach = min(far * mix(.35, 1., uUp), uHalf * 1.93), x = k * reach, u = x / uHalf - 1., r = sqrt(aSeed.x) * (4.9 + .9 * aSeed.w), a = aSeed.y * 6.28318;
    float round = pow(max(0., 1. - u * u), .62), late = smoothstep(60., 460., uSince); r *= round * mix(1., .72 + .15 * aSeed.z, late); r = min(r, radiusAt(side * (uHalf - x)) * .62 * mix(1., .55 + .45 * aSeed.x, late));
    vec3 p = vec3(side * (uHalf - x), cos(a) * r, sin(a) * r); p.yz += (vec2(noise(vec3(x * .45, aSeed.z * 90., 1.)), noise(vec3(x * .45, aSeed.w * 90., 7.))) - .5) * .5 * round; p.y += uPoleY * exp(-x * .8); return p;
  }
  // Around the pole, out to the skin of the cell.
  vec3 way = ball(aSeed.xy); way.x = side * (abs(way.x) * 1.5 - .45); way = normalize(way); float s = k * far; vec3 p = from + way * s; p += (vec3(noise(vec3(s * .3, aSeed.z * 70., 3.)), noise(vec3(s * .3, aSeed.w * 70., 5.)), noise(vec3(s * .3, aSeed.x * 70., 9.))) - .5) * s * .32; return p;
}
void main() {
  float k = position.x; vec3 p = curve(k), q = curve(min(k + .03, 1.)), o = curve(max(k - .03, 0.)); vec4 at = modelViewMatrix * vec4(p, 1.), a = projectionMatrix * modelViewMatrix * vec4(o, 1.), b = projectionMatrix * modelViewMatrix * vec4(q, 1.);
  vec2 way = b.xy / b.w * uPixels - a.xy / a.w * uPixels; way = length(way) > .001 ? normalize(way) : vec2(1., 0.);
  float z = -at.z, soft = spread(z), thin = max(uScale * .034 / z, 1.15), wide = thin + soft * 1.7, bright = thin / wide; vSoft = clamp(soft / 2., 0., 1.);
  vec4 clip = projectionMatrix * at; clip.xy += vec2(-way.y, way.x) * position.y * (wide * .5 + .7) / uPixels * 2. * clip.w; gl_Position = clip; vAcross = position.y * (wide * .5 + .7) / (wide * .5); vDepth = z;
  // Silk shines where it runs across the light.
  vec3 t = normalize((modelViewMatrix * vec4(q - o, 0.)).xyz), h = normalize(vec3(-.35, .75, .9)); float sheen = pow(clamp(1. - dot(t, h) * dot(t, h), 0., 1.), 9.);
  float shade = clamp(.5 + (uFocus - z) * .055, 0., 1.), own = aSeed.z; vec3 dark = vec3(.46, .16, .13), pale = vec3(1.10, .66, .30), c = mix(dark, pale, shade) * (.42 + .95 * sheen); float near = exp(-length(p - pole(p.x < 0. ? -1. : 1.)) * .55); c += vec3(1., .62, .26) * near * .35;
  float alpha;
  if (aKind.x > 2.5) { alpha = abs(uHand.w) * .85; c = vec3(1.5, 1.05, .5) * (1. + 1.4 * smoothstep(.9, 1., k)); }
  else if (aKind.x < .5) {
    float hook = floor(aKind.y / ${FULL}.), strand = aKind.y - hook * ${FULL}., n = texelFetch(uMarks, ivec2(int(hook), 0), 0).w; alpha = strand < n ? .34 + .26 * aSeed.x : 0.; c *= 1.35; float mine = uPick < 0. ? 1. : step(abs(floor(hook * .5) - uPick), .25); alpha *= mix(1. - uDim, 1., mine) * uGive;
  } else {
    float few = .30 / max(uDrawn, .12); alpha = min(.5, (.010 + .26 * pow(own, 14.)) * mix(.8, few, .35)) * uGive * (1. - uDim * .6);
    if (aKind.x < 1.5) { alpha *= smoothstep(0., .25, uUp); float mid = exp(-p.x * p.x * .7) * smoothstep(150., 600., uSince); alpha *= 1. + mid * 2.2 * step(.35, aSeed.x); alpha *= 1. - smoothstep(620., 2100., uSince) * smoothstep(1.2, 3.5, abs(p.x)) * .9; }
    else { float r = radiusAt(p.x) - length(p.yz / uFlat.yz) - .25; alpha *= smoothstep(0., .5, r) * uAster * 2.6; }
    // The growing end is a touch brighter.
    alpha *= 1. + 1.6 * smoothstep(.94, 1., k) * step(.05, own);
  }
  vColour = vec4(c, alpha * bright * smoothstep(0., .04, k));
}`, fragmentShader: /* glsl */`${optics} in vec4 vColour; in float vAcross, vDepth, vSoft; out vec4 oColour;
void main() { if (vColour.a < .0004) discard; float d = eye(texelFetch(uSolid, ivec2(gl_FragCoord.xy), 0).r); float seen = smoothstep(-.12, .12, d - vDepth), edge = abs(vAcross), a = vColour.a * seen * mix(smoothstep(1.35, .75, edge), exp(-edge * edge * 2.2) * 1.25, vSoft); oColour = vec4(vColour.rgb * a, a * .55); }` })
    this.mesh = new T.Mesh(g, this.look); this.mesh.frustumCulled = false; this.mesh.renderOrder = 3
  }

  /** Lets every free end live on for some seconds of the cell's time, and ties the rest as the moment says. */
  step(dt: number, held: ArrayLike<number>) {
    const { long, grow, most, count } = this; const parts = Math.max(1, Math.ceil(dt / 4)), d = dt / parts, snap = 1 - Math.exp(-ropes.snap * d), save = 1 - Math.exp(-ropes.save * d)
    for (let i = 0; i < TIED; i++) long[i] = held[Math.floor(i / FULL) * 2]
    for (let n = 0; n < parts; n++) for (let i = TIED + MINE; i < count; i++) {
      if (grow[i]) { long[i] += ropes.grow * d; if (long[i] > most[i] || Math.random() < snap) grow[i] = 0 }
      else { long[i] -= ropes.shrink * d; if (long[i] < 0.3) { long[i] = 0.3; grow[i] = 1 } else if (Math.random() < save) grow[i] = 1 }
    }
    this.attribute.needsUpdate = true
  }
  dispose() { this.geometry.dispose(); this.look.dispose() }
}
export type { Mitosis }
