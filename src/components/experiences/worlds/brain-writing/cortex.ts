/**
 * The brain: the measured surface of one volunteer's brain (Amsterdam Open MRI Collection, CC0), glazed like white porcelain
 * whose glaze runs blue-green where it gathers in the folds.
 */
import * as T from 'three'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { open, split } from './mind'
import { room } from './studio'

type Head = { vertices: number; indices: number; box: [number, number, number]; size: number; parts: number[] }
/** Regions of the surface as FreeSurfer named them for this brain, grouped by what they are best known for. */
export type Region = 'none' | 'move' | 'feel' | 'see' | 'hear' | 'speak' | 'plan' | 'space' | 'meaning' | 'balance' | 'alive'
const REGIONS: Region[] = ['none', 'move', 'feel', 'see', 'hear', 'speak', 'plan', 'space', 'meaning', 'balance', 'alive']

export class Cortex {
  readonly mesh: T.Mesh<T.BufferGeometry, T.ShaderMaterial>
  readonly uniforms: Record<string, T.IUniform> = { uAmber: { value: 0 }, uPick: { value: -1 }, uLit: { value: 0 }, uShow: { value: 1 }, uLamp: { value: 0 }, uReach: { value: 11.5 } }
  private regions: Uint8Array
  static async read(bytes: ArrayBuffer) { await MeshoptDecoder.ready; return new Cortex(bytes) }
  private constructor(bytes: ArrayBuffer) {
    const [head, body] = split<Head>(open(bytes)), n = head.vertices, g = new T.BufferGeometry(); let at = 0
    const part = (k: number) => { const p = body.subarray(at, at + head.parts[k]); at += head.parts[k]; return p }
    const place = new Uint8Array(n * 8), turn = new Uint8Array(n * 4), extra = new Uint8Array(n * 4), index = new Uint8Array(head.indices * 4)
    MeshoptDecoder.decodeVertexBuffer(place, n, 8, part(0)); MeshoptDecoder.decodeVertexBuffer(turn, n, 4, part(1)); MeshoptDecoder.decodeVertexBuffer(extra, n, 4, part(2)); MeshoptDecoder.decodeIndexBuffer(index, head.indices, 4, part(3))
    const p16 = new Uint16Array(place.buffer), pos = new Float32Array(n * 3); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) pos[i * 3 + k] = (p16[i * 4 + k] / 65535) * head.size + head.box[k]
    g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('aTurn', new T.BufferAttribute(new Int8Array(turn.buffer), 4)); g.setAttribute('aExtra', new T.BufferAttribute(extra, 4)); g.setIndex(new T.BufferAttribute(new Uint32Array(index.buffer), 1)); g.computeBoundingSphere()
    this.regions = extra
    this.mesh = new T.Mesh(g, new T.ShaderMaterial({ uniforms: this.uniforms, vertexShader: /* glsl */`attribute vec4 aTurn, aExtra; varying vec3 vN, vP, vO; varying vec2 vWear; varying float vCereb, vPick, vStem, vTint; uniform float uPick;
void main() {
  vec2 e = aTurn.xy / 127.; vec3 n = vec3(e, 1. - abs(e.x) - abs(e.y)); if (n.z < 0.) n.xy = (1. - abs(n.yx)) * vec2(n.x < 0. ? -1. : 1., n.y < 0. ? -1. : 1.);
  vN = normalMatrix * normalize(n); vO = position; vTint = .5 + .5 * sin(position.x * .11 + 1.6 * sin(position.y * .09) + 2. * sin(position.z * .07)); vec4 p = modelViewMatrix * vec4(position, 1.); vP = p.xyz; vWear = aExtra.xy / 255.; float r = mod(aExtra.z, 16.); vCereb = step(8.5, r) * step(r, 9.5); vStem = step(9.5, r); vPick = 1. - step(.5, abs(r - uPick)); gl_Position = projectionMatrix * p;
}`, fragmentShader: /* glsl */`${room}
varying vec3 vN, vP, vO; varying vec2 vWear; varying float vCereb, vPick, vStem, vTint; uniform float uLit, uShow, uLamp, uReach;
float hash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float noise(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mix(hash(i), hash(i + vec3(1., 0., 0.)), f.x), mix(hash(i + vec3(0., 1., 0.)), hash(i + vec3(1., 1., 0.)), f.x), f.y), mix(mix(hash(i + vec3(0., 0., 1.)), hash(i + vec3(1., 0., 1.)), f.x), mix(hash(i + vec3(0., 1., 1.)), hash(i + 1.), f.x), f.y), f.z); }
void main() {
  vec3 n = normalize(vN), v = normalize(-vP); float open = vWear.x, hollow = vWear.y;
  // The cerebellum's leaves are too thin for a 1 mm scan; they are carved here, fanning out from where it joins the brainstem.
  if (vCereb > .5) { vec2 q = vec2(vO.z - 12., vO.y + 38.); float a = atan(q.y, q.x) + .05 * noise(vO * .13) + .012 * noise(vO * .6), w = a * 46., s = fwidth(w), fine = 1. - smoothstep(.5, 1.6, s); float g = abs(fract(w / 6.2832) * 2. - 1.); float cut = smoothstep(.62, 1., g); hollow = mix(hollow, max(hollow, .62 + .3 * cut), .9); open *= 1. - .6 * cut * fine; vec3 up = normalize(dFdx(vP) * dFdx(w) + dFdy(vP) * dFdy(w) + 1e-6); n = normalize(n + up * (fract(w / 6.2832) - .5) * .9 * fine * smoothstep(0., .3, length(q) / 40.)); }
  // Glaze is never quite even.
  vec3 wob = .34 * sin(vO.yzx * 1.35 + 2.1 * sin(vO.zxy * .62 + vec3(0., 1.7, 4.1))); vec3 nn = normalize(n + wob * .1);
  float shade = pow(clamp(open, 0., 1.), .72), pool = clamp(smoothstep(.5, .86, hollow) * .85 + (1. - smoothstep(.0, .62, open)) * .75, 0., 1.);
  vec3 body = mix(vec3(.93, .895, .835), vec3(.84, .885, .835), .4 * vTint); vec3 glaze = mix(vec3(.36, .585, .53), vec3(.10, .25, .245), smoothstep(.35, 1., pool)); vec3 skin = mix(body, glaze, smoothstep(0., .8, pool) * .95); skin = mix(skin, skin * vec3(.96, .95, .92), vCereb);
  float key = dot(n, KEY), wrap = clamp((key + .32) / 1.32, 0., 1.); vec3 lit = vec3(2.5, 2.2, 1.8) * wrap * wrap * mix(.2, 1., shade);
  lit += vec3(.19, .15, .145) * (.55 + .45 * n.y) * shade + vec3(.52, .25, .14) * clamp(dot(n, vec3(.93, .1, -.2)), 0., 1.) * shade + vec3(.10, .05, .035) * clamp(-n.y, 0., 1.) * shade;
  // Light that goes in at one place and comes out next to it warms the edge of every shadow.
  lit += vec3(.16, .055, .03) * smoothstep(-.35, .1, key) * (1. - smoothstep(.1, .55, key)) * shade;
  vec3 c = skin * lit * .78; float f = clamp(1. - dot(nn, v), 0., 1.), fresnel = .042 + .958 * f * f * f * f * f; float seen = smoothstep(.08, .7, open);
  c += max(around(reflect(-v, nn), .03) - .1, 0.) * fresnel * 4.6 * seen + around(reflect(-v, n), .42) * fresnel * 1.1 * seen;
  c = mix(c, c * vec3(1.05, .98, .9), vStem);
  c = mix(c, c * vec3(1.18, .86, .52) + vec3(.10, .055, .012) * shade, vPick * uLit);
  // Close by, the lamp is turned down everywhere but around the arrays.
  float away = length(vO - vec3(-34.2, 46.3, 13.3)); c = mix(c, c * vec3(1., .8, .72) * .045 + c * .955 * exp(-pow(away / uReach, 2.)), uLamp);
  gl_FragColor = vec4(c * uShow, 1.);
}` }))
    this.mesh.frustumCulled = false
  }
  /** The first place a line meets the surface, in the brain's own millimetres. */
  hit(ray: T.Ray): { point: T.Vector3; normal: T.Vector3; region: Region; left: boolean } | null {
    const p = this.mesh.geometry.getAttribute('position').array as Float32Array, ix = this.mesh.geometry.getIndex()!.array, a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), at = new T.Vector3(); let best = Infinity, tri = -1
    for (let i = 0; i < ix.length; i += 3) { a.fromArray(p, ix[i] * 3); if (ray.distanceSqToPoint(a) > 60) continue; b.fromArray(p, ix[i + 1] * 3); c.fromArray(p, ix[i + 2] * 3); if (!ray.intersectTriangle(a, b, c, true, at)) continue; const d = at.distanceToSquared(ray.origin); if (d < best) { best = d; tri = i } }
    if (tri < 0) return null
    a.fromArray(p, ix[tri] * 3); b.fromArray(p, ix[tri + 1] * 3); c.fromArray(p, ix[tri + 2] * 3); const point = ray.at(Math.sqrt(best), new T.Vector3()), r = this.regions[ix[tri] * 4 + 2]; return { point, normal: b.sub(a).cross(c.sub(a)).normalize(), region: REGIONS[r & 15], left: r < 16 }
  }
  light(region: Region | null) { this.uniforms.uPick.value = region ? REGIONS.indexOf(region) : -1 }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose() }
}
