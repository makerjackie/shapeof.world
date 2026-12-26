/** The phone and everything inside it. The shapes come from tools/phone.py; here they get their surface, their place and their ways to fail. */
import * as T from 'three'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'

export const PARTS = ['glass', 'border', 'touch', 'screen', 'oled', 'frame', 'battery', 'board', 'chips', 'bits', 'shield', 'camera', 'lens', 'motor', 'mass', 'motorlid', 'speaker', 'speakercone', 'port', 'cable', 'coil', 'back', 'screws'] as const
export type PartName = (typeof PARTS)[number]
/** Colour, roughness, metal of the tiny blocks, in the order of tools/phone.py. */
const BITS: [number, number, number, number, number][] = [[.68, .53, .38, .42, 0], [.50, .36, .27, .42, 0], [.07, .07, .08, .35, 0], [.92, .66, .16, .45, 0], [.30, .30, .32, .5, .3], [.80, .80, .80, .26, 1], [1, .77, .34, .20, 1], [.045, .046, .05, .48, 0], [.80, .79, .76, .30, 1], [.085, .087, .095, .42, 0]]

/** Soldered things (`piece` above 0) can drop off: each turns about its own middle. */
const vertexHead = /* glsl */`
uniform float uLift, uSpring;
attribute vec4 tone; attribute vec2 look; attribute vec2 spot; varying vec4 vTone; varying vec2 vLook; varying vec2 vSpot; varying vec3 vHere;
#ifdef LOOSE
attribute vec4 middle; uniform float uFall;
mat3 turn(vec3 a, float t) { a = normalize(a); float c = cos(t), s = sin(t), k = 1. - c; return mat3(k * a.x * a.x + c, k * a.x * a.y + s * a.z, k * a.x * a.z - s * a.y, k * a.x * a.y - s * a.z, k * a.y * a.y + c, k * a.y * a.z + s * a.x, k * a.x * a.z + s * a.y, k * a.y * a.z - s * a.x, k * a.z * a.z + c); }
#endif
vec3 toLight(vec3 c) { return mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(.04045, c)); }
`
const fragmentHead = /* glsl */`
varying vec4 vTone; varying vec2 vLook; varying vec2 vSpot; varying vec3 vHere; uniform sampler2D uPaint; uniform float uGone, uLit, uFall, uOptics; uniform vec3 uTint;
float gone3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); vec4 n = vec4(i.x, i.y, i.z, 0.); 
#define H(o) fract(sin(dot(i + o, vec3(12.99, 78.23, 37.72))) * 43758.55)
  return mix(mix(mix(H(vec3(0.)), H(vec3(1., 0., 0.)), f.x), mix(H(vec3(0., 1., 0.)), H(vec3(1., 1., 0.)), f.x), f.y), mix(mix(H(vec3(0., 0., 1.)), H(vec3(1., 0., 1.)), f.x), mix(H(vec3(0., 1., 1.)), H(vec3(1.)), f.x), f.y), f.z); }
float gn(vec2 p) { return gone3(vec3(p, 4.)); }
// The back is polished malachite, the green stone that copper comes from.
vec3 malachite(vec2 p) { vec2 q = p * .42 + vec2(gn(p * .33), gn(p * .33 + 9.)) * 2.1; float r = min(length(q - vec2(-.2, .4)) * 5.2, min(length(q - vec2(2.6, -2.2)) * 4.6, length(q - vec2(.2, 4.4)) * 5.)) + gn(p * 2.) * .5, k = floor(r), f = r - k, a = fract(sin(k * 91.7) * 437.5), w = fwidth(r); float thin = gn(vec2(r * 5., 2.)); return mix(vec3(.10, .62, .50), vec3(1.0, 3.0, 2.3), a * a) * mix(.22, 1., smoothstep(0., .22 + w, f) * smoothstep(1., .86 - w, f)) * (.55 + .75 * thin) * (.88 + .24 * gn(p * 9.)); }
float edgeOf() { return uGone <= 0. ? 1. : gone3(vHere * 2.2) * .7 + gone3(vHere * 7.) * .3 - uGone * 1.04 + .02; }
`
export type Coat = T.MeshStandardMaterial & { marks: { uLift: T.IUniform<number>; uSpring: T.IUniform<number>; uOptics: T.IUniform<number>; uPaint: T.IUniform<T.Texture | null>; uGone: T.IUniform<number>; uLit: T.IUniform<number>; uTint: T.IUniform<T.Color>; uFall: T.IUniform<number> } }
function coat(paint: T.IUniform<T.Texture | null>, loose: boolean): Coat {
  const m = new T.MeshStandardMaterial({ envMapIntensity: 1 }) as Coat; m.marks = { uLift: { value: 0 }, uSpring: { value: 0 }, uOptics: { value: 0 }, uPaint: paint, uGone: { value: 0 }, uLit: { value: 0 }, uTint: { value: new T.Color(1, 1, 1) }, uFall: { value: 0 } }
  if (loose) m.defines = { ...m.defines, LOOSE: '' }
  m.customProgramCacheKey = () => (loose ? 'phone-loose' : 'phone'); m.onBeforeCompile = s => {
    Object.assign(s.uniforms, m.marks)
    s.vertexShader = vertexHead + s.vertexShader.replace('#include <beginnormal_vertex>', /* glsl */`#include <beginnormal_vertex>
      vTone = vec4(toLight(tone.rgb), tone.a); vLook = look; vSpot = spot; vHere = position;
      #ifdef LOOSE
      float t = max(0., uFall * 3.4 - middle.w * 1.5); mat3 spin = turn(vec3(middle.w - .5, fract(middle.w * 7.3) - .5, fract(middle.w * 13.7) - .4), min(t, 1.8) * (2. + 7. * fract(middle.w * 31.))); objectNormal = t > 0. ? spin * objectNormal : objectNormal;
      #endif`).replace('#include <begin_vertex>', /* glsl */`#include <begin_vertex>
      // At either end, the leaf spring is anchored to the motor housing.
      transformed.x += uSpring * (1. - smoothstep(.59,.806,abs(position.x - 2.22)));
      #ifdef LOOSE
      // One package and its leads have the same piece centre in the mesh.
      if (abs(middle.x+.55)<.04 && abs(middle.y-4.05)<.04 && middle.z>.075) transformed.z += uLift;
      if (t > 0.) { transformed = middle.xyz + spin * (position - middle.xyz); transformed.z += (fract(middle.w * 5.1) * 1.6 + .25) * min(t * 2., 1.); transformed.y -= 9. * t * t; transformed.x += (fract(middle.w * 17.) - .5) * 2.2 * t; }
      #endif`)
    s.fragmentShader = fragmentHead + s.fragmentShader.replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
      float rim = edgeOf(); if (rim < 0.) discard;
      vec3 paint = texture2D(uPaint, vSpot).rgb;
      #ifndef LOOSE
      // Where a chip has dropped off, the board shows the bare spots it was soldered to.
      if (uFall > 0.) { float bare = smoothstep(.15, .5, uFall) * (1. - smoothstep(.010, .034, dot(paint, vec3(.3, .6, .1)))), across = fwidth(vHere.x) * 9.; vec2 g = fract(vHere.xy * 9.) - .5; paint = mix(paint, mix(vec3(.012, .115, .068), vec3(.60, .56, .47), smoothstep(.27 + across, .27 - across, length(g)) * .8), bare); }
      #endif
       if (vTone.g > .06 && vTone.r < .02) paint = malachite(vHere.xy); diffuseColor.rgb *= vTone.rgb * paint * uTint; float shade = vTone.a, stone = vTone.g > .06 && vTone.r < .02 ? 1. : 0.;`)
      .replace('#include <roughnessmap_fragment>', `float gold = clamp((paint.r - paint.b) * 2.4 - .8, 0., 1.);
        float grain = fract(sin(dot(floor(vHere.xy * vec2(105.,370.)),vec2(82.01,34.9))) * 4283.1) - .5;
        float micro = 1. - smoothstep(.003,.015,length(fwidth(vHere)));
        float roughnessFactor = clamp(mix(vLook.x,.205,gold) + grain * micro * .062, .055,.94);
        roughnessFactor = mix(roughnessFactor, .078, uOptics);`)
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = max(max(vLook.y, gold), uOptics*.42);')
      .replace('#include <aomap_fragment>', /* glsl */`reflectedLight.indirectDiffuse *= shade * shade; reflectedLight.indirectSpecular *= mix(shade, 1., .25) * shade * mix(1., .45, stone); reflectedLight.directDiffuse *= mix(.4, 1., shade); reflectedLight.directSpecular *= shade;`)
      .replace('#include <emissivemap_fragment>', /* glsl */`
        if (uOptics>.5) {
          vec3 eye=normalize(vViewPosition), N=normalize(vNormal);
          float fres=1.-clamp(abs(dot(eye,N)),0.,1.);
          vec3 flare=.5+.5*cos(vec3(1.4,3.5,5.3)+fres*19.);
          vec3 r=reflect(-eye,N);
          float spec=pow(max(0.,dot(r,normalize(vec3(-.7,.8,1.)))),94.);
          totalEmissiveRadiance+=(.02+fres*.18)*flare+vec3(.58,.96,1.)*spec;
        }
        totalEmissiveRadiance += vec3(1., .62, .26) * (uLit * (.10 + .55 * pow(1. - clamp(abs(dot(normalize(vNormal), normalize(vViewPosition))), 0., 1.), 2.)) + (uGone > 0. ? smoothstep(.09, 0., rim) * 6. : 0.));`)
  }
  return m
}

/** One small block with cut upper edges; the underside is never seen. */
function blocks(data: Uint16Array, fine: boolean) {
  const n = data.length / 8, at = (k: number, i: number) => data[k * n + i], P: number[] = [], N: number[] = [], C: number[] = [], L: number[] = [], M: number[] = [], I: number[] = [], mid: number[] = []
  const quad = (p: number[][], normal: number[], look: number[], dark: number[], m: number[]) => { const base = P.length / 3; p.forEach((q, j) => { P.push(...q); N.push(...normal); C.push(look[0], look[1], look[2], dark[j]); L.push(look[3], look[4]); M.push(...m) }); I.push(base, base + 1, base + 2, base, base + 2, base + 3) }
  for (let i = 0; i < n; i++) {
    const s = (k: number, a: number, b: number) => at(k, i) / 65535 * (b - a) + a, x = s(0, -10, 10), y = s(1, -10, 10), z = s(2, -1, 1), w = s(3, 0, 2) / 2, h = s(4, 0, 2) / 2, t = s(5, 0, 2) / 2, look = BITS[at(6, i)], id = at(7, i), up = z > 0.0375 ? 1 : -1, c = fine ? Math.min(w, h, t) * 0.34 : 0, m = [x, y, z, id]
    const hi = z + t * up, lo = z - t * up, e = hi - c * up, face = (p: number[][]) => (up > 0 ? p : p.slice().reverse())
    quad(face([[x - w + c, y - h + c, hi], [x + w - c, y - h + c, hi], [x + w - c, y + h - c, hi], [x - w + c, y + h - c, hi]]), [0, 0, up], look, [1, 1, 1, 1], m)
    const sides: [number, number][] = [[1, 0], [0, 1], [-1, 0], [0, -1]]
    for (const [a, b] of sides) {
      const cx = x + a * w, cy = y + b * h, tx = -b, ty = a, half = a ? h : w, edge = (d: number, zz: number, into: number, grow: number) => [cx - a * into + tx * d * (half - grow), cy - b * into + ty * d * (half - grow), zz]
      quad(face([edge(-1, lo, 0, 0), edge(1, lo, 0, 0), edge(1, e, 0, 0), edge(-1, e, 0, 0)]), [a, b, 0], look, [0.45, 0.45, 0.95, 0.95], m)
      if (c) quad(face([edge(-1, e, 0, 0), edge(1, e, 0, 0), edge(1, hi, c, c), edge(-1, hi, c, c)]), [a * 0.7, b * 0.7, up * 0.7], look, [1, 1, 1, 1], m)
    }
    mid.push(id)
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('tone', new T.BufferAttribute(new Uint8Array(C.map(v => Math.round(v * 255))), 4, true)); g.setAttribute('look', new T.Float32BufferAttribute(L, 2)); g.setAttribute('spot', new T.BufferAttribute(new Uint8Array(P.length / 3 * 2).fill(255), 2, true)); g.setIndex(I)
  return { g, middle: new Float32Array(M) }
}

export class Phone {
  readonly group = new T.Group()
  readonly parts = {} as Record<PartName, { mesh: T.Mesh; middle: T.Vector3; size: T.Vector3 }>
  readonly coats = new Map<PartName, Coat>()
  private closed = false
  private paint: T.IUniform<T.Texture | null> = { value: null }
  async open(url: string, picture: string, fine: boolean) {
    const [data, map] = await Promise.all([fetch(url).then(r => r.ok ? r.arrayBuffer() : Promise.reject(new Error(url))), new T.TextureLoader().loadAsync(picture), MeshoptDecoder.ready] as const)
    if (this.closed) { map.dispose(); return }
    map.colorSpace = T.SRGBColorSpace; map.flipY = false; map.anisotropy = 8; this.paint.value = map
    const head = new DataView(data).getUint32(0, true), list = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, head))) as [PartName, number, number, number, number][]; let at = 4 + head; const loose: { name: PartName; middle: Float32Array }[] = []
    // Refuse a truncated or mismatched stream before allocating typed arrays.
    if (!Array.isArray(list) || list.length !== PARTS.length || !PARTS.every(id => list.some(row => row[0] === id))
        || list.some(([, count, corners, vb, ib]) =>
          ![count, corners, vb, ib].every(n => Number.isInteger(n) && n >= 0 && n < 200000))
        || list.reduce((n, row) => n + row[3] + row[4], at) !== data.byteLength) throw new Error('Incomplete handset')
    for (const [name, count, corners, vb, ib] of list) {
      let g: T.BufferGeometry
      if (name === 'bits') { const made = blocks(new Uint16Array(data.slice(at, at + vb)), fine); g = made.g; loose.push({ name, middle: made.middle }) } else {
        const v = new Uint8Array(count * 24), index = new Uint8Array(corners * 4); MeshoptDecoder.decodeVertexBuffer(v, count, 24, new Uint8Array(data, at, vb)); MeshoptDecoder.decodeIndexBuffer(index, corners, 4, new Uint8Array(data, at + vb, ib))
        const s16 = new Uint16Array(v.buffer), i16 = new Int16Array(v.buffer), p = new Float32Array(count * 3), nor = new Int16Array(count * 3), tone = new Uint8Array(count * 4), look = new Uint8Array(count * 2), spot = new Uint16Array(count * 2), mid = new Float32Array(count * 4)
        for (let i = 0; i < count; i++) { const a = i * 12, b = i * 24; for (let k = 0; k < 3; k++) { p[i * 3 + k] = s16[a + k] / 65535 * 20 - 10; nor[i * 3 + k] = i16[a + 4 + k] } look[i * 2] = v[b + 14]; look[i * 2 + 1] = v[b + 15]; for (let k = 0; k < 4; k++) tone[i * 4 + k] = v[b + 16 + k]; spot[i * 2] = s16[a + 10]; spot[i * 2 + 1] = s16[a + 11]; mid[i * 4 + 3] = s16[a + 3] }
        g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('normal', new T.BufferAttribute(nor, 3, true)); g.setAttribute('tone', new T.BufferAttribute(tone, 4, true)); g.setAttribute('look', new T.BufferAttribute(look, 2, true)); g.setAttribute('spot', new T.BufferAttribute(spot, 2, true)); g.setIndex(new T.BufferAttribute(new Uint32Array(index.buffer), 1))
        if (name === 'chips') loose.push({ name, middle: mid })
      }
      at += vb + ib; g.computeBoundingBox(); const box = g.boundingBox!, middle = box.getCenter(new T.Vector3()), size = box.getSize(new T.Vector3())
      const c = coat(this.paint, name === 'chips' || name === 'bits'); c.marks.uOptics.value = name === 'lens' ? 1 : 0; this.coats.set(name, c); const mesh = new T.Mesh<T.BufferGeometry, T.Material>(g, c); mesh.name = name; mesh.frustumCulled = false; this.parts[name] = { mesh, middle, size }; this.group.add(mesh)
    }
    this.findMiddles(loose)
  }
  /** Every soldered piece spans a chip and its feet, which live in two lists: their common middle comes from both. */
  private findMiddles(loose: { name: PartName; middle: Float32Array }[]) {
    const box = new Map<number, number[]>()
    for (const { name, middle } of loose) { const p = this.parts[name].mesh.geometry.getAttribute('position'); for (let i = 0; i < p.count; i++) { const id = middle[i * 4 + 3], b = box.get(id) ?? [9, 9, 9, -9, -9, -9]; for (let k = 0; k < 3; k++) { const v = p.getComponent(i, k); b[k] = Math.min(b[k], v); b[k + 3] = Math.max(b[k + 3], v) } box.set(id, b) } }
    for (const { name, middle } of loose) { for (let i = 0; i < middle.length; i += 4) { const id = middle[i + 3], b = box.get(id)!; for (let k = 0; k < 3; k++) middle[i + k] = (b[k] + b[k + 3]) / 2; middle[i + 3] = (id * 0.61803) % 1 } this.parts[name].mesh.geometry.setAttribute('middle', new T.BufferAttribute(middle, 4)) }
  }
  dispose() {
    this.closed = true
    const materials = new Set<T.Material>(this.coats.values())
    for (const p of Object.values(this.parts)) {
      p.mesh.geometry.dispose()
      materials.add(p.mesh.material as T.Material)
    }
    for (const material of materials) material.dispose()
    this.paint.value?.dispose()
  }
}
