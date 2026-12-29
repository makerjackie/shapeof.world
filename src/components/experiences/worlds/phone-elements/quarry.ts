/** The open pit at sunset: the ground, the terraces, and the stones that had to be dug for one phone. */
import * as T from 'three'
import { skyGlsl, SUN } from './light'

/** Two colours for each heap's stone, then what glitters in it. The order is that of rocks.json. */
const ORE: [string, string, string][] = [['#d9cbb2', '#a58560', '#ffbf3a'], ['#70738a', '#454757', '#a9bbf0'], ['#6c9480', '#8a6246', '#4fd6a4'], ['#d3c4c8', '#a08d94', '#f7ecff'], ['#7a5a3c', '#4a3526', '#e0b98a'], ['#a9adb4', '#6d7178', '#ffffff'], ['#a2694c', '#6d4636', '#e8c49a']]
export type RockTable = { names: string[]; at: number[]; reach: number[]; count: number; shapes: number[][]; half: number[] }

/** Rock skin, bumps, sun shadows and haze. Needs skyGlsl before it. */
export const surface = /* glsl */`
uniform sampler2D uRock; uniform sampler2D uDepth; uniform mat4 uFromSun; uniform vec2 uDepthStep; uniform float uShadow, uReach;
vec3 skin(vec3 p, vec3 n) { vec3 w = abs(n); w *= w; w *= w; w /= w.x + w.y + w.z; return texture2D(uRock, p.yz).rgb * w.x + texture2D(uRock, p.zx).rgb * w.y + texture2D(uRock, p.xy).rgb * w.z; }
vec3 bump(vec3 p, vec3 n, float h) { vec3 dx = dFdx(p), dy = dFdy(p), a = cross(dy, n), b = cross(n, dx); float d = dot(dx, a); return normalize(abs(d) * n - sign(d) * (dFdx(h) * a + dFdy(h) * b) + 1e-9 * n); }
float grainAt(vec2 p) { return fract(52.9829 * fract(dot(p, vec2(.06711, .00584)))); }
float sunny(vec3 p, vec3 n) { vec4 q = uFromSun * vec4(p + n * .0058 * uReach, 1.); vec3 s = q.xyz * .5 + .5; vec2 far = abs(q.xy); if (max(far.x, far.y) > .98 || uShadow <= 0.) return 1.; float a = grainAt(gl_FragCoord.xy) * 6.283, lit = 0.; mat2 m = mat2(cos(a), sin(a), -sin(a), cos(a));
  for (int i = 0; i < 6; i++) { float t = float(i) * 2.4, r = sqrt(float(i) + .4) * .75; lit += step(s.z - .0012, texture2D(uDepth, s.xy + m * vec2(cos(t), sin(t)) * r * uDepthStep).r); } return mix(1., lit / 6., uShadow); }
/** What the sky and the ground give to a face that looks towards n. */
vec3 around(vec3 n) { float w = .5 + .5 * dot(n, normalize(vec3(SUN.x, 0., SUN.z))); vec3 side = mix(vec3(.36, .41, .53), vec3(1.35, .80, .48), w * w * w); return n.y > 0. ? mix(side, vec3(.44, .52, .72), n.y) : mix(side, vec3(.24, .165, .115), -n.y); }
const vec3 SUNLIGHT = vec3(7.6, 4.5, 2.45), LAMP = vec3(-.62, .62, .48);
/** A soft light from the left front, as a photographer would bring, so that the shaded sides keep their shape. */
float lamplit(vec3 n) { float d = .5 + .5 * dot(n, LAMP); return d * d; }
vec3 haze(vec3 c, vec3 p) { vec3 d = p - cameraPosition; float l = length(d); d /= l; vec3 air = airAt(vec3(d.x, max(d.y, .012), d.z)); air = min(air, vec3(1.9)); return mix(air, c, exp(-l / 62000.)); }
`
const stoneVertex = /* glsl */`
attribute vec4 aPlace, aTurn, bPlace, bTurn; attribute vec3 aLight0, aLight1, bLight0, bLight1; uniform float uSort; varying vec3 vP, vN, vL, vNear, vFar; varying float vKind, vR;
vec3 spin(vec4 q, vec3 v) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
vec4 mixTurn(vec4 a, vec4 b, float t) { return normalize(mix(a, dot(a, b) < 0. ? -b : b, t)); }
void main() {
  float late = fract(aTurn.x * 17.3 + aPlace.x * .31), t = clamp(uSort * 1.9 - late * .9, 0., 1.); t = t * t * (3. - 2. * t); float up = 4. * t * (1. - t);
  vec4 q = mixTurn(aTurn, bTurn, t); q = normalize(q + vec4(late - .5, .4, fract(late * 9.) - .5, 0.) * up * 1.4);
  vec3 p = spin(q, position * aPlace.w), at = mix(aPlace.xyz, bPlace.xyz, t); at.y += up * (12. + 26. * late);
  vKind = bPlace.w; vR = aPlace.w; vL = position * aPlace.w; vN = spin(q, normal); vP = (modelMatrix * vec4(p + at, 1.)).xyz; vNear = mix(mix(aLight0, bLight0, t), vec3(1.), up); vFar = mix(mix(aLight1, bLight1, t), vec3(1.), up);
  gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
}`
const stoneFragment = /* glsl */`
varying vec3 vP, vN, vL, vNear, vFar; varying float vKind, vR; uniform vec3 uOre[21]; uniform float uName, uLit;
${skyGlsl}${surface}
void main() {
  int k = int(vKind + .5) * 3; vec3 flat0 = normalize(cross(dFdx(vP), dFdy(vP))), n = normalize(vN); n = normalize(mix(n, flat0, .35));
  vec3 s = skin(vL * .075 + vKind * .37, normalize(vL)), f = skin(vL * .31 + .3, normalize(vL)); float seen = exp(-length(cameraPosition - vP) / 150.), h = s.r + f.r * .22 * seen; vec3 m = bump(vP, n, h * mix(.25, .6, seen));
  float named = k < 21 ? uName : 0.; vec3 a = uOre[0], b = uOre[0], c = uOre[0]; for (int i = 0; i < 21; i += 3) if (i == k) { a = uOre[i]; b = uOre[i + 1]; c = uOre[i + 2]; }
  float who = fract(vR * 7.7); vec3 plain = who < .4 ? vec3(.36, .33, .30) : who < .62 ? vec3(.40, .27, .18) : who < .8 ? vec3(.23, .25, .27) : who < .92 ? vec3(.47, .43, .37) : vec3(.25, .30, .25); a = mix(plain * 1.15, a, named); b = mix(plain * .62, b, named);
  float tint = smoothstep(.34, .72, s.g + (f.g - .5) * .35), dust = smoothstep(.2, .95, n.y) * .35; vec3 base = mix(b, a, tint); base = mix(base, vec3(.34, .25, .18), dust * .6) * mix(.6, 1.1, smoothstep(.2, .7, h - .1));
  float glit = smoothstep(.40, .60, f.b * .7 + s.b * .45) * mix(.35, 1., named); base = mix(base, c, glit * .75);
  vec3 q = n * n, side = vec3(n.x > 0. ? vNear.x : vNear.y, n.y > 0. ? vNear.z : vFar.x, n.z > 0. ? vFar.y : vFar.z); float open = dot(q, side); open *= mix(open, 1., .35);
  vec3 e = normalize(cameraPosition - vP), half0 = normalize(e + SUN); float lit = sunny(vP, n) * smoothstep(-.02, .12, dot(n, SUN)); float shine = pow(max(dot(m, half0), 0.), mix(14., 60., glit)) * mix(.10, 1.6, glit);
  vec3 col = base * ((around(m) * 1.05 + vec3(1.25, 1.12, 1.02) * lamplit(m)) * open + SUNLIGHT * max(dot(m, SUN), 0.) * lit * .52) + mix(vec3(1.), c, glit) * SUNLIGHT * shine * lit * .5 + mix(vec3(.04), c, glit) * around(reflect(-e, m)) * open * mix(.35, .9, glit) * (.25 + .75 * pow(clamp(1. - dot(e, m), 0., 1.), 3.));
  gl_FragColor = vec4(haze(col + base * uLit, vP), 1.);
}`
const groundFragment = /* glsl */`
varying vec3 vP; uniform sampler2D uOne, uRow; uniform vec3 uHeap; uniform vec2 uHalf; uniform vec4 uFoot; uniform float uSort, uBig;
${skyGlsl}${surface}
void main() {
  vec2 p = vP.xz; float far = length(p - cameraPosition.xz), near = exp(-far / 700.); vec3 a = texture2D(uRock, p * .0121).rgb, b = texture2D(uRock, p.yx * .053 + .4).rgb, c = texture2D(uRock, p * .21).rgb, w = texture2D(uRock, p * .0011).rgb;
  float h = b.r * .7 * exp(-far / 380.) + a.r * 1.7 * exp(-far / 650.) + c.r * .20 * exp(-far / 110.); vec3 n = bump(vP, vec3(0., 1., 0.), h);
  float l = a.g * .45 + b.g * .30 + c.g * .2 * near + w.g * .5; vec3 base = mix(vec3(.125, .108, .095), vec3(.37, .305, .245), smoothstep(.42, .98, l)); base = mix(base, vec3(.42, .33, .25), smoothstep(.55, .8, c.b) * .35 * near);
  vec2 q = (p - uHeap.xz) / uBig; float one = texture2D(uOne, vec2(q.x, -q.y) / uHalf.x * .5 + .5).r, row = texture2D(uRow, vec2(q.x, -q.y) / uHalf.y * .5 + .5).r; vec2 e1 = step(abs(q), uHalf.xx), e2 = step(abs(q), uHalf.yy); one = mix(1., one, e1.x * e1.y); row = mix(1., row, e2.x * e2.y);
  float open = mix(one, row, smoothstep(.35, .85, uSort)), lit = sunny(vP, vec3(0., 1., 0.)); vec3 e = normalize(cameraPosition - vP);
  vec3 col = base * (around(n) * open * open + SUNLIGHT * max(dot(n, SUN), 0.) * lit * .62) + SUNLIGHT * lit * .045 * pow(max(dot(n, normalize(e + SUN)), 0.), 18.);
  // The narrow base blocks the sky, too. The sun shadow alone has
  // a depth bias and would leave a bright seam under the phone.
  vec2 side = uFoot.zw, foot = p - uFoot.xy;
  float d = length(foot - side * clamp(dot(foot, side), -3.2, 3.2));
  float shade = 1. - .69 * exp(-max(d - .35, 0.) * 1.8);
  gl_FragColor = vec4(haze(col * shade, vP), 1.);
}`
const wallFragment = /* glsl */`
varying vec3 vP; varying float vStep;
${skyGlsl}${surface}
void main() {
  vec3 n = normalize(cross(dFdx(vP), dFdy(vP))); vec3 e = normalize(cameraPosition - vP); if (dot(n, e) < 0.) n = -n;
  vec3 s = skin(vP * vec3(.00011, .00035, .00011), n), f = skin(vP * vec3(.0007, .0011, .0007), n); vec3 m = bump(vP, n, (s.r * 150. + f.r * 26.));
  float band = noise1(vP.y * .0032 + noise2(vP.xz * .0003) * 3.), l = s.g * .6 + f.g * .5; vec3 base = mix(vec3(.17, .115, .085), vec3(.42, .29, .20), smoothstep(.3, .9, l)); base = mix(base, vec3(.46, .24, .13), smoothstep(.55, .9, band) * .55); base = mix(base, vec3(.23, .27, .22), smoothstep(.6, .95, noise1(vP.y * .0021 + 40. + s.r * 1.4)) * .5);
  vec3 col = base * (around(m) * mix(.7, 1.1, clamp(n.y, 0., 1.)) + SUNLIGHT * max(dot(m, SUN), 0.) * smoothstep(.02, .30, dot(n, SUN)) * .62);
  float t = fract(vStep) * 2.; col *= mix(.34, 1.12, smoothstep(0., .42, t + (f.g - .5) * .3)); col += base * SUNLIGHT * smoothstep(.86, 1., t) * (.10 + .5 * max(dot(normalize(vP.xz), normalize(SUN.xz)), 0.));
  gl_FragColor = vec4(haze(col, vP), 1.);
}`
const worldVertex = 'varying vec3 vP; attribute float bench; varying float vStep; void main() { vP = (modelMatrix * vec4(position, 1.)).xyz; vStep = bench; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }'

const rand = (n: number) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s) }
const wave = (x: number, seed: number, turn: number) => { const i = Math.floor(x), f = x - i, k = f * f * (3 - 2 * f); return rand(((i % turn) + turn) % turn + seed * 57) * (1 - k) + rand(((i + 1) % turn + turn) % turn + seed * 57) * k }
/** Steps cut into the rock all around, as in a real open pit: a steep face, a flat ledge for the trucks, the next face. */
function terraces(around: number) {
  const steps = 6, P: number[] = [], B: number[] = [], I: number[] = [], rows = steps * 2 + 2
  for (let i = 0; i <= around; i++) {
    const u = i / around, a = u * Math.PI * 2, tall = 0.55 + 0.75 * wave(u * 7, 1, 7) ** 1.5; let r = 19000 + wave(u * 9, 2, 9) * 7000, y = -40; P.push(Math.sin(a) * r, y, -Math.cos(a) * r); B.push(0)
    for (let k = 0; k < steps; k++) {
      const rough = (wave(u * 60, 3 + k, 60) - 0.5) * 700 + (wave(u * 210, 20 + k, 210) - 0.5) * 160, up = 200 * tall * (0.75 + 0.5 * wave(u * 11, 40 + k, 11)), out = 330 + rough; r += Math.max(60, out); y += up; P.push(Math.sin(a) * r, y + (wave(u * 160, 60 + k, 160) - 0.5) * 60, -Math.cos(a) * r); B.push(k + 0.5)
      r += 900 + wave(u * 13, 80 + k, 13) * 900 - rough * 0.8; P.push(Math.sin(a) * r, y + 30, -Math.cos(a) * r); B.push(k + 1)
    }
    P.push(Math.sin(a) * (r + 9000), y - 2500, -Math.cos(a) * (r + 9000)); B.push(steps)
  }
  for (let i = 0; i < around; i++) for (let k = 0; k < rows - 1; k++) { const a = i * rows + k, b = a + rows; I.push(a, a + 1, b, b, a + 1, b + 1) }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('bench', new T.Float32BufferAttribute(B, 1)); g.setIndex(I); return g
}

export class Quarry {
  readonly group = new T.Group()
  readonly heap = new T.Group()
  table?: RockTable
  readonly set = { uRock: { value: null as T.Texture | null }, uOne: { value: null as T.Texture | null }, uRow: { value: null as T.Texture | null }, uDepth: { value: null as T.Texture | null }, uFromSun: { value: new T.Matrix4() }, uDepthStep: { value: new T.Vector2() }, uShadow: { value: 1 }, uReach: { value: 60 }, uSort: { value: 0 }, uName: { value: 0 }, uLit: { value: 0 }, uBig: { value: 10 }, uHeap: { value: new T.Vector3() }, uFoot: { value: new T.Vector4() }, uHalf: { value: new T.Vector2(6.4, 13) }, uOre: { value: ORE.flat().map(c => new T.Color(c)) } }
  /** The slab of the phone, for its shadow only. */
  readonly block = new T.Mesh(new T.BoxGeometry(7.2, 15, 0.8))
  private stones = new T.ShaderMaterial({ vertexShader: stoneVertex, fragmentShader: stoneFragment, uniforms: this.set })
  private stonesDark = new T.ShaderMaterial({ vertexShader: stoneVertex, fragmentShader: 'void main() { gl_FragColor = vec4(1.); }', uniforms: this.set })
  private plain = new T.MeshBasicMaterial()
  private meshes: T.InstancedMesh[] = []
  private shadeCamera = new T.OrthographicCamera(-1, 1, 1, -1, 1, 1000)
  private shade: T.WebGLRenderTarget
  private shadeScene = new T.Scene()
  private was = ''
  constructor(fine: boolean) {
    const size = fine ? 2048 : 1024; this.shade = new T.WebGLRenderTarget(size, size, { depthTexture: new T.DepthTexture(size, size, T.UnsignedIntType), minFilter: T.NearestFilter, magFilter: T.NearestFilter, generateMipmaps: false }); this.set.uDepth.value = this.shade.depthTexture; this.set.uDepthStep.value.set(1 / size, 1 / size)
    const ground = new T.Mesh(new T.CircleGeometry(26000, 64).rotateX(-Math.PI / 2), new T.ShaderMaterial({ vertexShader: worldVertex, fragmentShader: groundFragment, uniforms: this.set })), wall = new T.Mesh(terraces(fine ? 900 : 500), new T.ShaderMaterial({ vertexShader: worldVertex, fragmentShader: wallFragment, uniforms: this.set, side: T.DoubleSide }))
    ground.frustumCulled = wall.frustumCulled = false; this.group.add(ground, wall, this.heap)
  }
  private closed = false
  async open(files: { rocks: string; skin: string; one: string; row: string }, table: RockTable, fine: boolean) {
    const load = new T.TextureLoader(), [data, skin, one, row] = await Promise.all([fetch(files.rocks).then(r => r.ok ? r.arrayBuffer() : Promise.reject(new Error(files.rocks))), load.loadAsync(files.skin), load.loadAsync(files.one), load.loadAsync(files.row)])
    if (this.closed) { skin.dispose(); one.dispose(); row.dispose(); return }
    if (data.byteLength !== table.count * 44 + table.shapes.reduce((sum, [v, t]) => sum + (v + t) * 6, 0)) throw new Error('Incomplete rock layout')
    skin.wrapS = skin.wrapT = T.RepeatWrapping; skin.anisotropy = 8; this.set.uRock.value = skin; this.set.uOne.value = one; this.set.uRow.value = row; this.table = table; this.set.uHalf.value.fromArray(table.half)
    const n = table.count, rows = new Uint16Array(data, 0, n * 16), light = new Uint8Array(data, n * 32, n * 12), v = (k: number, i: number, lo: number, hi: number) => rows[k * n + i] / 65535 * (hi - lo) + lo
    let at = n * 44; const shapes = table.shapes.map(([verts, tris]) => { const q = new Uint16Array(data.slice(at, at + verts * 6)), t = new Uint16Array(data.slice(at + verts * 6, at + verts * 6 + tris * 6)); at += verts * 6 + tris * 6; const p = new Float32Array(verts * 3), c = (k: number, i: number) => q[k * verts + i] / 65535 * 4.4 - 2.2; for (let i = 0; i < verts; i++) { p[i * 3] = c(0, i); p[i * 3 + 1] = c(2, i); p[i * 3 + 2] = -c(1, i) } const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setIndex(new T.BufferAttribute(t, 1)); g.computeVertexNormals(); return g })
    // Keep the 620-face versions on the large stones. A loose pebble
    // would otherwise cost just as much as a boulder in both draw passes.
    for (let index = fine ? 0 : 8; index < 16; index++) {
      const s = index % 8, large = index < 8
      const pile = Array.from({ length: n }, (_, i) => i).filter(i => i % 8 === s)
      const mine = pile.filter(i => (fine && v(14, i, 0, 10) >= 2) === large)
      const total = mine.length + (large ? 0 : 36)
      if (!total) continue
      const g = new T.InstancedBufferGeometry(), shape = shapes[index]
      g.index = shape.index; g.setAttribute('position', shape.getAttribute('position')); g.setAttribute('normal', shape.getAttribute('normal')); g.instanceCount = total
      const place = new Float32Array(total * 4), turn = new Float32Array(total * 4), place2 = new Float32Array(total * 4), turn2 = new Float32Array(total * 4), L = Array.from({ length: 4 }, () => new Uint8Array(total * 3).fill(255))
      mine.forEach((i, j) => {
        place.set([v(0, i, -160, 160), v(2, i, -160, 160), -v(1, i, -160, 160), v(14, i, 0, 10)], j * 4); turn.set([v(3, i, -1, 1), v(5, i, -1, 1), -v(4, i, -1, 1), v(6, i, -1, 1)], j * 4); place2.set([v(7, i, -160, 160), v(9, i, -160, 160), -v(8, i, -160, 160), rows[15 * n + i]], j * 4); turn2.set([v(10, i, -1, 1), v(12, i, -1, 1), -v(11, i, -1, 1), v(13, i, -1, 1)], j * 4)
        // six sides in the order +x -x +y | -y +z -z of this scene
        const o = [0, 1, 4, 5, 3, 2]; for (let b = 0; b < 2; b++) o.forEach((k, m) => { L[b * 2 + (m > 2 ? 1 : 0)][j * 3 + m % 3] = light[(b * 6 + k) * n + i] })
      })
      for (let j = mine.length; j < total; j++) { const q = (j - mine.length + pile.length) * 13 + s * 101, a = rand(q) * 6.283, d = 30 + rand(q + 1) ** 1.6 * 330, r = 0.22 + rand(q + 2) ** 5 * 2.6, spot = [Math.cos(a) * d, r * 0.45, Math.sin(a) * d], w = [rand(q + 3) - 0.5, rand(q + 4) - 0.5, rand(q + 5) - 0.5, rand(q + 6) - 0.5], l = Math.hypot(...w); place.set([...spot, r], j * 4); place2.set([...spot, 7], j * 4); turn.set(w.map(x => x / l), j * 4); turn2.set(w.map(x => x / l), j * 4); for (const b of [1, 3]) L[b][j * 3] = 60 }
      for (const [name, a] of [['aPlace', place], ['aTurn', turn], ['bPlace', place2], ['bTurn', turn2]] as const) g.setAttribute(name, new T.InstancedBufferAttribute(a, 4)); (['aLight0', 'aLight1', 'bLight0', 'bLight1'] as const).forEach((name, k) => g.setAttribute(name, new T.InstancedBufferAttribute(L[k], 3, true)))
      const m = new T.Mesh(g, this.stones); m.frustumCulled = false; this.meshes.push(m as unknown as T.InstancedMesh); this.heap.add(m)
    }
    this.block.material = this.plain; this.shadeScene.add(this.block)
  }
  /** Looks from the sun and keeps how far each lit spot is. Only when something moved. `more` also casts shadows. */
  shadows(gl: T.WebGLRenderer, middle: T.Vector3, reach: number, key: string, more: readonly T.Object3D[] = []) {
    this.set.uHeap.value.copy(this.heap.position); if (key === this.was || !this.meshes.length) return; this.was = key; this.set.uReach.value = reach
    const c = this.shadeCamera; c.left = c.bottom = -reach; c.right = c.top = reach; c.near = reach / 6; c.far = reach * 15; c.position.copy(middle).addScaledVector(SUN, reach * 7.5); c.lookAt(middle); c.updateProjectionMatrix(); c.updateMatrixWorld(); this.set.uFromSun.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)
    const homes = more.map(o => o.parent), worn: [T.Mesh, T.Material | T.Material[]][] = []; for (const o of more) { o.updateWorldMatrix(true, true); o.traverse(m => { if ((m as T.Mesh).isMesh) { worn.push([m as T.Mesh, (m as T.Mesh).material]); (m as T.Mesh).material = this.plain } }) }
    for (const m of this.meshes) m.material = this.stonesDark; this.shadeScene.add(this.heap); const holds = more.map(o => { const h = new T.Group(); if (o.parent) { h.matrix.copy(o.parent.matrixWorld); h.matrixAutoUpdate = false } h.add(o); this.shadeScene.add(h); return h })
    gl.setRenderTarget(this.shade); gl.clear(); gl.render(this.shadeScene, c); this.group.add(this.heap); more.forEach((o, i) => { homes[i]?.add(o); this.shadeScene.remove(holds[i]) }); for (const m of this.meshes) m.material = this.stones; for (const [m, was] of worn) m.material = was
  }
  dispose() { this.closed = true; this.group.traverse(o => { const m = o as T.Mesh; m.geometry?.dispose(); (m.material as T.Material | undefined)?.dispose() }); this.block.geometry.dispose(); this.plain.dispose(); this.stonesDark.dispose(); this.shade.depthTexture?.dispose(); this.shade.dispose(); for (const k of ['uRock', 'uOne', 'uRow'] as const) this.set[k].value?.dispose() }
}
