/** A slab of dark slate in the evening sun, with one phone laid out on it as little heaps of what it is made of. Everything at its real size. */
import * as T from 'three'
import { ball, HEAPS, type Stuff } from './numbers'
import { surface, type Quarry } from './quarry'
import { skyGlsl } from './light'

/** Where the slab lies in the pit, and how high its top is. */
export const SLAB = new T.Vector3(0, 3, 190)
/** Colour, roughness, metal. */
const LOOK: Record<Stuff, [string, number, number]> = {
  glass: ['#9fdccb', 0.03, 0], aluminium: ['#dfe1e4', 0.30, 1], plastic: ['#26282c', 0.38, 0], copper: ['#ec8a58', 0.22, 1], cobalt: ['#8f9cb8', 0.30, 1], iron: ['#a19c96', 0.40, 1], graphite: ['#34363b', 0.42, 0.55], zinc: ['#a9b6c2', 0.38, 1], nickel: ['#d8cdb2', 0.22, 1], lithium: ['#c9c9cd', 0.44, 1],
  chromium: ['#dbe4ee', 0.09, 1], silicon: ['#6d7890', 0.16, 0.9], tin: ['#ecebe6', 0.26, 1], magnesium: ['#c4c4c0', 0.42, 1], rare: ['#cfc6ae', 0.34, 1], silver: ['#fbf8f0', 0.12, 1], gallium: ['#cdd6e2', 0.06, 1], germanium: ['#9a9ca3', 0.18, 1], indium: ['#dde2ea', 0.16, 1], tantalum: ['#8b93a2', 0.26, 1], palladium: ['#d9d5cc', 0.2, 1], gold: ['#ffb02e', 0.19, 1],
}
const PIECE = 0.1, rand = (n: number) => { const s = Math.sin(n * 91.7 + 4.3) * 43758.5453; return s - Math.floor(s) }
/** A rounded lump, as metal looks when a drop of it sets. */
export function lump(detail: number, rough = 0.34, seed = 3) {
  const g = new T.IcosahedronGeometry(1, detail), p = g.getAttribute('position'), v = new T.Vector3(), n3 = (x: number, y: number, z: number) => Math.sin(x * 1.9 + seed) * Math.cos(y * 2.3 + seed * 1.7) + Math.sin(z * 2.1 + x * 1.3 + seed * 0.6) * 0.7
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); v.multiplyScalar(1 + n3(v.x, v.y, v.z) * rough * 0.32 + n3(v.y * 2.6, v.z * 2.6, v.x * 2.6) * rough * 0.10); p.setXYZ(i, v.x, v.y, v.z) }
  // One corner for every place, so that the shading runs smoothly across.
  const seen = new Map<string, number>(), index: number[] = [], keep: number[] = []; for (let i = 0; i < p.count; i++) { const k = `${p.getX(i).toFixed(4)},${p.getY(i).toFixed(4)},${p.getZ(i).toFixed(4)}`; let j = seen.get(k); if (j === undefined) { j = keep.length / 3; seen.set(k, j); keep.push(p.getX(i), p.getY(i), p.getZ(i)) } index.push(j) }
  g.dispose(); const out = new T.BufferGeometry(); out.setAttribute('position', new T.Float32BufferAttribute(keep, 3)); out.setIndex(index); out.computeVertexNormals(); return out
}
/** A long drop, blunt at one end: rice and sesame. */
function grain(long: number, wide: number, thick: number, taper: number) { const g = new T.SphereGeometry(1, 40, 24), p = g.getAttribute('position'); for (let i = 0; i < p.count; i++) { const y = p.getY(i), k = 1 - taper * (y + 1) / 2; p.setXYZ(i, p.getX(i) * wide / 2 * k, y * long / 2, p.getZ(i) * thick / 2 * k) } g.rotateZ(Math.PI / 2); g.computeVertexNormals(); return g }

/** Standard metal and paint, with the evening's shadows on top. The shape needs an `aOpen`: how much sky each corner sees. */
export function sunlit(m: T.MeshStandardMaterial, { set }: Quarry) {
  m.customProgramCacheKey = () => 'phone-sunlit'; m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uRock: set.uRock, uDepth: set.uDepth, uFromSun: set.uFromSun, uDepthStep: set.uDepthStep, uShadow: set.uShadow, uReach: set.uReach })
    s.vertexShader = `attribute float aOpen; varying float vOpen; varying vec3 vAt, vUp;\n${s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      vec4 at0 = vec4(transformed, 1.); vec3 n0 = objectNormal;
      #ifdef USE_INSTANCING
      at0 = instanceMatrix * at0; n0 = mat3(instanceMatrix) * n0;
      #endif
      vAt = (modelMatrix * at0).xyz; vUp = normalize(mat3(modelMatrix) * n0); vOpen = aOpen;`)}`
    s.fragmentShader = `varying float vOpen; varying vec3 vAt, vUp;\n${skyGlsl}${surface}\n${s.fragmentShader.replace('#include <aomap_fragment>', `float lit = sunny(vAt, vUp), shut = mix(vOpen, 1., .15 + .5 * max(vUp.y, 0.)) * mix(.45, 1., smoothstep(-.9, .3, vUp.y)); reflectedLight.directDiffuse *= mix(.25, 1., lit) * mix(.5, 1., vOpen); reflectedLight.directSpecular *= lit; reflectedLight.indirectDiffuse *= shut; reflectedLight.indirectSpecular *= shut;`)}`
  }
  return m
}

export type Stop = { id: Stuff; at: T.Vector3; reach: number; tall: number }
export class Bench {
  readonly group = new T.Group()
  readonly casters = new T.Group()
  stops: Stop[] = []
  /** Half the size of the slab. */
  readonly half = new T.Vector2(20, 14)
  private dark: T.IUniform<T.Vector4[]> = { value: Array.from({ length: 24 }, () => new T.Vector4(0, 0, 1, 0)) }
  private shape: T.BufferGeometry
  private data?: { at: Float32Array; open: Uint8Array; first: number[] }
  private counts: number[]
  private slab?: T.Mesh
  private narrow?: boolean
  constructor(private quarry: Quarry, private env: T.Texture | null, fine: boolean) { this.shape = lump(fine ? 3 : 2); this.counts = HEAPS.map(h => Math.max(1, Math.round(h.grams / PIECE))); this.group.position.copy(SLAB); this.group.add(this.casters); this.group.visible = false }
  async open(url: string) {
    const raw = await fetch(url).then(r => r.ok ? r.arrayBuffer() : Promise.reject(new Error(url))), n = raw.byteLength / 15, q = new Uint16Array(raw, 0, n * 7), at = new Float32Array(n * 7), first: number[] = []; let sum = 0
    if (n !== BAKED.reduce((a, b) => a + b, 0)) throw new Error('Incomplete heaps')
    for (let i = 0; i < n * 7; i++) at[i] = i < n * 3 ? q[i] / 65535 * 48 - 24 : q[i] / 65535 * 2 - 1
    for (const c of BAKED) { first.push(sum); sum += c } this.data = { at, open: new Uint8Array(raw, n * 14, n), first }
  }
  get ready() { return !!this.data }
  /** Lays the heaps out in rows, the largest at the back. A phone screen gets a narrower slab. */
  lay(narrow: boolean) {
    if (!this.data || narrow === this.narrow) return; this.narrow = narrow
    for (const c of [...this.casters.children]) { this.casters.remove(c); (c as T.Mesh).geometry.dispose(); (c as T.InstancedMesh).dispose?.(); ((c as T.Mesh).material as T.Material).dispose() } if (this.slab) { this.group.remove(this.slab); this.slab.geometry.dispose(); (this.slab.material as T.Material).dispose() }
    const { at, open, first } = this.data, n = at.length / 7, made = HEAPS.map((h, k) => {
      const count = this.counts[k], R = ball(Math.min(h.grams, PIECE), h.dense) / 2, pieces: { p: T.Vector3; q: T.Quaternion; open: number }[] = []
      if (count > 30) { // the big heaps fell and came to rest in tools/nuggets.py
        const from = first[k]; const all = Array.from({ length: Math.min(count, BAKED[k]) }, (_, j) => { const i = from + j, p = new T.Vector3(at[i], at[2 * n + i], -at[n + i]); return { p, q: new T.Quaternion(at[3 * n + i], at[5 * n + i], -at[4 * n + i], at[6 * n + i]), open: open[i] / 255 } })
        const mx = all.reduce((s, a) => s + a.p.x, 0) / all.length, mz = all.reduce((s, a) => s + a.p.z, 0) / all.length, edge = 1.66 * count ** 0.37, stay: typeof all = [], strays: typeof all = []
        for (const a of all) { a.p.x -= mx; a.p.z -= mz; (Math.hypot(a.p.x, a.p.z) > edge ? strays : stay).push(a) }
        // The few that rolled far away are laid back on the heap, each in the lowest hollow of a dozen tries.
        strays.forEach((a, j) => { let best = 1e9; for (let n = 0; n < 14; n++) { const u = rand(j * 17 + n * 3.1 + k) * 6.283, r = Math.sqrt(rand(j * 7.7 + n * 5.3)) * edge * 0.62, x = Math.cos(u) * r, z = Math.sin(u) * r; let y = 0.95; for (const b of stay) { const d = Math.hypot(b.p.x - x, b.p.z - z); if (d < 1.86) y = Math.max(y, b.p.y + Math.sqrt(1.86 ** 2 - d * d)) } if (y < best) { best = y; a.p.set(x, y, z) } } a.open = 1; stay.push(a) })
        for (const a of stay) { a.p.multiplyScalar(R); pieces.push(a) }
      } else for (let i = 0; i < count; i++) { const r = count === 1 ? 0 : 1.16 * Math.sqrt(i + 0.35) * R * 1.12, a = i * 2.39996 + k; pieces.push({ p: new T.Vector3(Math.cos(a) * r, R * 0.93, Math.sin(a) * r), q: new T.Quaternion(rand(i + k * 9) - 0.5, rand(i * 3 + k) - 0.5, rand(i * 7 + k) - 0.5, rand(i * 5 + k) - 0.5).normalize(), open: 1 }) }
      const reach = Math.max(...pieces.map(a => Math.hypot(a.p.x, a.p.z))) + R, tall = Math.max(...pieces.map(a => a.p.y)) + R
      return { ...h, k, R, pieces, reach, tall }
    })
    // Rows from the back to the front.
    const width = narrow ? 13.5 : 30, rows: (typeof made)[] = []; let row: typeof made = [], used = 0; const gap = (r: number) => 0.55 + r * 0.42
    for (const m of made.slice(0, -1)) { const w = 2 * m.reach + 2 * gap(m.reach); if (used + w > width && row.length) { rows.push(row); row = []; used = 0 } row.push(m); used += w } if (row.length) rows.push(row); rows.push([made[made.length - 1]])
    let z = 0; this.stops = []
    for (const r of rows) {
      const deep = Math.max(...r.map(m => m.reach)), total = r.reduce((s, m) => s + 2 * m.reach + 2 * gap(m.reach), 0); z += deep + gap(deep) * 0.8; let x = -total / 2
      for (const m of r) { x += m.reach + gap(m.reach); this.stops[m.k] = { id: m.id, at: new T.Vector3(x, 0, z + (deep - m.reach) * 0.35), reach: m.reach, tall: m.tall }; x += m.reach + gap(m.reach) }
      z += deep + gap(deep) * 0.5
    }
    const depth = z + 0.8, aside = narrow ? 0 : 5, wide = Math.max(...this.stops.map(s => Math.abs(s.at.x) + s.reach)) + 1.4 + aside; for (const s of this.stops) { s.at.z -= depth / 2; s.at.x -= aside } this.half.set(wide, depth / 2 + 0.6)
    for (const m of made) {
      const [colour, rough, metal] = LOOK[m.id], s = this.stops[m.k], mesh = new T.InstancedMesh(this.shape, this.coat(colour, rough, metal, m.id === 'glass'), m.pieces.length), M = new T.Matrix4(), size = new T.Vector3(m.R, m.R, m.R), light = new Float32Array(m.pieces.length), tint = new T.Color()
      m.pieces.forEach((a, i) => { M.compose(a.p.clone().add(s.at), a.q, size); mesh.setMatrixAt(i, M); light[i] = a.open; if (m.id === 'plastic') mesh.setColorAt(i, tint.set(['#26282c', '#26282c', '#3a3d43', '#d9d7d0', '#c8641c'][Math.floor(rand(i * 3.1) * 5)])) })
      mesh.geometry = this.shape.clone(); mesh.geometry.setAttribute('aOpen', new T.InstancedBufferAttribute(light, 1)); mesh.frustumCulled = false; mesh.name = m.id; this.casters.add(mesh); this.dark.value[m.k].set(s.at.x, s.at.z, s.reach, Math.min(1, m.tall / m.reach * 1.1 + 0.25))
    }
    const rice = new T.Mesh(grain(0.65, 0.22, 0.19, 0.18), this.coat('#f1e8d4', 0.42, 0)), seed = new T.Mesh(grain(0.31, 0.19, 0.085, 0.62), this.coat('#e2c48d', 0.5, 0)), g = this.stops[this.stops.length - 1]
    rice.position.set(g.at.x + 0.42, 0.095, g.at.z - 0.16); rice.rotation.y = 0.5; seed.position.set(g.at.x - 0.27, 0.045, g.at.z - 0.09); seed.rotation.y = -0.6; for (const m of [rice, seed]) { m.name = 'grain'; m.geometry.setAttribute('aOpen', new T.BufferAttribute(new Float32Array(m.geometry.getAttribute('position').count).fill(1), 1)); m.frustumCulled = false; this.casters.add(m) }
    this.dark.value[22].set(rice.position.x, rice.position.z, 0.2, 0.7); this.dark.value[23].set(seed.position.x, seed.position.z, 0.11, 0.6); this.build()
  }
  private coat(color: string, roughness: number, metalness: number, glass = false) {
    // Without an HDR reflection texture leave enough diffuse colour for the
    // individual grains to remain recognisable under the hemisphere light.
    return sunlit(new T.MeshStandardMaterial({
      color, roughness, metalness: this.env ? metalness : metalness * .43,
      envMap: this.env, envMapIntensity: metalness ? 1.15 : .9,
      ...(glass ? { transparent: true, opacity: .5 } : {}),
    }), this.quarry)
  }
  private build() {
    const shape = new T.Shape(), w = 95, h = 80, edge = (i: number, k: number) => (rand(i * 3.7 + k) - 0.5) * 0.10 - (rand(i * 1.3 + k * 9) < 0.08 ? 0.22 : 0), n = 60, pts: T.Vector2[] = []
    for (let i = 0; i < n; i++) pts.push(new T.Vector2(-w + 2 * w * i / n, -h + edge(i, 1))); for (let i = 0; i < n; i++) pts.push(new T.Vector2(w + edge(i, 2), -h + 2 * h * i / n)); for (let i = 0; i < n; i++) pts.push(new T.Vector2(w - 2 * w * i / n, h + edge(i, 3))); for (let i = 0; i < n; i++) pts.push(new T.Vector2(-w + edge(i, 4), h - 2 * h * i / n))
    shape.setFromPoints(pts); const g = new T.ExtrudeGeometry(shape, { depth: SLAB.y - 0.24, bevelEnabled: true, bevelThickness: 0.12, bevelSize: 0.12, bevelSegments: 2 }); g.rotateX(-Math.PI / 2); g.translate(0, -SLAB.y + 0.12, 0)
    const m = new T.ShaderMaterial({ vertexShader: 'varying vec3 vP, vN, vL; void main() { vL = position; vP = (modelMatrix * vec4(position, 1.)).xyz; vN = normal; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }', uniforms: { ...this.quarry.set, uDark: this.dark }, fragmentShader: /* glsl */`
varying vec3 vP, vN, vL; uniform vec4 uDark[24]; ${skyGlsl}${surface}
void main() {
  vec3 n = normalize(vN), e = normalize(cameraPosition - vP); float far = length(cameraPosition - vP), fine = exp(-far / 9.);
  vec3 a = skin(vL * vec3(.031, .12, .031), n), b = skin(vL * vec3(.13, .4, .13) + .31, n), c = skin(vL * 1.1 + .7, n); float d = noise2(vL.xz * 46.) * .6 + noise2(vL.xz * 130.) * .4;
  float side = 1. - smoothstep(.6, .95, n.y), h = b.r * mix(.010, .30, side) + c.r * .0016 * exp(-far / 26.) + d * .0007 * fine; vec3 m = bump(vP, n, h);
  float l = a.g * .28 + b.g * .16 + .30 + (c.g - .5) * .3 * exp(-far / 16.) + (d - .5) * .35 * fine; vec3 base = mix(vec3(.020, .026, .036), vec3(.052, .062, .078), smoothstep(.25, .75, l)); base = mix(base, vec3(.115, .10, .09), smoothstep(.66, .9, a.g) * .3); base *= mix(1., 1.7, side); base += vec3(.10, .10, .11) * smoothstep(.72, .9, c.b) * .35 * exp(-far / 30.);
  float open = 1.; if (n.y > .6) for (int i = 0; i < 24; i++) { vec4 q = uDark[i]; if (q.w <= 0.) continue; float r = length(vL.xz - q.xy) / q.z; open *= 1. - q.w * .74 * exp(-r * r * 1.15); }
  float beam = noise2(vec2(vL.x * .36 + vL.z * .23, vL.z * .05 - vL.x * .02) + 3.) * .7 + noise2(vec2(vL.x * .9 + vL.z * .6, 7.)) * .3, lit = sunny(vP, n) * mix(1., .16 + .95 * smoothstep(.36, .62, beam), smoothstep(2., 9., far)); vec3 r = reflect(-e, m); float f = pow(clamp(1. - max(dot(m, e), 0.), 0., 1.), 4.);
  vec3 col = base * ((around(m) + vec3(1.2, 1.1, 1.) * lamplit(m)) * open * mix(1., .55, side) + SUNLIGHT * max(dot(m, SUN), 0.) * lit * .9) + airAt(vec3(r.x, max(r.y, .02), r.z)) * (.022 + .30 * f) * open + SUNLIGHT * pow(max(dot(normalize(e + SUN), m), 0.), 46.) * lit * .11;
  gl_FragColor = vec4(col, 1.);
}` }); this.slab = new T.Mesh(g, m); this.slab.frustumCulled = false; this.group.add(this.slab)
  }
  dispose() { this.group.traverse(o => { const m = o as T.Mesh; if (m.isMesh) { if (m instanceof T.InstancedMesh) m.dispose(); m.geometry.dispose(); (m.material as T.Material).dispose() } }); this.shape.dispose() }
}
/** How many pieces tools/nuggets.py let fall for each of its heaps. */
const BAKED = [350, 318, 250, 140, 96, 81, 75, 29, 21, 11, 11, 9, 6, 6, 5]
