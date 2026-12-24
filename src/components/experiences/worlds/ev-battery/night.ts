/** The road at night: grass at the end of a summer day, deep snow at minus twenty, and everything in between. */
import * as T from 'three'
import { dice, LIGHT, lightUniforms, MOON, NOISE, Pile, shared, solidMaterial, tube } from './light'

const fract = (v: number) => v - Math.floor(v), mix = (a: number, b: number, t: number) => a + (b - a) * t, step = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t) }
const hash = (x: number, y: number) => { let a = fract(x * 123.34), b = fract(y * 456.21); const d = a * (a + 45.32) + b * (b + 45.32); a += d; b += d; return fract(a * b) }
export const noise = (x: number, y: number) => { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); return mix(mix(hash(i, j), hash(i + 1, j), u), mix(hash(i, j + 1), hash(i + 1, j + 1), u), v) }
export const hills = (x: number, y: number) => noise(x, y) * 0.5 + noise(x * 2.03 + 7.1, y * 2.03 + 7.1) * 0.27 + noise(x * 4.1 + 3.7, y * 4.1 + 3.7) * 0.15
/** The road runs along x. The car keeps to its lane at z = 0; the other lane is on the viewer's side. */
const LEFT = -5.5, RIGHT = 1.75
export function ground(x: number, z: number) {
  const off = Math.max(LEFT - z, z - RIGHT, 0), away = step(0, 2.2, off), bank = Math.exp(-(((off - 0.9) / 0.55) ** 2)) * (off > 0 ? 0.3 : 0)
  return bank * (0.75 + 0.5 * noise(x * 0.9, z)) + away * ((hills(x * 0.16 + 3, z * 0.16) - 0.42) * 1.25 + 0.1) + step(24, 130, Math.abs(z)) * (1 + 13 * hills(x * 0.017 + 9, z * 0.021 + 2) ** 1.5) * (z > 0 ? 1 : 0.4)
}
function groundGeometry(n: number) {
  const pos = new Float32Array((n + 1) ** 2 * 3), index: number[] = [], bend = (t: number, near: number, far: number) => Math.sign(t) * (Math.abs(t) * near + Math.abs(t) ** 4.2 * far)
  for (let a = 0; a <= n; a++) for (let b = 0; b <= n; b++) { const x = bend((a / n) * 2 - 1, 16, 150), z = bend((b / n) * 2 - 1, 13, b > n / 2 ? 170 : 40) - 1; pos.set([x, ground(x, z), z], (a * (n + 1) + b) * 3) }
  for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) { const k = a * (n + 1) + b; index.push(k, k + 1, k + n + 1, k + 1, k + n + 2, k + n + 1) }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setIndex(index); g.computeVertexNormals(); return g
}
const GROUND = /* glsl */`varying vec3 vPos, vNormal2;
float rut(float z) { float d = min(abs(abs(z) - .78), abs(abs(z + 3.72) - .78)); return smoothstep(.2, .09, d + .05 * cloud(vec2(vPos.x * .7, z * 2.))); }
float relief(vec2 q, float road) { float field = 0., lane = 0.; if (road < .999) field = cloud(q * 1.7) * .16 + (soft(q * 7.) * .6 + soft(q * 15. + 7.1) * .4) * .03; if (road > .001) { float r = rut(q.y); lane = cloud(q * vec2(1.4, 4.)) * .03 - r * .035 * uSnow + r * .012 * soft(vec2(q.x * 14., q.y * 10.)) * uSnow; } return mix(field, lane, road); }
void main() {
  vec3 p = vPos, v = normalize(uEye - p); float road = smoothstep(.1, -.16, max(${LEFT.toFixed(2)} - p.z, p.z - ${RIGHT.toFixed(2)}) + .12 * (soft(p.xz * 1.3) - .5)), far = length(p - uEye), e = .012 + far * .0016;
  vec3 n = normalize(vNormal2); if (far < 60.) { float h = relief(p.xz, road), hx = relief(p.xz + vec2(e, 0.), road), hz = relief(p.xz + vec2(0., e), road); n = normalize(n - vec3(hx - h, 0., hz - h) / e * smoothstep(60., 8., far)); }
  float r = rut(p.z) * road, patchy = cloud(p.xz * .6) * .5 + cloud(p.xz * 3.4) * .5, cover = smoothstep(patchy * .75 + r * .3 * (1. - uSnow * .55), patchy * .75 + .16 + r * .3, uSnow * 1.08);
  // Summer: asphalt with a broken line, dry grass beside it. Winter: snow, pressed blue where wheels go.
  float mark = smoothstep(.075, .06, abs(p.z + 1.86)) * step(.45, fract(p.x * .11 + .2)) + smoothstep(.06, .045, abs(p.z - 1.45)) + smoothstep(.06, .045, abs(p.z + 5.2));
  vec3 grass = mix(vec3(.07, .075, .025), vec3(.2, .15, .05), cloud(p.xz * 2.2)), tar = mix(vec3(.03, .031, .034), vec3(.05, .049, .05), soft(p.xz * 90.)) + mark * vec3(.42, .4, .36) * (1. - .5 * soft(p.xz * 30.));
  vec3 bare = mix(grass, tar, road), snow = mix(vec3(.78, .85, .95), vec3(.42, .51, .66), r * .7); vec3 tint = mix(bare, snow, cover);
  float moon = moonShade(p), under = smoothstep(.55, 1.35, length(vec2(max(abs(p.x) - 1.7, 0.), max(abs(p.z) - .55, 0.)) * 1.6 + .0)); 
  for (int k = 0; k < 4; k++) { vec2 w = vec2(k < 2 ? 1.5 : -1.42, k == 0 || k == 2 ? -.78 : .78); under *= 1. - .85 * exp(-dot((p.xz - w) * vec2(3.6, 7.), (p.xz - w) * vec2(3.6, 7.))); } // Sky light cannot get under the car or the tyres.
  vec3 c = lit(p, n, v, tint * mix(.32, 1., under), mix(.72, .85, cover), 0., moon);
  // The warm pool: snow throws the light of the pack back; wet tar mirrors it.
  vec3 w = hearth(p, n); c += w * tint * (1.1 / mix(.32, 1., under) - 1.) * .6;
  // Snow against the light: a pale path towards the moon.
  c += moonColour() * moon * pow(clamp(dot(n, normalize(MOON + v)), 0., 1.), 7.) * .32 * cover * vec3(.8, .92, 1.);
  // Single grains catch the moon.
  float grain = hash3(floor(p * 95.)); vec3 g = normalize(vec3(hash3(floor(p * 95.) + 3.) - .5, .55, hash3(floor(p * 95.) + 7.) - .5)); c += (moonColour() * moon * .8 + w * 2.) * step(.93, grain) * pow(clamp(dot(g, normalize(v + MOON)), 0., 1.), 60.) * 9. * cover * smoothstep(16., 3., far);
  gl_FragColor = vec4(fogged(c, p), 1.);
}`
const PLAIN = 'varying vec3 vPos, vNormal2; void main() { vec4 p = modelMatrix * vec4(position, 1.); vPos = p.xyz; vNormal2 = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * p; }'

/** A spruce: rings of drooping branches with ragged ends. */
export function spruce(rings: number, seed: number) {
  const pos: number[] = [], rim2: number[] = [], roll = dice(seed), N = 13
  for (let k = 0; k < rings; k++) {
    const t = k / rings, y = 0.1 + t * 0.86, wide = 0.3 * (1 - t) ** 0.85 + 0.016, tall = 0.26 * (1 - t) + 0.08, twist = roll() * 6, rim = Array.from({ length: N * 2 }, (_, a) => { const g = twist + (a / N) * Math.PI, r = wide * (a % 2 ? 0.62 : 0.9 + 0.35 * roll()); return [Math.cos(g) * r, y - wide * (a % 2 ? 0.16 : 0.42 + 0.2 * roll()), Math.sin(g) * r] })
    for (let a = 0; a < N * 2; a++) { const b = (a + 1) % (N * 2); pos.push(0, y + tall, 0, ...rim[b], ...rim[a]); rim2.push(0, 1, 1) }
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('aRim', new T.Float32BufferAttribute(rim2, 1)); g.computeVertexNormals(); return g
}
const TREE = /* glsl */`varying vec3 vPos, vNormal2, vSeat; varying float vRim;
void main() { vec3 v = normalize(uEye - vPos), n = normalize(vNormal2); if (n.y < 0.) n.y *= -.4; n = normalize(n * .5 + normalize(vec3(vSeat.x, .09, vSeat.z)) + (vec3(soft(vPos.xy * 5.), soft(vPos.zy * 5.), soft(vPos.xz * 5. + vPos.y * 3.)) - .5) * .9); float lump = soft(vPos.xy * 3.1 + vPos.z * 2.) * .6 + soft(vPos.zy * 7. + vPos.x * 5.) * .4;
  float heap = smoothstep(1.05 - uSnow * .95, 1.25 - uSnow * .95, lump + .35 * smoothstep(1.02, .55, vRim)) * (1. - .85 * smoothstep(.86, .97, vRim)) * uSnow; vec3 tint = mix(mix(vec3(.02, .035, .03), vec3(.05, .06, .02), 1. - uCold), vec3(.7, .78, .88), heap);
  vec3 c = lit(vPos, n, v, tint * mix(.16, 1., smoothstep(.3, .85, vRim)), .9, 0., 1.); gl_FragColor = vec4(fogged(c, vPos), 1.); }`

const FLAKE_VERTEX = /* glsl */`attribute vec4 aSeed; uniform float uTall, uSnowfall; varying vec3 vC; varying float vA, vSoft;
void main() {
  float k = aSeed.w; vec3 box = vec3(26., 9., 22.), p = aSeed.xyz * box; p.y -= uTime * (.55 + .5 * k); p.x += uTime * (.5 + .3 * k) + .3 * sin(uTime * (.6 + k) + k * 40.); p.z += .3 * cos(uTime * (.5 + k) + k * 30.);
  p = mod(p - uEye + box * .5, box) - box * .5 + uEye; p.y = max(p.y, .02); vec4 q = viewMatrix * vec4(p, 1.); float away = -q.z; gl_Position = projectionMatrix * q;
  float size = (.007 + .011 * fract(k * 7.3)) * projectionMatrix[1][1] * uTall / max(away, .1); gl_PointSize = clamp(size, 1.6, 46.);
  // Out of focus when very near, thinned out when very far.
  vSoft = smoothstep(2.6, .7, away); vA = min(1., size / 1.6) * (1. - vSoft * .8) * smoothstep(.25, .8, away) * step(fract(k * 13.7), uSnowfall); vec3 l = sky(vec3(0., .5, .5)) * .9 + moonColour() * .32 + hearth(p, normalize(uEye - p)) * 1.6 + lamps(p, normalize(uEye - p + vec3(0., 0., .001))) * .9; vC = l * vec3(.88, .94, 1.) * 2.6; if (vA < .003) gl_Position = vec4(2., 2., 2., 1.);
}`

export class Night {
  readonly scene = new T.Scene()
  readonly snowfall = { value: 0 }
  private tall = { value: 900 }
  private shadeTarget: T.WebGLRenderTarget
  private shadeCamera = new T.OrthographicCamera(-4.4, 4.4, 2.6, -2.6, 1, 16)
  private flat = new T.ShaderMaterial({ vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'void main() { gl_FragColor = vec4(1.); }', side: T.DoubleSide })
  private drawn = false
  constructor(light: boolean) {
    const make = (vertexShader: string, body: string, extra: Partial<T.ShaderMaterialParameters> = {}) => new T.ShaderMaterial({ uniforms: { ...lightUniforms(), uTall: this.tall, uSnowfall: this.snowfall }, vertexShader, fragmentShader: `${NOISE}${LIGHT}${body}`, ...extra }), scene = this.scene, roll = dice(11)
    const dome = new T.Mesh(new T.SphereGeometry(400, 32, 20), make(PLAIN, /* glsl */`varying vec3 vPos; void main() { vec3 d = normalize(vPos - uEye); vec3 c = sky(d);
      // Stars: one in some cells of a fine net over the sky, more of them on a clear winter night.
      vec2 g = vec2(atan(d.z, d.x) * 60., asin(clamp(d.y, -1., 1.)) * 62.), i = floor(g); float s = hash1(i); vec2 o = vec2(hash1(i + 4.), hash1(i + 9.)) * .6 + .2; float r = length((fract(g) - o) * vec2(cos(asin(clamp(d.y, -1., 1.))), 1.)); c += step(.72, s) * smoothstep(.055, .0, r) * pow(fract(s * 91.7), 3.) * vec3(.8, .9, 1.) * 1.6 * smoothstep(.05, .35, d.y) * mix(.25, 1., uCold);
      float veil = cloud(vec2(atan(d.z, d.x) * 2.4, d.y * 9.) + vec2(uTime * .003, 0.)); c *= 1. + (veil - .5) * .5 * smoothstep(.45, .05, d.y); gl_FragColor = vec4(c, 1.); }`, { side: T.BackSide, depthWrite: false })); dome.frustumCulled = false; dome.renderOrder = 2; scene.add(dome)
    const land = new T.Mesh(groundGeometry(light ? 150 : 230), make(PLAIN, GROUND)); land.frustumCulled = false; land.renderOrder = 1; scene.add(land)
    // Woods on the far side, thicker to the edges of the picture so that the car stands against the sky.
    const wood = light ? 90 : 170; for (const kind of [0, 1]) {
      const m = new T.InstancedMesh(spruce(light ? 7 : 10, 3 + kind), new T.ShaderMaterial({ uniforms: lightUniforms(), vertexShader: 'attribute float aRim; varying vec3 vPos, vNormal2, vSeat; varying float vRim; void main() { vRim = aRim; vSeat = position; vec4 p = modelMatrix * instanceMatrix * vec4(position, 1.); vPos = p.xyz; vNormal2 = normalize(mat3(instanceMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * p; }', fragmentShader: `${NOISE}${LIGHT}${TREE}`, side: T.DoubleSide }), wood); const o = new T.Object3D()
      for (let k = 0; k < wood; k++) { const near = k < wood * 0.1, x = near ? (roll() < 0.5 ? -24 - roll() * 16 : 12 + roll() * 16) : (roll() * 2 - 1) * 105, z = near ? 14 + roll() * 12 : 40 + roll() ** 0.8 * 70, h = 3.2 + roll() ** 2 * 5; if (!near && [[-37, 58], [-27, 66], [-58, 72], [26, 74], [40, 66]].some(([a, b]) => z < b + 2 && z > b - 30 && Math.abs(x - a - (b - z) * 0.5) < 5)) { m.setMatrixAt(k, new T.Matrix4().makeScale(0, 0, 0)); continue } o.position.set(x, ground(x, z) - 0.15, z); o.scale.set(h * (0.75 + roll() * 0.3), h, h * (0.75 + roll() * 0.3)); o.rotation.set((roll() - 0.5) * 0.05, roll() * 6.3, (roll() - 0.5) * 0.05); o.updateMatrix(); m.setMatrixAt(k, o.matrix) }
      m.frustumCulled = false; scene.add(m)
    }
    // A few houses with their lamps on, far off, and the poles that bring them power.
    const homes = new Pile(); for (const [x, z, s, a] of [[-37, 58, 0.95, 0.35], [-27, 66, 0.85, -0.25], [-58, 72, 1.05, 0.5], [26, 74, 1, -0.4], [40, 66, 0.9, 0.2]]) {
      const y = ground(x, z), put = (g: T.BufferGeometry, c: string, f: object, q: [number, number, number]) => { const m = new T.Matrix4().makeRotationY(a).setPosition(x, y, z).multiply(new T.Matrix4().makeScale(s, s, s)).multiply(new T.Matrix4().makeTranslation(...q)); homes.add(g, c, f, m) }
      put(new T.BoxGeometry(6, 2.6, 4.4), '#3b2f2a', { rough: 0.9 }, [0, 1.2, 0]); const roof = new T.CylinderGeometry(0.05, 3.3, 1.9, 4, 1); roof.rotateY(Math.PI / 4); roof.scale(1.35, 1, 1.02); put(roof, '#a9b8ca', { rough: 0.9 }, [0, 3.4, 0]); for (const w of [-1.9, -0.2, 1.7]) put(new T.PlaneGeometry(0.62, 0.86).rotateY(Math.PI), '#ff9a3a', { glow: 4 }, [w, 1.45, -2.23]); put(new T.BoxGeometry(0.6, 1.5, 0.6), '#4a3a33', { rough: 0.9 }, [1.5, 4, 0.4])
    }
    for (let k = -6; k <= 6; k++) { const x = k * 21 + 13, z = 24, y = ground(x, z); homes.add(new T.CylinderGeometry(0.07, 0.1, 7, 6), '#2a2624', { rough: 0.9 }, [x, y + 3.3, z]); homes.add(new T.BoxGeometry(0.08, 0.1, 1.7), '#2a2624', { rough: 0.9 }, [x, y + 6.4, z]); const next = ground(x + 21, z); for (const s of [-0.75, 0.75]) homes.add(tube([0, 0.25, 0.5, 0.75, 1].map(t => [x + 21 * t, y + 6.5 + (next - y) * t - 0.55 * (1 - (2 * t - 1) ** 2), z + s] as [number, number, number]), 0.018, 10, 3), '#1c1c20', { rough: 0.9 }) }
    scene.add(new T.Mesh(homes.geometry(), solidMaterial('if (vNormal2.y > .35 && glow < .1) tint = mix(vec3(.05, .035, .03), vec3(.75, .82, .92), uSnow);')))
    // Tufts of grass that the snow buries.
    const blades = light ? 2600 : 7000, tuft: number[] = []; for (let b = 0; b < 5; b++) { const a = b * 1.26, x = Math.cos(a), z = Math.sin(a), w = 0.012; tuft.push(-z * w, 0, x * w, z * w, 0, -x * w, x * (0.09 + 0.03 * b), 0.3 + 0.07 * (b % 3), z * (0.09 + 0.03 * b)) }
    const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(tuft, 3)); const at = new Float32Array(blades * 4); for (let k = 0; k < blades; k++) { const near = roll() < 0.35, x = near ? 7 - roll() * 9 : (roll() * 2 - 1) * 21, z = near ? LEFT - 0.25 - roll() * 1.4 : RIGHT + 0.2 + roll() ** 1.6 * 13; at.set([x, ground(x, z), z, 0.5 + roll()], k * 4) } g.setAttribute('aAt', new T.InstancedBufferAttribute(at, 4)); g.instanceCount = blades
    const grass = new T.Mesh(g, make('attribute vec4 aAt; uniform float uSnow, uTime; varying vec3 vPos; varying float vUp; void main() { float c = cos(aAt.w * 40.), s = sin(aAt.w * 40.); vec3 q = position; q.xz = mat2(c, s, -s, c) * q.xz; q *= aAt.w * mix(1., .5, uSnow); q.x += q.y * q.y * .5 * sin(uTime * 1.4 + aAt.x); vec3 p = q + aAt.xyz; p.y -= uSnow * .07; vPos = p; vUp = position.y / .4; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }',
      'varying vec3 vPos; varying float vUp; void main() { vec3 v = normalize(uEye - vPos), tint = mix(mix(vec3(.05, .05, .015), vec3(.4, .28, .08), vUp), vec3(.62, .7, .8), smoothstep(.2, .9, uSnow) * .8); gl_FragColor = vec4(fogged(lit(vPos, normalize(vec3(0., 1., -.25)), v, tint * (.35 + vUp), .9, 0., 1.), vPos), 1.); }', { side: T.DoubleSide })); grass.frustumCulled = false; scene.add(grass)
    const many = light ? 1500 : 4200, f = new T.BufferGeometry(), seeds = new Float32Array(many * 4).map(() => roll()); f.setAttribute('position', new T.BufferAttribute(new Float32Array(many * 3), 3)); f.setAttribute('aSeed', new T.BufferAttribute(seeds, 4))
    const flakes = new T.Points(f, make(`${NOISE}${LIGHT}${FLAKE_VERTEX}`, 'varying vec3 vC; varying float vA, vSoft; void main() { float r = length(gl_PointCoord - .5) * 2.; float a = smoothstep(1., mix(.25, .8, vSoft), r) * vA * .85; gl_FragColor = vec4(vC * a, a * .5); }', { transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor })); flakes.frustumCulled = false; flakes.renderOrder = 9; scene.add(flakes)
    this.shadeTarget = new T.WebGLRenderTarget(light ? 512 : 1024, light ? 512 : 1024, { depthTexture: new T.DepthTexture(1, 1, T.UnsignedIntType), minFilter: T.NearestFilter, magFilter: T.NearestFilter }); shared.uShade.value = this.shadeTarget.depthTexture
    this.shadeCamera.position.copy(MOON).multiplyScalar(8); this.shadeCamera.lookAt(0, 0.4, 0); this.shadeCamera.updateMatrixWorld(); this.shadeCamera.updateProjectionMatrix(); shared.uShadeView.value.multiplyMatrices(this.shadeCamera.projectionMatrix, this.shadeCamera.matrixWorldInverse)
  }
  /** The shadow of the car under the moon; the car stands still in the picture, so once is enough. */
  shade(gl: T.WebGLRenderer, car: T.Object3D) {
    if (this.drawn) return; this.drawn = true; const s = new T.Scene(), parent = car.parent; s.overrideMaterial = this.flat; s.add(car); gl.setRenderTarget(this.shadeTarget); gl.clear(); gl.render(s, this.shadeCamera); if (parent) parent.add(car)
  }
  draw(gl: T.WebGLRenderer, camera: T.Camera, tall: number) { this.tall.value = tall; gl.render(this.scene, camera) }
  dispose() { this.scene.traverse(o => { if (o instanceof T.Mesh || o instanceof T.Points) { o.geometry.dispose(); (o.material as T.Material).dispose() } }); this.shadeTarget.dispose(); this.flat.dispose(); shared.uShade.value = null }
}
